import { describe, expect, it } from "vitest";
import {
  AGENTS, AGENT_IDS, PLANNED_SEATS, SHARED_RULES, agentById, boardSummary, daysLeft, dueLabel, snapshotText, sortBoard, systemPrompt, validateAssignment,
  type Assignment, type BusinessSnapshot,
} from "@/lib/control/ai-team";

const TODAY = "2026-12-20";
const a = (o: Partial<Assignment> = {}): Assignment => ({ id: "1", agent: "operations", title: "Build the 90-day roadmap", brief: "", dueOn: "2026-12-30", priority: "normal", status: "todo", from: "kyle", outcome: "", createdAt: "2026-12-19T10:00:00Z", updatedAt: "2026-12-19T10:00:00Z", ...o });
const snap: BusinessSnapshot = { asOf: TODAY, live: true, mrrCents: 250_000, goalCents: 1_000_000, activeClients: 5, trialClients: 3, avgCents: 50_000, clientsToGoal: 15, addedThisMonth: 2, seatsSold: 12, trialPotentialCents: 120_000, collectedThisMonthCents: null, outstandingCents: 40_000 };

describe("the roster", () => {
  it("has the five seats the Owner asked for, each with a distinct id", () => {
    expect(AGENTS.map((x) => x.id)).toEqual([...AGENT_IDS]);
    expect(new Set(AGENT_IDS).size).toBe(5);
    expect(AGENTS.map((x) => x.title)).toEqual(["Operations Assistant", "Google Ads & Growth Lead", "SaaS Product Manager", "Chief Financial Officer", "Software & Business Consultant"]);
  });
  it("gives every seat a purpose, limits, and starters, and only refers to seats that exist", () => {
    for (const x of AGENTS) {
      expect(x.owns.length).toBeGreaterThan(2);
      expect(x.limits.length).toBeGreaterThan(0);
      expect(x.starters.length).toBeGreaterThan(1);
      for (const id of Object.keys(x.worksWith)) { expect(agentById(id)).toBeDefined(); expect(id).not.toBe(x.id); }
    }
  });
  it("starts marketing with one active seat and lists the rest as planned, never as people who exist", () => {
    expect(AGENTS.filter((x) => x.team === "Marketing")).toHaveLength(1);
    expect(PLANNED_SEATS.length).toBeGreaterThan(0);
    expect(PLANNED_SEATS.every((s) => !AGENTS.some((x) => x.title === s.title))).toBe(true);
  });
});

describe("the rules every seat works by", () => {
  it("uses the product name and positioning from CLAUDE.md", () => {
    expect(SHARED_RULES).toContain("Administrative Operations Platform");
    expect(SHARED_RULES).not.toMatch(/administrative management platform|Business Administrative Services/i);
    expect(SHARED_RULES).toMatch(/alongside accounting, payroll/);
  });
  it("forbids invented facts and unapproved action", () => {
    expect(SHARED_RULES).toMatch(/Never invent facts/);
    expect(SHARED_RULES).toMatch(/never send anything|You never send anything/);
    expect(SHARED_RULES).toMatch(/Kyle does all of that/);
  });
  it("builds a prompt with the charter, the figures, the open work and the teammates", () => {
    const p = systemPrompt(agentById("cfo")!, snap, [a(), a({ id: "2", status: "done", title: "Finished thing" })], TODAY);
    expect(p).toContain("Chief Financial Officer");
    expect(p).toContain("$2,500");
    expect(p).toContain("Build the 90-day roadmap");
    expect(p).not.toContain("Finished thing");
    expect(p).toContain("Operations Assistant (operations)");
    expect(p).not.toContain("Chief Financial Officer (cfo)");
  });
  it("says plainly when there is no snapshot, and flags sample data", () => {
    expect(snapshotText(null)).toMatch(/not available/);
    expect(snapshotText({ ...snap, live: false })).toMatch(/SAMPLE/);
    expect(snapshotText(snap)).toMatch(/Not in the snapshot: ad spend, churn/);
    expect(snapshotText(snap)).toMatch(/collected this month: not available/);
  });
});

