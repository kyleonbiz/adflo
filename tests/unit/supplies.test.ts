import { describe, expect, it } from "vitest";
import { MAX_COUNT, adjust, filterSupplies, isLow, isOut, reorderCsv, reorderGroups, reorderText, summarize, supplyFromForm, suppliesToCsv, toBuy, validateSupply, type SupplyForm } from "@/lib/supplies/logic";
import type { Supply } from "@/lib/supplies/types";

const TODAY = "2026-12-19";
const form = (o: Partial<SupplyForm> = {}): SupplyForm => ({ name: "Wire nuts", category: "Electrical", unit: "box", onHand: "10", reorderAt: "3", restockTo: "", location: "Truck 2", supplier: "Grainger", note: "", ...o });
const sup = (o: Partial<Supply> = {}): Supply => ({ id: "s1", name: "Wire nuts", category: "Electrical", unit: "box", onHand: 10, reorderAt: 3, restockTo: null, location: "", supplier: "", note: "", countedOn: "2026-12-01", createdOn: "2026-12-01", ...o });

describe("validateSupply", () => {
  it("accepts a good form", () => expect(validateSupply(form())).toEqual({}));
  it("catches each problem", () => {
    expect(validateSupply(form({ name: " " })).name).toBeTruthy();
    expect(validateSupply(form({ category: "Boats" })).category).toBeTruthy();
    expect(validateSupply(form({ unit: "" })).unit).toBeTruthy();
    expect(validateSupply(form({ onHand: "-1" })).onHand).toBeTruthy();
    expect(validateSupply(form({ onHand: "2.5" })).onHand).toBeTruthy();
    expect(validateSupply(form({ reorderAt: "x" })).reorderAt).toBeTruthy();
    expect(validateSupply(form({ restockTo: "abc" })).restockTo).toBeTruthy();
    expect(validateSupply(form({ restockTo: "3" })).restockTo).toMatch(/more than the reorder/);
    expect(validateSupply(form({ restockTo: "12" }))).toEqual({});
  });
});

describe("supplyFromForm and adjust", () => {
  it("builds a record", () => expect(supplyFromForm(form({ restockTo: "12" }), "x", TODAY)).toMatchObject({ name: "Wire nuts", onHand: 10, reorderAt: 3, restockTo: 12, countedOn: TODAY, createdOn: TODAY }));
  it("keeps the counted day unless the count changed", () => {
    const old = sup({ countedOn: "2026-11-01", createdOn: "2026-10-01" });
    expect(supplyFromForm(form(), "s1", TODAY, old)).toMatchObject({ countedOn: "2026-11-01", createdOn: "2026-10-01" });
    expect(supplyFromForm(form({ onHand: "4" }), "s1", TODAY, old).countedOn).toBe(TODAY);
  });
  it("adjusts within zero and the limit and stamps the day", () => {
    expect(adjust(sup(), -1, TODAY)).toMatchObject({ onHand: 9, countedOn: TODAY });
    expect(adjust(sup({ onHand: 0 }), -1, TODAY).onHand).toBe(0);
    expect(adjust(sup({ onHand: MAX_COUNT }), 1, TODAY).onHand).toBe(MAX_COUNT);
  });
});

describe("low, out and what to buy", () => {
  it("is low at or below the reorder level, never when it is 0", () => {
    expect(isLow(sup({ onHand: 3 }))).toBe(true);
    expect(isLow(sup({ onHand: 4 }))).toBe(false);
    expect(isLow(sup({ onHand: 0, reorderAt: 0 }))).toBe(false);
    expect(isOut(sup({ onHand: 0 }))).toBe(true);
    expect(isOut(sup({ onHand: 0, reorderAt: 0 }))).toBe(false);
  });
  it("buys up to the target, or twice the reorder level, and at least one", () => {
    expect(toBuy(sup({ onHand: 4 }))).toBe(0);
    expect(toBuy(sup({ onHand: 1 }))).toBe(5);
    expect(toBuy(sup({ onHand: 1, restockTo: 20 }))).toBe(19);
    expect(toBuy(sup({ onHand: 3, reorderAt: 3, restockTo: 3 }))).toBe(3);
    expect(toBuy(sup({ onHand: 6, reorderAt: 6, restockTo: 6 }))).toBe(6);
  });
  it("summarizes", () => expect(summarize([sup(), sup({ id: "2", onHand: 2 }), sup({ id: "3", onHand: 0 })])).toEqual({ count: 3, low: 2, out: 1 }));
});

describe("filtering and the reorder list", () => {
  const list = [sup({ id: "a", name: "Zip ties", category: "Fasteners & hardware", onHand: 50, supplier: "Fastenal" }), sup({ id: "b", name: "Gloves", category: "Safety gear", onHand: 1, reorderAt: 4, supplier: "Grainger", location: "Shop" }), sup({ id: "c", name: "Tape", onHand: 0, supplier: "" })];
  const all = { query: "", category: "all", show: "all" as const };
  it("puts low items first, then by name, and filters", () => {
    expect(filterSupplies(list, all).map((s) => s.id)).toEqual(["b", "c", "a"]);
    expect(filterSupplies(list, { ...all, show: "low" }).map((s) => s.id)).toEqual(["b", "c"]);
    expect(filterSupplies(list, { ...all, show: "out" }).map((s) => s.id)).toEqual(["c"]);
    expect(filterSupplies(list, { ...all, category: "Safety gear" }).map((s) => s.id)).toEqual(["b"]);
    expect(filterSupplies(list, { ...all, query: "fastenal" }).map((s) => s.id)).toEqual(["a"]);
  });
  it("groups the reorder list by supplier, unnamed last", () => {
    expect(reorderGroups(list).map((g) => [g.supplier, g.items.map((i) => i.name)])).toEqual([["Grainger", ["Gloves"]], ["", ["Tape"]]]);
  });
  it("writes the list as text and CSV", () => {
    const t = reorderText(list, TODAY);
    for (const part of ["SUPPLIES TO REORDER", "2 items running low", "GRAINGER", "Gloves: buy 7 box (1 on hand, reorder at 4), kept at Shop", "NO SUPPLIER SET"]) expect(t).toContain(part);
    expect(reorderText([sup()], TODAY)).toContain("Nothing is running low.");
    expect(reorderCsv(list).split("\r\n")[1]).toBe("Grainger,Gloves,Safety gear,7,box,1,4,Shop");
    expect(suppliesToCsv(list).split("\r\n")[0]).toBe("Item,Category,On hand,Unit,Reorder at,Restock to,Location,Supplier,Last counted,Note");
  });
});
