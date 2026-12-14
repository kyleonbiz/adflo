import { describe, expect, it } from "vitest";
import { parseTrialKind, starterRecords } from "@/lib/samples/starter";
import { summarizeTrial } from "@/lib/control/trial-midway";

const T = "2026-12-14";

describe("trial starter records", () => {
  it("defaults to a contractor for a missing or unknown answer", () => {
    for (const v of [null, undefined, "", "nonsense", 3]) expect(parseTrialKind(v)).toBe("contractor");
    expect(parseTrialKind("property")).toBe("property");
  });
  it("gives each kind three licenses and two vendors, five records in all, so the mid-trial email still reads them as examples", () => {
    for (const kind of ["contractor", "property"] as const) {
      const r = starterRecords(kind, T)!;
      expect(r.licenses).toHaveLength(3);
      expect(r.vendors).toHaveLength(2);
      expect(summarizeTrial({ totalRecords: r.licenses.length + r.vendors.length, documents: 0, licenses: [] }, T).ownWork).toBe(false);
    }
  });
  it("a property manager starts with property records, not a roofer's", () => {
    const r = JSON.stringify(starterRecords("property", T));
    expect(r).toMatch(/Property management license|Property liability/);
    expect(r).not.toMatch(/contractor license|Roofing|Northline/i);
    expect(JSON.stringify(starterRecords("contractor", T))).toMatch(/State contractor license/);
  });
});
