import { describe, expect, it } from "vitest";
import { parseRecordRequest } from "@/lib/assistant/record-parse";

const today = "2026-06-15"; // a Monday
const parse = (s: string) => parseRecordRequest(s, today);
const ok = (s: string, kind: "projects" | "licenses" | "equipment") => { const r = parse(s); if (r.kind !== kind) throw new Error(`${s} -> ${JSON.stringify(r)}`); return r; };

describe("projects", () => {
  it("reads a name, a client and a due date", () => {
    expect(ok("Start a project called Smith Kitchen Remodel for Smith Residence due Aug 1", "projects")).toEqual({
      kind: "projects", missing: [], fields: { name: "Smith Kitchen Remodel", client: "Smith Residence", dueOn: "2026-08-01" },
    });
    expect(ok("create a new project: Roof Repair on Elm St, due Friday", "projects").fields).toEqual({ name: "Roof Repair on Elm St", dueOn: "2026-06-19" });
    expect(ok("hey Addy, could you add Deck Build as a project due in 3 weeks", "projects").fields).toEqual({ name: "Deck Build", dueOn: "2026-07-06" });
    expect(ok("new project named Garage Conversion", "projects").fields).toEqual({ name: "Garage Conversion" });
  });
  it("asks for a name rather than inventing one from the client", () => {
    expect(ok("start a project for Smith Residence due Aug 1", "projects")).toMatchObject({ missing: ["name"], fields: { client: "Smith Residence", dueOn: "2026-08-01" } });
  });
});

describe("licenses and insurance", () => {
  it("reads the name, the kind, the expiry and who issued it", () => {
    expect(ok("Add my general liability insurance, expires March 3", "licenses").fields).toEqual({ name: "General Liability Insurance", category: "insurance", expiresOn: "2027-03-03" });
    expect(ok("add a license named State Contractor License, expires 12/31/2026, issued by State Board", "licenses").fields).toEqual({
      name: "State Contractor License", expiresOn: "2026-12-31", issuer: "State Board",
    });
    expect(ok("track my city building permit expiring in 2 months", "licenses").fields).toEqual({ name: "City Building Permit", category: "permit", expiresOn: "2026-08-15" });
    expect(ok("record workers comp policy valid until 2026-11-30", "licenses").fields).toEqual({ name: "Workers Comp Policy", category: "policy", expiresOn: "2026-11-30" });
  });
  it("leaves the kind blank for a plain 'license', since it could be business or professional", () => {
    expect(ok("add my contractor license expires Jan 5", "licenses").fields.category).toBeUndefined();
  });
  it("does not cut a name short because it has a date word in it", () => {
    expect(ok("add a permit named Renewal Permit 2026", "licenses").fields.name).toBe("Renewal Permit 2026");
  });
});

describe("equipment", () => {
  it("reads a vehicle with plate, person, place and dates", () => {
    expect(ok("Add a truck: 2021 Ford F-150, plate ABC1234, assigned to Mike Alvarez, kept at the shop, service due Aug 1, warranty ends Dec 15", "equipment").fields).toEqual({
      name: "2021 Ford F-150", type: "vehicle", identifier: "ABC1234", assignedTo: "Mike Alvarez", location: "shop", nextServiceOn: "2026-08-01", warrantyEndsOn: "2026-12-15",
    });
  });
  it("reads a tool, an HVAC unit and keys from the words used", () => {
    expect(ok("Track my DeWalt drill, assigned to Mike", "equipment").fields).toEqual({ name: "DeWalt drill", type: "tool", assignedTo: "Mike" });
    expect(ok("add an hvac unit named Rooftop Unit 2, serial RTU-4471", "equipment").fields).toEqual({ name: "Rooftop Unit 2", type: "hvac", identifier: "RTU-4471" });
    expect(ok("log a key named Unit 4 front door", "equipment").fields).toEqual({ name: "Unit 4 front door", type: "key" });
  });
  it("does not lose a name that contains the word service", () => {
    expect(ok("add a van named Service Van", "equipment").fields.name).toBe("Service Van");
  });
});

describe("stepping aside", () => {
  it("leaves everything unclear, or meant for the other rules, alone", () => {
    for (const s of [
      "", "new project", "add a project", "add a permit", "add my insurance", "add a truck", "add a tool", "add equipment",
      "what projects are late?", "show my licenses", "which truck does Mike have?",
      "add insurance agent Pat", "add a key box for the lobby", "add Jane Roe as a contact", "add Ridgeline as a vendor", "invoice Acme $500 for the project",
      "start a project and then email everyone about it tomorrow morning because the client asked", "remind me to renew the permit",
    ]) expect(parse(s).kind, s).toBe("none");
  });
});
