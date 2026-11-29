import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER_DAYS, equipmentAlerts, equipmentIcsEvents, equipmentReminderDays, nextEquipmentReminder, parseReminderDays, thresholdEquipment, validateEquipment } from "@/lib/equipment/logic";
import { buildDigest } from "@/lib/reminders/digest";
import type { Equipment } from "@/lib/equipment/types";

const TODAY = "2026-11-30"; // a Monday is 2026-11-30? use a non-Monday check below
const eq = (o: Partial<Equipment> = {}): Equipment => ({
  id: "e1", name: "Ford F-150", type: "vehicle", identifier: "", location: "", assignedTo: "", status: "in_service", purchasedOn: null,
  warrantyEndsOn: null, nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2026-01-01", ...o,
});

describe("equipment reminder days", () => {
  it("default to a month and a week ahead, and a chosen list replaces them (largest first)", () => {
    expect(equipmentReminderDays(eq())).toEqual([...DEFAULT_REMINDER_DAYS]);
    expect(equipmentReminderDays(eq({ reminderDays: [7, 60, 7, 14] }))).toEqual([60, 14, 7]);
    expect(equipmentReminderDays(eq({ reminderDays: [] }))).toEqual([30, 7]);
  });
  it("are read from text, with the reason when they cannot be", () => {
    expect(parseReminderDays("30, 7, 60")).toEqual({ days: [60, 30, 7] });
    for (const bad of ["", "abc", "0", "1.5", "900", "1,2,3,4,5,6,7,8,9"]) expect(parseReminderDays(bad).error, bad).toBeTruthy();
    expect(validateEquipment({ name: "x", purchasedOn: "", warrantyEndsOn: "", nextServiceOn: "", nextInspectionOn: "", serviceEveryDays: "", reminderDays: "nope" }).reminderDays).toBeTruthy();
    expect(validateEquipment({ name: "x", purchasedOn: "", warrantyEndsOn: "", nextServiceOn: "", nextInspectionOn: "", serviceEveryDays: "", reminderDays: "30, 7" })).toEqual({});
  });
});

describe("equipment alerts follow the reminder days", () => {
  it("raise 'due soon' once the first reminder is reached, not before", () => {
    const e = eq({ nextServiceOn: "2026-12-14", reminderDays: [14, 3] }); // 14 days away
    expect(equipmentAlerts(e, TODAY).map((a) => a.message)).toEqual(["Service due in 14 days"]);
    expect(equipmentAlerts({ ...e, nextServiceOn: "2026-12-20" }, TODAY)).toEqual([]); // 20 days away: not yet
    expect(equipmentAlerts(eq({ nextServiceOn: "2026-12-20" }), TODAY).map((a) => a.severity)).toEqual(["warning"]); // the default month window
  });
});

describe("reminder days start the reminder email", () => {
  it("finds items exactly a reminder day away, or due today, and skips retired ones", () => {
    const hit = eq({ id: "a", nextServiceOn: "2026-12-07" }); // 7 days
    const miss = eq({ id: "b", nextServiceOn: "2026-12-08" }); // 8 days
    const today = eq({ id: "c", nextInspectionOn: TODAY });
    const retired = eq({ id: "d", nextServiceOn: "2026-12-07", status: "retired" });
    const found = thresholdEquipment([hit, miss, today, retired], TODAY);
    expect(found.map((f) => `${f.equipment.id}:${f.label}:${f.left}`)).toEqual(["a:Service:7", "c:Inspection:0"]);
  });
  it("makes a digest on a reminder day even when it is not Monday, and none when no reminder day is hit", () => {
    const day = "2026-12-02"; // a Wednesday
    const base = { licenses: [], vendors: [] };
    const reminding = buildDigest({ ...base, equipment: [eq({ nextServiceOn: "2026-12-09" })] }, day); // 7 days away
    expect(reminding?.reasons).toEqual(["threshold"]);
    expect(buildDigest({ ...base, equipment: [eq({ nextServiceOn: "2026-12-10" })] }, day)).toBeNull(); // 8 days away: due soon, but no reminder day
  });
});

describe("next reminder and calendar", () => {
  it("names the next reminder day and what it is about", () => {
    const e = eq({ nextServiceOn: "2026-12-31", warrantyEndsOn: "2027-03-01", reminderDays: [30, 7] });
    expect(nextEquipmentReminder(e, TODAY)).toEqual({ on: "2026-12-01", label: "Service", daysBefore: 30 });
    expect(nextEquipmentReminder(eq(), TODAY)).toBeNull();
  });
  it("puts each reminder on the owner's own calendar, leaving out ones that have passed", () => {
    const events = equipmentIcsEvents([eq({ nextServiceOn: "2026-12-10", reminderDays: [30, 7] })], TODAY);
    expect(events.map((e) => e.summary)).toEqual(["Service in 7 days: Ford F-150", "Service: Ford F-150"]);
    expect(events.map((e) => e.day)).toEqual(["2026-12-03", "2026-12-10"]);
  });
});
