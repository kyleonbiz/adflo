import { describe, expect, it } from "vitest";
import { areaLabel } from "@/lib/modules/area-label";
import { AUDIT_AREAS } from "@/lib/audit/logic";
import { EVENT_KINDS } from "@/lib/calendar/logic";

describe("areaLabel", () => {
  it("shows the E-Files name for what older records call Documents, and leaves every other name alone", () => {
    expect(areaLabel("Documents")).toBe("E-Files");
    for (const other of ["Invoices", "Licenses", "Vendors", "Tasks", "Forms", "Equipment", "Reports", "Reminders", "Support"]) expect(areaLabel(other)).toBe(other);
  });
  it("is only a display name: what is saved keeps its value, so earlier activity, reminders and calendar items still match", () => {
    expect(AUDIT_AREAS).toContain("Documents");
    expect(EVENT_KINDS).toContain("Documents");
  });
});
