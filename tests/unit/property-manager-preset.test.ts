import { describe, expect, it } from "vitest";
import { PRESETS, licensesFor, paperworkFor, projectsFor } from "@/lib/setup/industries";
import { recommendModules } from "@/lib/setup/logic";

describe("Real estate setup for property managers", () => {
  it("brings the licenses, inspections and insurance a property manager renews, next to the broker ones", () => {
    const names = licensesFor("Real estate").map((l) => l.name);
    expect(names).toEqual(expect.arrayContaining(["Real estate broker license", "Property management license", "Rental property registration", "Fire safety inspection", "Property liability insurance"]));
  });
  it("brings the paperwork, project templates and approvals they use", () => {
    expect(paperworkFor("Real estate").map((p) => p.form.name)).toEqual(expect.arrayContaining(["Move-in and move-out inspection", "Notice to enter", "Maintenance request", "Annual unit inspection"]));
    expect(projectsFor("Real estate").map((p) => p.name)).toEqual(["Unit Turnover", "Annual Property Inspections"]);
    expect(PRESETS["Real estate"].chains.requests).toEqual(["Property manager", "Owner"]);
    expect(PRESETS["Real estate"].vendorDocs).toContain("Certificate of liability insurance");
  });
  it("recommends vendors and equipment (appliances, HVAC, keys) as well as contacts and forms", () => {
    const ids = recommendModules("Real estate", "").map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["crm", "vendors", "equipment", "licenses", "forms", "projects"]));
  });
});
