import { describe, expect, it } from "vitest";
import { applyChange, buildChange, findOne, type ChangeContext, type ChangeProposal } from "@/lib/assistant/change";
import { runTool, type ToolState } from "@/lib/assistant/tools";
import { emptyConfig } from "@/lib/setup/types";
import type { Contact } from "@/lib/contacts/types";
import type { Equipment } from "@/lib/equipment/types";
import type { Invoice } from "@/lib/invoices/types";
import type { License } from "@/lib/licenses/types";
import type { Project } from "@/lib/projects/types";
import type { Vendor } from "@/lib/vendors/types";

const today = "2026-06-15";
const NOW = Date.parse("2026-06-15T12:00:00Z");
const sender = { name: "Me", address: "", phone: "", email: "" };
const inv = (o: Partial<Invoice>): Invoice => ({ id: "i1", number: "INV-1001", client: "Acme Roofing", clientEmail: "", description: "", items: [], taxRate: 0, sender, paymentMethods: [], amountCents: 120000, issuedOn: "2026-05-01", dueOn: "2026-06-01", status: "sent", paidOn: null, recurrence: "none", reminderDays: [], notes: "", ...o });
const lic = (o: Partial<License>): License => ({ id: "l1", name: "Contractor License", category: "professional", issuer: "State Board", number: "A1", holder: "", issuedOn: "2025-07-02", expiresOn: "2026-07-02", renewalTermMonths: 12, reminderDays: [], stage: "not_started", requiredDocuments: [{ id: "d", label: "Proof", received: true }], notes: "", ...o });
const eq = (o: Partial<Equipment>): Equipment => ({ id: "e1", name: "Ford F-150", type: "vehicle", identifier: "", location: "", assignedTo: "Mike", status: "in_service", purchasedOn: null, warrantyEndsOn: null, nextServiceOn: "2026-06-25", serviceEveryDays: 90, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2026-01-01", ...o });
const contact = (o: Partial<Contact>): Contact => ({ id: "c1", name: "Jane Roe", email: "", phone: "", company: "Roe Roofing", category: "Lead", notes: "", lastContacted: "", createdOn: "2026-01-01", ...o });
const vendor = (o: Partial<Vendor>): Vendor => ({ id: "v1", name: "Ridgeline Supply", category: "Supplies", contactName: "", email: "r@x.com", phone: "", taxId: "", notes: "", status: "active", createdOn: "2026-01-01", documents: [], ...o });
const project = (o: Partial<Project>): Project => ({ id: "p1", name: "Smith Kitchen Remodel", client: "Smith", description: "", status: "active", startOn: "2026-05-01", dueOn: "2026-08-01", tasks: [{ id: "t1", title: "Order cabinets", assignee: "", dueOn: "2026-06-18", repeat: "none", done: false, doneOn: null, followUpId: null }], ...o });

const ctx = (o: Partial<ChangeContext> = {}): ChangeContext => ({ today, now: NOW, invoices: [inv({})], licenses: [lic({})], equipment: [eq({})], contacts: [contact({})], vendors: [vendor({})], projects: [project({})], reminders: [], newId: (p) => `${p}-new`, ...o });
const build = (service: string, action: string, target: string, fields: unknown = {}): ChangeProposal => {
  const r = buildChange(service, action, target, fields, NOW, "p-1");
  if (!r.ok) throw new Error(r.error);
  return r.proposal;
};

describe("buildChange", () => {
  it("builds a card in plain words", () => {
    const p = build("invoices", "mark_paid", "INV-1001", { paidOn: "2026-06-14" });
    expect(p.title).toBe("Mark INV-1001 as paid");
    expect(p.lines).toContainEqual({ label: "Paid on", value: "2026-06-14" });
    expect(p.destructive).toBe(false);
  });
  it("marks deletes as destructive", () => expect(build("contacts", "delete", "Jane Roe").destructive).toBe(true));
  it("refuses services and actions it does not have, including send, pay and sign", () => {
    expect(buildChange("forms", "send", "x", {}, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("invoices", "send", "INV-1001", {}, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("projects", "delete", "Smith", {}, NOW, "p")).toMatchObject({ ok: false });
  });
  it("needs a target, and something to change for set", () => {
    expect(buildChange("invoices", "void", "  ", {}, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("equipment", "set", "Ford", {}, NOW, "p")).toMatchObject({ ok: false });
  });
  it("drops fields the action does not allow and checks the ones it does", () => {
    expect(build("equipment", "set", "Ford", { assignedTo: "Sam", amount: "5" }).fields).toEqual({ assignedTo: "Sam" });
    expect(buildChange("equipment", "set", "Ford", { status: "stolen" }, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("licenses", "renew", "Contractor", { expiresOn: "next year" }, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("contacts", "set", "Jane", { email: "nope" }, NOW, "p")).toMatchObject({ ok: false });
  });
  it("never passes along card numbers or passwords", () => {
    expect(buildChange("contacts", "set", "Jane", { notes: "card 4111 1111 1111 1111" }, NOW, "p")).toMatchObject({ ok: false });
    expect(buildChange("contacts", "set", "4111 1111 1111 1111", {}, NOW, "p")).toMatchObject({ ok: false });
  });
});

describe("findOne", () => {
  const names = ["Ford F-150", "Ford Ranger", "Extension Ladder"];
  it("takes an exact name, or the only record that contains every word", () => {
    expect(findOne(names, (n) => n, "ford f-150")).toEqual({ ok: true, record: "Ford F-150" });
    expect(findOne(names, (n) => n, "ladder")).toEqual({ ok: true, record: "Extension Ladder" });
  });
  it("will not guess between two, or invent one", () => {
    expect(findOne(names, (n) => n, "ford")).toMatchObject({ ok: false, error: expect.stringMatching(/More than one/) });
    expect(findOne(names, (n) => n, "boat trailer")).toMatchObject({ ok: false, error: expect.stringMatching(/could not find/) });
  });
});

describe("applyChange", () => {
  it("marks an invoice paid exactly as the Invoices button does", () => {
    const r = applyChange(build("invoices", "mark_paid", "INV-1001"), ctx());
    expect(r).toMatchObject({ ok: true, service: "invoices", id: "i1", after: { status: "paid", paidOn: today } });
    if (r.ok && "before" in r) expect(r.before).toMatchObject({ status: "sent" });
  });
  it("will not mark a draft, void or already-paid invoice paid", () => {
    for (const status of ["draft", "void", "paid"] as const) expect(applyChange(build("invoices", "mark_paid", "INV-1001"), ctx({ invoices: [inv({ status })] }))).toMatchObject({ ok: false });
  });
  it("deletes only a draft or void invoice", () => {
    expect(applyChange(build("invoices", "delete", "INV-1001"), ctx())).toMatchObject({ ok: false });
    expect(applyChange(build("invoices", "delete", "INV-1001"), ctx({ invoices: [inv({ status: "draft" })] }))).toMatchObject({ ok: true, after: null });
  });
  it("renews a license to the date given", () => {
    const r = applyChange(build("licenses", "renew", "Contractor License", { expiresOn: "2027-07-02" }), ctx());
    expect(r).toMatchObject({ ok: true, after: { expiresOn: "2027-07-02", stage: "not_started" } });
  });
  it("logs service on equipment and schedules the next one", () => {
    const r = applyChange(build("equipment", "log_service", "Ford F-150"), ctx());
    expect(r).toMatchObject({ ok: true, after: { lastServiceOn: today, nextServiceOn: "2026-09-13" } });
  });
  it("changes a contact and a vendor, and ticks off a task by its title", () => {
    expect(applyChange(build("contacts", "set", "Jane Roe", { email: "jane@roe.com" }), ctx())).toMatchObject({ ok: true, after: { email: "jane@roe.com", name: "Jane Roe" } });
    expect(applyChange(build("vendors", "deactivate", "Ridgeline"), ctx())).toMatchObject({ ok: true, after: { status: "inactive" } });
    const t = applyChange(build("projects", "complete_task", "Order cabinets"), ctx());
    expect(t).toMatchObject({ ok: true, id: "p1" });
    if (t.ok && "after" in t) expect((t.after as Project).tasks[0]).toMatchObject({ done: true, doneOn: today });
  });
  it("does nothing when the name matches no record or two", () => {
    expect(applyChange(build("equipment", "log_service", "Boat trailer"), ctx())).toMatchObject({ ok: false });
    expect(applyChange(build("equipment", "log_service", "Ford"), ctx({ equipment: [eq({}), eq({ id: "e2", name: "Ford Ranger" })] }))).toMatchObject({ ok: false });
  });
  it("expires after a day", () => {
    expect(applyChange(build("invoices", "void", "INV-1001"), ctx({ now: NOW + 25 * 3600_000 }))).toMatchObject({ ok: false, error: expect.stringMatching(/expired/) });
  });
});

describe("propose_change tool", () => {
  const state = (): ToolState => ({ config: emptyConfig(), snapshot: null, today, links: [], proposals: [], now: NOW });
  it("adds a card and saves nothing, and caps cards per turn", () => {
    const s = state();
    expect(JSON.parse(runTool(s, "propose_change", { service: "invoices", action: "void", target: "INV-1001" }))).toMatchObject({ proposed: "Void INV-1001" });
    expect(s.proposals).toHaveLength(1);
    runTool(s, "propose_change", { service: "invoices", action: "void", target: "INV-1002" });
    runTool(s, "propose_change", { service: "invoices", action: "void", target: "INV-1003" });
    expect(JSON.parse(runTool(s, "propose_change", { service: "invoices", action: "void", target: "INV-1004" }))).toHaveProperty("error");
    expect(s.proposals).toHaveLength(3);
  });
  it("returns the error for something it cannot do", () => {
    expect(JSON.parse(runTool(state(), "propose_change", { service: "invoices", action: "send", target: "INV-1001" }))).toHaveProperty("error");
  });
});

describe("calendar edits", () => {
  const rem = { id: "rem-cal-1", text: "Call the inspector", area: "Tasks" as const, href: "/app/calendar", on: "2026-06-20" };
  const out = (r: ReturnType<typeof applyChange>) => { if (!r.ok) throw new Error(r.error); return r; };

  it("adds a calendar reminder on the day given, and Undo has the list as it was", () => {
    const r = out(applyChange(build("calendar", "add_event", "Call the inspector", { on: "2026-06-20" }), ctx()));
    expect(r).toMatchObject({ service: "calendar", reminders: { before: [], after: [{ id: "rem-cal-new", text: "Call the inspector", on: "2026-06-20" }] } });
  });
  it("needs a day to add or move something, and checks it is a real date", () => {
    expect(buildChange("calendar", "add_event", "Call the inspector", {}, NOW, "p")).toMatchObject({ ok: false, error: expect.stringMatching(/Day/) });
    expect(buildChange("calendar", "move_event", "x", { on: "Friday" }, NOW, "p")).toMatchObject({ ok: false });
  });
  it("moves and removes a calendar reminder", () => {
    const moved = out(applyChange(build("calendar", "move_event", "Call the inspector", { on: "2026-06-25" }), ctx({ reminders: [rem] })));
    expect(moved).toMatchObject({ service: "calendar", reminders: { after: [{ id: "rem-cal-1", on: "2026-06-25", text: "Call the inspector" }] } });
    const gone = out(applyChange(build("calendar", "remove_event", "Call the inspector"), ctx({ reminders: [rem] })));
    expect(gone).toMatchObject({ service: "calendar", reminders: { before: [rem], after: [] } });
    expect(build("calendar", "remove_event", "x").destructive).toBe(true);
  });
  it("moves an invoice's due date, a task, a milestone and a service date by changing the record behind them", () => {
    const i = out(applyChange(build("calendar", "move_event", "INV-1001 due", { on: "2026-07-15" }), ctx()));
    expect(i).toMatchObject({ service: "invoices", id: "i1", audit: { area: "Calendar" } });
    if ("after" in i) expect(i.after).toMatchObject({ dueOn: "2026-07-15" });
    const t = out(applyChange(build("calendar", "move_event", "Order cabinets", { on: "2026-06-30" }), ctx()));
    expect(t).toMatchObject({ service: "projects", id: "p1" });
    if ("after" in t) expect((t.after as Project).tasks[0].dueOn).toBe("2026-06-30");
    const m = out(applyChange(build("calendar", "move_event", "Milestone: Framing", { on: "2026-07-01" }), ctx({ projects: [project({ milestones: [{ id: "m1", title: "Framing", dueOn: "2026-06-22", doneOn: null }] })] })));
    if ("after" in m) expect((m.after as Project).milestones?.[0].dueOn).toBe("2026-07-01");
    const e = out(applyChange(build("calendar", "move_event", "Service: Ford F-150", { on: "2026-07-10" }), ctx()));
    expect(e).toMatchObject({ service: "equipment", id: "e1" });
    if ("after" in e) expect(e.after).toMatchObject({ nextServiceOn: "2026-07-10" });
  });
  it("will not move a license expiry or remove a record's event, and says where to change it", () => {
    expect(applyChange(build("calendar", "move_event", "Contractor License expires", { on: "2027-01-01" }), ctx())).toMatchObject({ ok: false, error: expect.stringMatching(/renew/i) });
    expect(applyChange(build("calendar", "remove_event", "INV-1001 due"), ctx())).toMatchObject({ ok: false, error: expect.stringMatching(/Invoices/) });
  });
  it("will not make an invoice due before it was issued", () => {
    expect(applyChange(build("calendar", "move_event", "INV-1001 due", { on: "2026-04-01" }), ctx())).toMatchObject({ ok: false, error: expect.stringMatching(/before that/) });
  });
  it("does nothing when the event is not found or is ambiguous", () => {
    expect(applyChange(build("calendar", "move_event", "Boat show", { on: "2026-07-01" }), ctx())).toMatchObject({ ok: false });
    expect(applyChange(build("calendar", "move_event", "Contractor", { on: "2026-07-01" }), ctx({ licenses: [lic({}), lic({ id: "l2", name: "Contractor Bond" })] }))).toMatchObject({ ok: false, error: expect.stringMatching(/More than one/) });
  });
});

describe("a license's expiry only moves through renew", () => {
  it("set cannot change the expiry, even if asked, but still changes the other details", () => {
    expect(buildChange("licenses", "set", "Contractor License", { expiresOn: "2027-07-02" }, NOW, "p")).toMatchObject({ ok: false, error: expect.stringMatching(/Say what to change/) });
    const p = build("licenses", "set", "Contractor License", { expiresOn: "2027-07-02", issuer: "County Board" });
    expect(p.fields).toEqual({ issuer: "County Board" });
    const r = applyChange(p, ctx());
    expect(r).toMatchObject({ ok: true, after: { issuer: "County Board", expiresOn: "2026-07-02" } });
  });
});
