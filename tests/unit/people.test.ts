import { describe, expect, it } from "vitest";
import type { Equipment } from "@/lib/equipment/types";
import type { License } from "@/lib/licenses/types";
import { credentialSummary, credentialsOf, equipmentOf, markFormer, peopleToCsv, personFromForm, summarize, validatePerson, type PersonForm } from "@/lib/people/logic";
import type { Person } from "@/lib/people/types";

const today = "2026-11-30";
const person = (over: Partial<Person> = {}): Person => ({
  id: "p1", name: "Sam Rivera", role: "Electrician", kind: "employee", status: "active", email: "", phone: "", startedOn: "2025-03-01", endedOn: null, notes: "", createdOn: "2026-01-01", ...over,
});
const lic = (over: Partial<License> = {}): License => ({
  id: "l1", name: "Journeyman card", category: "certification", issuer: "State", number: "J-1", holder: "", issuedOn: "2025-12-01", expiresOn: "2027-12-01",
  renewalTermMonths: 24, reminderDays: [60, 30, 7], stage: "not_started", requiredDocuments: [], notes: "", ...over,
});
const gear = (over: Partial<Equipment> = {}): Equipment => ({
  id: "e1", name: "Truck 2", type: "vehicle", identifier: "", location: "", assignedTo: "Sam Rivera", status: "in_service", purchasedOn: null, warrantyEndsOn: null,
  nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2026-01-01", ...over,
});
const form = (over: Partial<PersonForm> = {}): PersonForm => ({ name: "Sam Rivera", role: "", kind: "employee", status: "active", email: "", phone: "", startedOn: "", endedOn: "", notes: "", ...over });

describe("validatePerson", () => {
  it("needs a name and sane email and dates", () => {
    expect(validatePerson(form())).toEqual({});
    expect(validatePerson(form({ name: " " })).name).toBeTruthy();
    expect(validatePerson(form({ email: "nope" })).email).toBeTruthy();
    expect(validatePerson(form({ startedOn: "2026-13-40" })).startedOn).toBeTruthy();
    expect(validatePerson(form({ startedOn: "2026-05-01", endedOn: "2026-04-01" })).endedOn).toMatch(/before/);
  });
});

describe("credentials by person", () => {
  it("matches a linked credential by id, and an older one by holder name", () => {
    const linked = lic({ id: "a", personId: "p1", holder: "" });
    const byName = lic({ id: "b", holder: "  sam   rivera " });
    const other = lic({ id: "c", personId: "p2", holder: "Sam Rivera" }); // linked elsewhere: the link wins over the name
    const company = lic({ id: "d", holder: "Acme LLC" });
    expect(credentialsOf(person(), [linked, byName, other, company]).map((l) => l.id)).toEqual(["a", "b"]);
  });
  it("counts expired and expiring credentials and finds the next expiry", () => {
    const list = [lic({ id: "a", personId: "p1", expiresOn: "2026-11-01" }), lic({ id: "b", personId: "p1", expiresOn: "2026-12-10" }), lic({ id: "c", personId: "p1", expiresOn: "2028-01-01" })];
    const s = credentialSummary(person(), list, today);
    expect(s).toMatchObject({ total: 3, expired: 1, expiring: 1, worst: "expired" });
    expect(s.nextExpiry).toMatchObject({ on: "2026-12-10", daysLeft: 10 });
  });
  it("is calm for a person with nothing recorded", () => {
    expect(credentialSummary(person(), [], today)).toEqual({ total: 0, expired: 0, expiring: 0, worst: null, nextExpiry: null });
  });
});

describe("equipment they have", () => {
  it("matches by assigned name and skips retired items", () => {
    expect(equipmentOf(person(), [gear(), gear({ id: "e2", status: "retired" }), gear({ id: "e3", assignedTo: "Pat" })]).map((e) => e.id)).toEqual(["e1"]);
  });
});

describe("summary and lifecycle", () => {
  it("counts only active people toward credential alerts", () => {
    const people = [person(), person({ id: "p2", name: "Pat", status: "former" })];
    const list = [lic({ personId: "p1", expiresOn: "2026-11-01" }), lic({ id: "x", personId: "p2", expiresOn: "2026-11-01" })];
    expect(summarize(people, list, today)).toEqual({ total: 2, active: 1, former: 1, withExpired: 1, withExpiring: 0, reviewsDue: 0 });
  });
  it("keeps the record when someone leaves, and stamps the end date once", () => {
    const gone = markFormer(person(), today);
    expect(gone).toMatchObject({ status: "former", endedOn: today });
    expect(markFormer({ ...gone, endedOn: "2026-10-01" }, today).endedOn).toBe("2026-10-01");
  });
  it("builds a record from the form", () => {
    expect(personFromForm(form({ name: "  Lee  ", status: "former" }), "p9", today)).toMatchObject({ id: "p9", name: "Lee", status: "former", endedOn: today, startedOn: null });
    expect(personFromForm(form({ kind: "bogus" }), "p9", today).kind).toBe("employee");
  });
  it("exports a CSV with a header and escaped cells", () => {
    const csv = peopleToCsv([person({ name: 'Sam "Sparky" Rivera' })]);
    expect(csv.split(/\r?\n/)[0]).toBe("Name,Role,Type,Status,Email,Phone,Started,Ended");
    expect(csv).toContain('"Sam ""Sparky"" Rivera"');
  });
});
