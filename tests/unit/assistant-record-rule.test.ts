import { describe, expect, it } from "vitest";
import { recordRuleTurn } from "@/lib/assistant/record-rule";

const today = "2026-06-15";
const turn = (m: string) => recordRuleTurn(m, today);
const params = (href: string) => Object.fromEntries(new URL(href, "http://x").searchParams);

describe("project, license and equipment rule replies", () => {
  it("opens the project form with the details in, and says nothing is saved yet", () => {
    const t = turn("Start a project called Smith Kitchen Remodel for Smith Residence due Aug 1")!;
    expect(t.proposals).toBeUndefined();
    expect(t.links![0].href.startsWith("/app/projects?")).toBe(true);
    expect(params(t.links![0].href)).toMatchObject({ new: "1", name: "Smith Kitchen Remodel", client: "Smith Residence", dueOn: "2026-08-01" });
    expect(t.text).toMatch(/Nothing is saved until you do/);
  });

  it("opens the license form with the right kind and expiry", () => {
    const t = turn("Add my general liability insurance, expires March 3, from Summit Mutual")!;
    expect(t.links![0].href.startsWith("/app/licenses?")).toBe(true);
    expect(params(t.links![0].href)).toMatchObject({ new: "1", name: "General Liability Insurance", category: "insurance", expiresOn: "2027-03-03", issuer: "Summit Mutual" });
  });

  it("opens the equipment form with the type, plate, person and dates", () => {
    const t = turn("Add a truck: 2021 Ford F-150, plate ABC1234, assigned to Mike Alvarez, service due Aug 1")!;
    expect(t.links![0].href.startsWith("/app/equipment?")).toBe(true);
    expect(params(t.links![0].href)).toMatchObject({ new: "1", name: "2021 Ford F-150", type: "vehicle", identifier: "ABC1234", assignedTo: "Mike Alvarez", nextServiceOn: "2026-08-01" });
  });

  it("asks for a name when only the client is given", () => {
    const t = turn("start a project for Smith Residence due Aug 1")!;
    expect(t.text).toMatch(/What should it be called/);
    expect(params(t.links![0].href)).toMatchObject({ client: "Smith Residence", dueOn: "2026-08-01" });
    expect(params(t.links![0].href).name).toBeUndefined();
  });

  it("refuses to pass along a card-like number, and never puts it in a link", () => {
    const t = turn("add a truck named Big Blue, serial 4111111111111111");
    if (t) expect(JSON.stringify(t)).not.toContain("4111111111111111");
  });

  it("leaves everything else to the other rules and the AI", () => {
    for (const m of ["new project", "add a permit", "what projects are late?", "invoice Acme $500", "add Jane Roe as a contact", "How are we doing?"]) expect(turn(m)).toBeNull();
  });
});
