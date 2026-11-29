import { describe, expect, it } from "vitest";
import { agendaText, type CalendarEvent } from "@/lib/calendar/logic";

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({ id: "e", day: "2026-11-10", title: "Invoice INV-1 due", detail: "Acme, $100", kind: "Invoices", href: "/app/invoices", late: false, ...over });

describe("agendaText", () => {
  it("lists late items first, then each day with its events, and leaves out what is beyond the window", () => {
    const text = agendaText([
      ev({ id: "a", day: "2026-11-01", title: "Old invoice", late: true }),
      ev({ id: "b", day: "2026-11-10" }),
      ev({ id: "c", day: "2026-11-10", title: "Renew permit", kind: "Licenses", detail: "" }),
      ev({ id: "d", day: "2027-03-01", title: "Far away" }),
    ], "2026-11-05", 30);
    expect(text.startsWith("CALENDAR\nNext 30 days")).toBe(true);
    expect(text).toContain("3 items");
    expect(text.indexOf("LATE")).toBeLessThan(text.indexOf("[Invoices] Invoice INV-1 due: Acme, $100"));
    expect(text).toContain("[Licenses] Renew permit");
    expect(text).not.toContain("Far away");
  });
  it("says so when nothing is coming up", () => {
    expect(agendaText([], "2026-11-05")).toContain("Nothing is coming up.");
  });
});
