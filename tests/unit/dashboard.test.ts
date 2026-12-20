import { describe, expect, it } from "vitest";
import { loadDashboardSources } from "@/lib/dashboard/data";
import type { DashboardSources } from "@/lib/dashboard/logic";
import { sampleInvoices } from "../support/invoices-sample-data";
import { sampleLicenses } from "../support/licenses-sample-data";
import { sampleProjects } from "../support/projects-sample-data";
import { sampleVendors } from "../support/vendors-sample-data";
import { buildDashboard, dayInZone, upcomingLoad } from "@/lib/dashboard/logic";
import { isSnoozed, parseSnoozed, pruneSnoozed, snooze } from "@/lib/dashboard/snooze";
import { addTodo, hasOpenTodo, laterCount, parseTodos } from "@/lib/todos/logic";

const T = "2026-10-26";

const sources = (): DashboardSources => ({
  invoices: sampleInvoices(T), licenses: sampleLicenses(T), projects: sampleProjects(T),
  vendors: sampleVendors(T),
});

describe("buildDashboard", () => {
  it("starts empty: zeros, nothing needing attention, a quiet week and an all-clear status", async () => {
    const d = buildDashboard(await loadDashboardSources(), T);
    expect(d.items).toEqual([]);
    expect(d.status).toBe("clear");
    expect(d.kpis[0].value).toBe("$0.00");
    expect(d.kpis.every((k) => k.note.tone === "good")).toBe(true);
    expect(d.workload.every((w) => w.open === 0 && w.attention === 0)).toBe(true);
    expect(d.upcoming.map((u) => u.count)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
  it("has three cards that link to their service, a workload row per service, and orders the action list by severity", () => {
    const d = buildDashboard(sources(), T);
    expect(d.kpis.map((k) => k.id)).toEqual(["money", "tasks", "attention"]);
    expect(d.kpis.every((k) => k.href.startsWith("/app"))).toBe(true);
    expect(d.kpis[0].note).toEqual({ tone: "bad", text: "2 overdue" });
    expect(d.workload.map((w) => w.label)).toEqual(["Invoices", "Licenses", "Vendors", "Tasks"]);
    expect(d.workload[0]).toEqual({ label: "Invoices", open: 4, attention: 3 });
    expect(d.status).toBe("attention");
    expect(d.kpis[2].value).toBe(String(d.items.length));
    const rank = { critical: 0, warning: 1, info: 2 };
    const ranks = d.items.map((i) => rank[i.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(d.items.map((i) => i.id)).size).toBe(d.items.length);
    expect(d.items.some((i) => i.area === "Invoices" && i.label === "Overdue")).toBe(true);
  });
  it("lists vendors with an expired or expiring document or a contract ending, one line each, linking to Vendors", () => {
    const d = buildDashboard(sources(), T);
    const vendorLines = d.items.filter((i) => i.area === "Vendors");
    expect(vendorLines.length).toBeGreaterThan(0);
    expect(vendorLines.every((i) => i.href === "/app/vendors" && i.id.startsWith("ven-") && i.severity !== "info")).toBe(true);
    expect(d.workload.find((w) => w.label === "Vendors")?.attention).toBe(vendorLines.length);
    expect(buildDashboard({ ...sources(), vendors: [] }, T).items.some((i) => i.area === "Vendors")).toBe(false);
  });
  it("counts what falls due over the next seven days, with anything late on today", () => {
    const up = upcomingLoad(sources(), T);
    expect(up).toHaveLength(7);
    expect(up[0].day).toBe(T);
    expect(up.map((u) => u.label).join("")).toBe("MTWTFSS"); // 2026-10-26 is a Monday
    expect(up[0].count).toBeGreaterThanOrEqual(2); // the two overdue invoices land on today
    expect(up.reduce((n, u) => n + u.count, 0)).toBeGreaterThan(up[0].count);
  });
  it("is plain JSON, so it can cross from server to client", () => {
    const d = buildDashboard(sources(), T);
    expect(JSON.parse(JSON.stringify(d))).toEqual(d);
  });
});

describe("dayInZone", () => {
  it("uses the visitor's zone, and UTC when it is missing or invalid", () => {
    const now = new Date("2026-10-26T02:00:00Z");
    expect(dayInZone("America/Los_Angeles", now)).toBe("2026-10-25");
    expect(dayInZone("Asia/Tokyo", now)).toBe("2026-10-26");
    expect(dayInZone(null, now)).toBe("2026-10-26");
    expect(dayInZone("Not/AZone", now)).toBe("2026-10-26");
  });
});

describe("snooze", () => {
  it("hides an item until tomorrow, then forgets it", () => {
    const s = snooze({}, "inv-1", T);
    expect(isSnoozed(s, "inv-1", T)).toBe(true);
    expect(isSnoozed(s, "inv-1", "2026-10-27")).toBe(false);
    expect(pruneSnoozed(s, "2026-10-27")).toEqual({});
  });
  it("parses saved data defensively", () => {
    expect(parseSnoozed("nope")).toEqual({});
    expect(parseSnoozed("[1]")).toEqual({});
    expect(parseSnoozed(JSON.stringify({ a: "2026-10-27", b: 5, c: "x" }))).toEqual({ a: "2026-10-27" });
  });
});

describe("todos from the dashboard", () => {
  it("keeps only in-app links and avoids duplicates", () => {
    const l = addTodo([], "Pay it", T, "1", { href: "/app/invoices", area: "Invoices" });
    expect(l[0]).toMatchObject({ href: "/app/invoices", area: "Invoices" });
    expect(addTodo([], "x", T, "2", { href: "https://evil.example", area: "A" })[0].href).toBeUndefined();
    expect(addTodo([], "x", T, "2", { href: "//evil.example", area: "A" })[0].href).toBeUndefined();
    expect(parseTodos(JSON.stringify([{ id: "1", title: "t", day: T, href: "javascript:alert(1)" }]))[0].href).toBeUndefined();
    expect(hasOpenTodo(l, " Pay it ", T)).toBe(true);
    expect(hasOpenTodo(l, "Other", T)).toBe(false);
  });
  it("counts tasks planned for later", () => {
    const l = [...addTodo([], "a", "2026-10-30", "1"), ...addTodo([], "b", T, "2")];
    expect(laterCount(l, T)).toBe(1);
  });
});

describe("licenses panel", () => {
  it("counts each state, lists the soonest expiries first and says how many are in good standing", () => {
    const d = buildDashboard(sources(), T);
    const p = d.licenses;
    expect(p.total).toBe(sources().licenses.length);
    expect(p.active + p.renewalOpen + p.expiringSoon + p.expired).toBe(p.total);
    expect(p.next.length).toBeLessThanOrEqual(6);
    expect(p.next.map((n) => n.expiresOn)).toEqual([...p.next.map((n) => n.expiresOn)].sort());
    expect(p.inGoodStanding).toBeGreaterThanOrEqual(0);
    expect(p.inGoodStanding).toBeLessThanOrEqual(100);
  });

  it("is empty with no licenses", async () => {
    const p = buildDashboard(await loadDashboardSources(), T).licenses;
    expect(p).toMatchObject({ total: 0, next: [], inGoodStanding: 100 });
  });
});

describe("warranties on the dashboard", () => {
  const eq = (id: string, name: string, warrantyEndsOn: string | null, status: "in_service" | "retired" = "in_service") =>
    ({ id, name, type: "tool", identifier: "", location: "", assignedTo: "", status, purchasedOn: null, warrantyEndsOn, nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: T }) as unknown as NonNullable<DashboardSources["equipment"]>[number];
  const withEquipment = (equipment: NonNullable<DashboardSources["equipment"]>): DashboardSources => ({ invoices: [], licenses: [], projects: [], vendors: [], equipment });

  it("lists the warranties that end next, soonest first, and leaves out ended and retired ones", () => {
    const d = buildDashboard(withEquipment([eq("a", "Water heater", "2026-12-20"), eq("b", "Drill", "2026-10-30"), eq("c", "Old saw", "2026-10-01"), eq("d", "Retired van", "2026-11-01", "retired"), eq("e", "No warranty", null)]), T);
    expect(d.warranties.total).toBe(3);
    expect(d.warranties.next.map((w) => w.name)).toEqual(["Drill", "Water heater"]);
    expect(d.warranties.next[0]).toMatchObject({ source: "Equipment", daysLeft: 4 });
    expect(d.warranties.endingSoon).toBe(2);
  });
  it("adds a Needs attention line for a warranty ending within 60 days: a warning inside 30, otherwise info", () => {
    const d = buildDashboard(withEquipment([eq("a", "Water heater", "2026-12-20"), eq("b", "Drill", "2026-10-30"), eq("f", "Far away", "2027-06-01")]), T);
    const lines = d.items.filter((i) => i.area === "Warranties");
    expect(lines.map((i) => [i.text.split(" · ")[0], i.severity])).toEqual([["Drill", "warning"], ["Water heater", "info"]]);
  });
  it("is empty when nothing has a warranty date", () => {
    const d = buildDashboard(sources(), T);
    expect(d.warranties.next.every((w) => w.source === "License")).toBe(true);
  });
});

describe("expenses and supplies on the dashboard", () => {
  const exp = (id: string, o: Record<string, unknown> = {}) => ({ id, on: "2026-10-20", vendor: "Shell", amountCents: 5_000, category: "Fuel", paidWith: "card", job: "", note: "", receipt: { docId: "d", name: "r.pdf" }, repaidOn: null, createdOn: "2026-10-20", ...o }) as unknown as NonNullable<DashboardSources["expenses"]>[number];
  const sup = (id: string, name: string, onHand: number, reorderAt: number) => ({ id, name, category: "Electrical", onHand, reorderAt, location: "Truck 2", supplier: "", note: "", countedOn: T, createdOn: T }) as unknown as NonNullable<DashboardSources["supplies"]>[number];
  const base = (o: Partial<DashboardSources>): DashboardSources => ({ invoices: [], licenses: [], projects: [], vendors: [], ...o });

  it("adds one line for money to repay and one for missing receipts, not one per expense", () => {
    const d = buildDashboard(base({ expenses: [exp("a", { paidWith: "personal" }), exp("b", { paidWith: "personal", amountCents: 2_500 }), exp("c", { receipt: null }), exp("d")] }), T);
    const lines = d.items.filter((i) => i.area === "Expenses");
    expect(lines.map((i) => [i.label, i.severity])).toEqual([["To repay", "warning"], ["No receipt", "info"]]);
    expect(lines[0].text).toContain("2 expenses");
    expect(lines[0].text).toContain("$75.00");
    expect(lines[1].text).toContain("1 expense has no receipt");
  });
  it("lists supplies that are out (warning) before those running low (info), and ignores stocked ones", () => {
    const d = buildDashboard(base({ supplies: [sup("a", "Gloves", 4, 5), sup("b", "Wire nuts", 0, 10), sup("c", "Tape", 30, 5), sup("d", "No alert", 0, 0)] }), T);
    expect(d.items.filter((i) => i.area === "Supplies").map((i) => [i.text.split(" · ")[0], i.severity, i.label])).toEqual([["Wire nuts", "warning", "Out of stock"], ["Gloves", "info", "Running low"]]);
  });
  it("shows Expenses and Supplies in the open-work chart only once there are records", () => {
    expect(buildDashboard(base({}), T).workload.map((w) => w.label)).not.toContain("Expenses");
    const w = buildDashboard(base({ expenses: [exp("a", { receipt: null })], supplies: [sup("a", "Gloves", 4, 5), sup("b", "Tape", 30, 5)] }), T).workload;
    expect(w.find((x) => x.label === "Expenses")).toEqual({ label: "Expenses", open: 1, attention: 1 });
    expect(w.find((x) => x.label === "Supplies")).toEqual({ label: "Supplies", open: 2, attention: 1 });
  });
});

describe("dashboard panels", () => {
  it("counts every non-void invoice once by status, and sums what is still owed", () => {
    const d = buildDashboard(sources(), T);
    const inv = sources().invoices;
    expect(d.invoicesPanel.total).toBe(inv.filter((i) => i.status !== "void").length);
    expect(d.invoicesPanel.states.reduce((n, s) => n + s.count, 0)).toBe(d.invoicesPanel.total);
    expect(d.invoicesPanel.outstandingCents).toBe(inv.filter((i) => i.status === "sent").reduce((n, i) => n + i.amountCents, 0));
  });
  it("covers six months ending this one, with income on the paid day and expenses on the spent day", () => {
    const base = sources();
    const d = buildDashboard({
      ...base,
      invoices: [{ ...base.invoices[0], status: "paid", paidOn: "2026-09-03", amountCents: 50_000 }],
      expenses: [{ id: "e1", on: "2026-10-02", vendor: "Depot", amountCents: 12_000, category: "Materials", paidWith: "card", job: "", note: "", createdOn: "2026-10-02" }],
    }, T);
    expect(d.money.months.map((m) => m.month)).toEqual(["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
    expect(d.money.incomeCents).toBe(50_000);
    expect(d.money.months[4].incomeCents).toBe(50_000);
    expect(d.money.expenseCents).toBe(12_000);
  });
  it("reads vendor paperwork as shares of active vendors, zero when none are active", () => {
    expect(buildDashboard(sources(), T).vendorsPanel.paperworkReady).toBeGreaterThanOrEqual(0);
    const none = buildDashboard({ ...sources(), vendors: [] }, T).vendorsPanel;
    expect([none.active, none.paperworkReady, none.needAttention, none.missingDocs]).toEqual([0, 0, 0, 0]);
  });
});
