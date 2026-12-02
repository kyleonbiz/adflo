import { describe, expect, it } from "vitest";
import { addyWork } from "@/lib/assistant/work";
import type { AuditEntry } from "@/lib/audit/logic";

const e = (verb: string, at = "2026-12-03T10:00:00Z"): AuditEntry => ({ id: verb + at, by: "Kyle", verb, what: "x", area: "Tasks", href: "/app/x", at });

describe("addyWork", () => {
  it("counts approved proposals, tasks, reminders and to-dos in the month", () => {
    const w = addyWork([
      e("approved Addy's proposal to add"), e("approved Addy's proposal to create"), e("asked Addy to create the task"), e("asked Addy to set a reminder:"),
      e("asked Addy to add"), e("asked Addy to tick off"),
    ], "2026-12");
    expect(w).toEqual({ records: 2, tasks: 1, reminders: 1, todos: 2, total: 6 });
  });
  it("skips rejected and undone proposals, other months and other activity", () => {
    expect(addyWork([e("rejected Addy's proposal:"), e("undid Addy's proposal:"), e("created"), e("approved Addy's proposal to add", "2026-11-30T10:00:00Z")], "2026-12").total).toBe(0);
  });
});
