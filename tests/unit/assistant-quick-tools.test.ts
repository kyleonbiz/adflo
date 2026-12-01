import { describe, expect, it } from "vitest";
import { adfloGuide } from "@/lib/assistant/knowledge";
import { runTool, TOOL_DEFS, type ToolState } from "@/lib/assistant/tools";
import { emptyConfig } from "@/lib/setup/types";

const state = (): ToolState => ({ config: emptyConfig(), snapshot: null, today: "2026-12-01", links: [], proposals: [], actions: [], now: 0 });

describe("quick-action tools (the owner's own to-dos, reminders and reports)", () => {
  it("queues a to-do for today, or for a later day", () => {
    const s = state();
    expect(JSON.parse(runTool(s, "add_todo", { title: "Call Chris" }))).toHaveProperty("queued");
    runTool(s, "add_todo", { title: "Order toner", day: "2026-12-12" });
    runTool(s, "add_todo", { title: "Past", day: "2026-11-01" });
    expect(s.actions).toEqual([{ kind: "todo", title: "Call Chris" }, { kind: "todo", title: "Order toner", day: "2026-12-12" }, { kind: "todo", title: "Past" }]);
  });
  it("sets a reminder a number of days out, and rejects a bad day", () => {
    const s = state();
    runTool(s, "set_reminder", { title: "Renew permit", on: "2026-12-04" });
    expect(s.actions).toEqual([{ kind: "remind", title: "Renew permit", days: 3 }]);
    expect(JSON.parse(runTool(s, "set_reminder", { title: "x", on: "next friday" }))).toHaveProperty("error");
    expect(s.actions).toHaveLength(1);
  });
  it("ticks off and runs reports", () => {
    const s = state();
    runTool(s, "complete_todo", { query: "call the accountant" });
    runTool(s, "run_report", { topic: "Invoices", mode: "export" });
    runTool(s, "run_report", { mode: "nonsense" });
    expect(s.actions).toEqual([{ kind: "done", query: "call the accountant" }, { kind: "report", topic: "invoices", mode: "export" }, { kind: "report", topic: "", mode: "summary" }]);
  });
  it("asks for what is missing and never stores card numbers or passwords", () => {
    const s = state();
    expect(JSON.parse(runTool(s, "add_todo", { title: "  " }))).toHaveProperty("error");
    expect(JSON.parse(runTool(s, "add_todo", { title: "pay with 4111 1111 1111 1111" }))).toHaveProperty("error");
    expect(JSON.parse(runTool(s, "set_reminder", { title: "my password is hunter2", on: "2026-12-04" }))).toHaveProperty("error");
    expect(s.actions).toEqual([]);
  });
  it("these tools are offered to the model", () => {
    const names = TOOL_DEFS.map((t) => t.name);
    for (const n of ["add_todo", "set_reminder", "complete_todo", "run_report"]) expect(names).toContain(n);
  });
});

describe("what Addy knows about AdFlo", () => {
  const guide = adfloGuide();
  it("lists every visible module with where it lives", () => {
    for (const m of ["E-Files (/app)", "Invoices (/app/invoices)", "Licenses & Renewals (/app/licenses)", "Equipment (/app/equipment)", "Contacts (/app/contacts)", "Calendar (/app/calendar)"]) expect(guide).toContain(m);
    expect(guide).not.toContain("Tidy Up Files"); // a hidden one-time tool
  });
  it("states the product boundary and that she never does email", () => {
    expect(guide).toMatch(/Administrative Operations Platform/);
    expect(guide).toMatch(/alongside accounting, payroll/);
    expect(guide).toMatch(/do not send or write email/);
  });
});
