import { describe, expect, it } from "vitest";
import { buildDuties } from "@/lib/duties/logic";

const src = { invoices: [], licenses: [], projects: [], vendors: [], equipment: [] };
const extras = { people: [], expenses: [], supplies: [], submissions: [] };

describe("buildDuties", () => {
  it("lists twelve duties in four groups with honest coverage", () => {
    const v = buildDuties(src, extras, "2026-12-17");
    expect(v.groups).toHaveLength(4);
    expect(v.groups.flatMap((g) => g.duties)).toHaveLength(12);
    expect(v.counts).toEqual({ covered: 8, partial: 2, outside: 2 });
  });
  it("shows what needs doing from the records", () => {
    const v = buildDuties(src, { ...extras, supplies: [{ id: "s", name: "Gloves", category: "Consumables", unit: "box", onHand: 0, reorderAt: 2, restockTo: 0, location: "", supplier: "", note: "", updatedOn: "2026-12-01" } as never] }, "2026-12-17");
    const s = v.groups[2].duties[0];
    expect(s.live.tone).toBe("danger");
    expect(s.live.text).toContain("1 out");
  });
});