describe("validateAssignment", () => {
  const ok = { agent: "marketing", title: "  Set up conversion tracking ", brief: "Before any spend.", dueOn: "2026-12-28", priority: "high", from: "operations" };
  it("accepts a good assignment and trims it", () => {
    const r = validateAssignment(ok, TODAY);
    expect(r).toEqual({ ok: true, value: { agent: "marketing", title: "Set up conversion tracking", brief: "Before any spend.", dueOn: "2026-12-28", priority: "high", from: "operations" } });
  });
  it("allows today, no deadline, and defaults to Kyle and normal priority", () => {
    expect(validateAssignment({ ...ok, dueOn: TODAY }, TODAY).ok).toBe(true);
    const r = validateAssignment({ agent: "cfo", title: "Monthly numbers" }, TODAY);
    expect(r).toMatchObject({ ok: true, value: { dueOn: null, priority: "normal", from: "kyle", brief: "" } });
  });
  it.each([
    [{ ...ok, agent: "intern" }, /which seat/],
    [{ ...ok, title: "   " }, /title/],
    [{ ...ok, title: "x".repeat(141) }, /title/],
    [{ ...ok, brief: "x".repeat(4001) }, /brief/],
    [{ ...ok, dueOn: "2026-02-30" }, /real date/],
    [{ ...ok, dueOn: "soon" }, /real date/],
    [{ ...ok, dueOn: "2026-12-19" }, /past/],
    [{ ...ok, priority: "urgent" }, /Priority/],
    [{ ...ok, from: "stranger" }, /requester/],
    [null, /which seat/],
  ])("refuses %j", (input, message) => {
    const r = validateAssignment(input, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(message);
  });
});

describe("the board", () => {
  it("orders blocked first, then soonest deadline, then undated, then done", () => {
    const sorted = sortBoard([
      a({ id: "done", status: "done", updatedAt: "2026-12-18T00:00:00Z" }),
      a({ id: "undated", dueOn: null }),
      a({ id: "later", dueOn: "2026-12-31" }),
      a({ id: "soon", dueOn: "2026-12-21" }),
      a({ id: "blocked", status: "blocked", dueOn: "2027-01-15" }),
    ]).map((x) => x.id);
    expect(sorted).toEqual(["blocked", "soon", "later", "undated", "done"]);
  });
  it("puts high priority first when deadlines tie", () => {
    expect(sortBoard([a({ id: "n" }), a({ id: "h", priority: "high" })]).map((x) => x.id)).toEqual(["h", "n"]);
  });
  it("counts days left and labels them", () => {
    expect(daysLeft(a({ dueOn: "2026-12-23" }), TODAY)).toBe(3);
    expect(daysLeft(a({ status: "done" }), TODAY)).toBeNull();
    expect(dueLabel(a({ dueOn: "2026-12-20" }), TODAY)).toBe("Due today");
    expect(dueLabel(a({ dueOn: "2026-12-21" }), TODAY)).toBe("Due tomorrow");
    expect(dueLabel(a({ dueOn: "2026-12-19" }), TODAY)).toBe("1 day late");
    expect(dueLabel(a({ dueOn: "2026-12-10" }), TODAY)).toBe("10 days late");
    expect(dueLabel(a({ dueOn: null }), TODAY)).toBe("No deadline");
  });
  it("summarises open, late, blocked, undated and what finished this month", () => {
    const s = boardSummary([a({ id: "1", dueOn: "2026-12-10" }), a({ id: "2", status: "blocked" }), a({ id: "3", dueOn: null }), a({ id: "4", status: "done", updatedAt: "2026-12-02T00:00:00Z" }), a({ id: "5", status: "done", updatedAt: "2026-11-02T00:00:00Z" })], TODAY);
    expect(s).toEqual({ open: 3, late: 1, blocked: 1, undated: 1, doneThisMonth: 1 });
  });
});
