import { describe, expect, it } from "vitest";
import { MAX_HISTORY, historySummary, historyText, manualEvent, recordChanges, timeline, withEvent } from "@/lib/equipment/history";
import { equipmentRegisterText, logService } from "@/lib/equipment/logic";
import type { Equipment } from "@/lib/equipment/types";

const T = "2026-11-29";
const eq = (o: Partial<Equipment> = {}): Equipment => ({ id: "e1", name: "Van 2", type: "vehicle", identifier: "", location: "Shop", assignedTo: "Pat", status: "in_service", purchasedOn: "2024-05-01", warrantyEndsOn: "2027-05-01", nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2025-01-10", ...o });
let n = 0;
const id = () => `h${++n}`;

describe("logService", () => {
  it("writes the service into the history as well as the dates", () => {
    const r = logService(eq({ serviceEveryDays: 90, status: "in_repair" }), T, "h-x");
    expect(r).toMatchObject({ lastServiceOn: T, nextServiceOn: "2027-02-27", status: "in_service" });
    expect(r.history).toEqual([{ id: "h-x", on: T, kind: "service", text: "Service done and back in service", auto: true }]);
  });
});

describe("recordChanges", () => {
  it("writes moves, hand-overs and status changes, and nothing when nothing changed", () => {
    const before = eq();
    expect(recordChanges(before, { ...before }, T, id).history).toBeUndefined();
    const after = recordChanges(before, { ...before, location: "Yard", assignedTo: "Sam", status: "in_repair" }, T, id);
    expect((after.history ?? []).map((h) => [h.kind, h.text])).toEqual([
      ["moved", "Moved from Shop to Yard"], ["assigned", "Passed from Pat to Sam"], ["status", "Marked in repair (was in service)"],
    ]);
    expect(after.history!.every((h) => h.auto && h.on === T)).toBe(true);
  });

  it("words first assignments and returns plainly", () => {
    const blank = eq({ location: "", assignedTo: "" });
    expect(recordChanges(blank, { ...blank, location: "Truck 3", assignedTo: "Pat" }, T, id).history!.map((h) => h.text)).toEqual(["Now kept at Truck 3", "Assigned to Pat"]);
    expect(recordChanges(eq(), { ...eq(), assignedTo: "" }, T, id).history![0].text).toBe("Returned by Pat");
  });
});

describe("manualEvent", () => {
  it("makes a line from what was typed, tidying the text and the cost", () => {
    expect(manualEvent("x", { on: "2026-11-01", kind: "repair", text: "  New\nbrake pads ", cost: "$1,250.40" })).toEqual({ id: "x", on: "2026-11-01", kind: "repair", text: "New brake pads", cost: 1250 });
    expect(manualEvent("x", { on: "2026-11-01", kind: "note", text: "Painted", cost: "" })!.cost).toBeNull();
  });
  it("refuses an empty line, a bad date or a kind that does not exist, and drops a cost that is not a number", () => {
    expect(manualEvent("x", { on: "2026-11-01", kind: "note", text: "  ", cost: "" })).toBeNull();
    expect(manualEvent("x", { on: "soon", kind: "note", text: "x", cost: "" })).toBeNull();
    expect(manualEvent("x", { on: "2026-11-01", kind: "wow" as never, text: "x", cost: "" })).toBeNull();
    expect(manualEvent("x", { on: "2026-11-01", kind: "service", text: "x", cost: "abc" })!.cost).toBeNull();
    expect(manualEvent("x", { on: "2026-11-01", kind: "service", text: "x", cost: "-5" })!.cost).toBeNull();
  });
});

describe("timeline and summary", () => {
  const item = withEvent(withEvent(eq(), { id: "a", on: "2026-03-01", kind: "service", text: "Oil change", cost: 120 }), { id: "b", on: "2026-09-10", kind: "repair", text: "Brakes", cost: 480 });

  it("is newest first and includes what the record itself says", () => {
    const lines = timeline(item, T);
    expect(lines.map((l) => l.text)).toEqual(["Brakes", "Oil change", "Added to AdFlo", "Purchased"]);
    expect(lines.map((l) => l.on)).toEqual([...lines.map((l) => l.on)].sort().reverse());
    expect(lines.at(-1)!.kind).toBe("purchased");
    expect(timeline(eq({ warrantyEndsOn: "2026-01-01" }), T).find((l) => l.kind === "warranty")!.text).toBe("Warranty ended");
    expect(timeline(eq(), T).some((l) => l.kind === "warranty")).toBe(false); // still running: not history yet
  });

  it("totals what upkeep cost and finds the last service", () => {
    expect(historySummary(item)).toEqual({ spent: 600, lastService: "2026-03-01", services: 1 });
    expect(historySummary(eq({ lastServiceOn: "2026-10-01" }))).toEqual({ spent: 0, lastService: "2026-10-01", services: 0 });
    expect(historySummary(eq())).toEqual({ spent: 0, lastService: null, services: 0 });
  });

  it("keeps only the newest lines when a history grows very long", () => {
    let e = eq();
    for (let i = 0; i < MAX_HISTORY + 20; i++) e = withEvent(e, { id: `n${i}`, on: T, kind: "note", text: `line ${i}` });
    expect(e.history).toHaveLength(MAX_HISTORY);
    expect(e.history![0].id).toBe("n20");
  });
});

describe("documents to file", () => {
  it("the register lists each item with only the details it has", () => {
    const text = equipmentRegisterText([eq({ identifier: "VIN123", nextServiceOn: "2026-12-01" })], T);
    expect(text).toContain("EQUIPMENT REGISTER");
    expect(text).toContain("1 item");
    expect(text).toContain("VAN 2 (Vehicle, In service)");
    expect(text).toContain("Identifier: VIN123");
    expect(text).toContain("Kept at: Shop");
    expect(text).not.toContain("Service vendor");
    expect(equipmentRegisterText([], T)).toContain("0 items");
  });
  it("the history document has its summary and every line, newest first", () => {
    const item = withEvent(eq(), { id: "h1", on: "2026-10-01", kind: "service", text: "Oil change", cost: 250 });
    const text = historyText(item, T);
    expect(text.startsWith("EQUIPMENT HISTORY: VAN 2")).toBe(true);
    expect(text).toContain("Services logged: 1");
    expect(text).toContain("Spent on upkeep: $250");
    expect(text).toContain("Oil change ($250)");
    expect(text.indexOf("Oil change")).toBeLessThan(text.indexOf("Added to AdFlo"));
  });
});
