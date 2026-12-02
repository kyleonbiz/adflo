import { describe, expect, it } from "vitest";
import { MAX_ROWS_PER_KIND, buildSnapshot, findRecords, sanitizeSnapshot, workspaceOverview } from "@/lib/assistant/snapshot";
import { runTool, type ToolState } from "@/lib/assistant/tools";
import { emptyConfig } from "@/lib/setup/types";
import { sampleContacts } from "../support/contacts-sample-data";
import { sampleInvoices } from "../support/invoices-sample-data";
import { sampleLicenses } from "../support/licenses-sample-data";
import { sampleProjects } from "../support/projects-sample-data";
import { sampleVendors } from "../support/vendors-sample-data";

const today = "2026-06-15";
const src = () => ({
  licenses: sampleLicenses(today), invoices: sampleInvoices(today), vendors: sampleVendors(today),
  projects: sampleProjects(today), contacts: sampleContacts(today), equipment: [],
});
const snap = () => buildSnapshot(src(), today);

describe("assistant snapshot", () => {
  it("carries names, dates, statuses and amounts, and never contact details, IDs or notes", () => {
    const text = JSON.stringify(snap());
    const s = src();
    for (const c of s.contacts) { if (c.email) expect(text).not.toContain(c.email); if (c.phone) expect(text).not.toContain(c.phone); }
    for (const v of s.vendors) { if (v.email) expect(text).not.toContain(v.email); if (v.taxId) expect(text).not.toContain(v.taxId); }
    for (const l of s.licenses) { if (l.number.length > 4) expect(text).not.toContain(l.number); }
    for (const i of s.invoices) { if (i.clientEmail) expect(text).not.toContain(i.clientEmail); }
  });

  it("keeps rows within the cap and reports the true totals", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ ...sampleLicenses(today)[0], id: `l${i}`, name: `License ${i}` }));
    const s = buildSnapshot({ ...src(), licenses: many }, today);
    expect(s.rows.filter((r) => r.kind === "license")).toHaveLength(MAX_ROWS_PER_KIND);
    expect(s.totals.license).toBe(200);
    const found = findRecords(s, { kind: "license" }, today);
    expect(found.note).toMatch(/incomplete/);
  });

  it("finds what expires soon, soonest first, with days from today", () => {
    const s = snap();
    const found = findRecords(s, { kind: "license", due_within_days: 60 }, today);
    expect(found.rows.length).toBeGreaterThan(0);
    const dates = found.rows.map((r) => r.date ?? "");
    expect([...dates].sort()).toEqual(dates);
    for (const r of found.rows) expect(r.days_from_today).toBeLessThanOrEqual(60);
  });

  it("filters by status and by every word of the query, and caps the rows returned", () => {
    const s = snap();
    const overdue = findRecords(s, { kind: "invoice", status: "overdue" }, today);
    for (const r of overdue.rows) expect(r.status).toBe("overdue");
    expect(findRecords(s, { query: "zzzz-nothing-like-this" }, today).matches).toBe(0);
    expect(findRecords(s, { limit: 500 }, today).rows.length).toBeLessThanOrEqual(15);
  });

  it("summarizes the workspace", () => {
    const o = workspaceOverview(snap(), today) as { totals: Record<string, number>; invoices: { unpaid_total: number } };
    expect(o.totals.license).toBe(src().licenses.length);
    expect(o.invoices.unpaid_total).toBeGreaterThanOrEqual(0);
  });

  it("drops anything malformed from a browser's copy and never trusts its size", () => {
    expect(sanitizeSnapshot(null)).toBeNull();
    expect(sanitizeSnapshot({ rows: "x" })).toBeNull();
    const s = sanitizeSnapshot({
      rows: [
        { kind: "license", name: "  Good  ", who: "x".repeat(500), status: "active", date: "2026-07-01", amount: null, extra: "" },
        { kind: "bogus", name: "Bad" }, { kind: "invoice", name: "" }, null, 5,
        { kind: "invoice", name: "INV", date: "not-a-date", amount: Infinity },
      ],
      totals: { license: 99999999, invoice: -5 },
    })!;
    expect(s.rows.map((r) => r.name)).toEqual(["Good", "INV"]);
    expect(s.rows[0].who.length).toBe(60);
    expect(s.rows[1]).toMatchObject({ date: null, amount: null });
    expect(s.totals.license).toBe(100_000);
    expect(s.totals.invoice).toBe(1);
    const flood = sanitizeSnapshot({ rows: Array.from({ length: 5000 }, (_, i) => ({ kind: "contact", name: `c${i}` })) })!;
    expect(flood.rows.length).toBe(MAX_ROWS_PER_KIND);
  });
});

describe("read-only record tools", () => {
  const state = (withSnap: boolean): ToolState => ({ config: emptyConfig(), today, links: [], snapshot: withSnap ? snap() : null });

  it("answers from the snapshot and changes nothing", () => {
    const s = state(true);
    const before = JSON.stringify(s.snapshot);
    const r = JSON.parse(runTool(s, "find_records", { kind: "license", due_within_days: 90 }));
    expect(r.rows).toBeDefined();
    expect(JSON.parse(runTool(s, "workspace_overview", {})).totals).toBeDefined();
    expect(JSON.stringify(s.snapshot)).toBe(before);
    expect(s.links).toEqual([]);
    expect(s.proposals ?? []).toEqual([]);
  });

  it("tells the model to ask again, not to guess, when no records were shared", () => {
    for (const name of ["find_records", "workspace_overview"]) expect(JSON.parse(runTool(state(false), name, {})).error).toMatch(/not available/i);
  });
});

describe("find_records: unpaid means every invoice still owed", () => {
  const today = "2026-06-15";
  const snap = sanitizeSnapshot({ rows: [
    { kind: "invoice", name: "INV-1 Acme", who: "Acme", status: "overdue", date: "2026-06-01", amount: 1200, extra: "" },
    { kind: "invoice", name: "INV-2 Smith", who: "Smith", status: "due_soon", date: "2026-06-20", amount: 850, extra: "" },
    { kind: "invoice", name: "INV-3 Jones", who: "Jones", status: "paid", date: null, amount: 3400, extra: "" },
    { kind: "task", name: "Call", who: "", status: "open", date: null, amount: null, extra: "" },
  ], totals: {} })!;
  it("finds overdue and due-soon invoices together, and not paid ones", () => {
    for (const status of ["unpaid", "owed", "outstanding"]) expect(findRecords(snap, { status }, today).rows.map((r) => r.who)).toEqual(["Acme", "Smith"]);
  });
  it("treats open as unpaid for invoices, but still means open tasks otherwise", () => {
    expect(findRecords(snap, { kind: "invoice", status: "open" }, today).rows).toHaveLength(2);
    expect(findRecords(snap, { kind: "task", status: "open" }, today).rows.map((r) => r.name)).toEqual(["Call"]);
  });
  it("an exact status still means exactly that", () => {
    expect(findRecords(snap, { status: "overdue" }, today).rows.map((r) => r.who)).toEqual(["Acme"]);
  });
});
