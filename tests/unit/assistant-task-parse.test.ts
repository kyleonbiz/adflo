import { describe, expect, it } from "vitest";
import { MAX_REMIND_DAYS, parseDirect, runDirect } from "@/lib/assistant/direct";
import { fixMonthTypos } from "@/lib/assistant/invoice-parse";
import { parseTaskRequest } from "@/lib/assistant/task-parse";
import type { Todo } from "@/lib/todos/logic";

const today = "2026-06-15"; // a Monday
const parse = (s: string) => parseTaskRequest(s, today);

describe("reminders", () => {
  it("reads a day written after the reminder, in any of the usual ways", () => {
    expect(parse("Remind me to renew the permit on Friday")).toEqual({ kind: "remind", title: "renew the permit", days: 4 });
    expect(parse("remind me to file the report by Dec 15")).toEqual({ kind: "remind", title: "file the report", days: 183 });
    expect(parse("remind me to call the bank in 2 weeks")).toEqual({ kind: "remind", title: "call the bank", days: 14 });
    expect(parse("remind me to order toner next Friday")).toEqual({ kind: "remind", title: "order toner", days: 11 });
    expect(parse("remind me about the audit tomorrow")).toEqual({ kind: "remind", title: "the audit", days: 1 });
    expect(parse("remind me to renew the license on 2026-07-01")).toEqual({ kind: "remind", title: "renew the license", days: 16 });
    expect(parse("remind me to renew in 3 months")).toEqual({ kind: "remind", title: "renew", days: 92 });
  });

  it("reads a day written before the reminder", () => {
    expect(parse("remind me on Friday to renew the permit")).toEqual({ kind: "remind", title: "renew the permit", days: 4 });
    expect(parse("Remind me tomorrow to call Acme")).toEqual({ kind: "remind", title: "call Acme", days: 1 });
    expect(parse("remind me in 3 days about the inspection")).toEqual({ kind: "remind", title: "the inspection", days: 3 });
  });

  it("reads the other ways of asking", () => {
    expect(parse("set a reminder to renew the permit on Friday")).toEqual({ kind: "remind", title: "renew the permit", days: 4 });
    expect(parse("set a reminder for Dec 15: file the report")).toEqual({ kind: "remind", title: "file the report", days: 183 });
    expect(parse("Reminder: pay the insurance next week")).toEqual({ kind: "remind", title: "pay the insurance", days: 7 });
    expect(parse("don't let me forget to order toner tomorrow")).toEqual({ kind: "remind", title: "order toner", days: 1 });
    expect(parse("hey Addy, could you please remind me to renew the permit on Friday")).toEqual({ kind: "remind", title: "renew the permit", days: 4 });
  });

  it("uses tomorrow when no day is given, as before", () => {
    expect(parse("Remind me to renew the permit")).toEqual({ kind: "remind", title: "renew the permit", days: 1 });
  });

  it("does not take a name or a number for a day", () => {
    expect(parse("remind me to call May")).toEqual({ kind: "remind", title: "call May", days: 1 });
    expect(parse("remind me to pay invoice 12")).toEqual({ kind: "remind", title: "pay invoice 12", days: 1 });
  });
});

describe("to-dos", () => {
  it("keeps the plain requests exactly as they were", () => {
    expect(parse("Add call the accountant to my to-do list")).toEqual({ kind: "todo", title: "call the accountant" });
    expect(parse("please add \"Send the W-9\" to today's list.")).toEqual({ kind: "todo", title: "Send the W-9" });
    expect(parse("add a task: renew the food permit")).toEqual({ kind: "todo", title: "renew the food permit" });
  });

  it("plans it for a later day when one is given", () => {
    expect(parse("add call the accountant to my to-do list for Friday")).toEqual({ kind: "todo", title: "call the accountant", day: "2026-06-19" });
    expect(parse("add order toner tomorrow to my to-do list")).toEqual({ kind: "todo", title: "order toner", day: "2026-06-16" });
    expect(parse("add a to-do: send the W-9 next week")).toEqual({ kind: "todo", title: "send the W-9", day: "2026-06-22" });
    expect(parse("to-do: call the bank on Friday")).toEqual({ kind: "todo", title: "call the bank", day: "2026-06-19" });
    expect(parse("new task - review the bid by Dec 15")).toEqual({ kind: "todo", title: "review the bid", day: "2026-12-15" });
  });

  it("treats today as today, with no extra day", () => {
    expect(parse("add call Bob today to my to-do list")).toEqual({ kind: "todo", title: "call Bob" });
  });
});

describe("ticking off", () => {
  it("reads the ways people say it", () => {
    expect(parse("mark call the accountant as done")).toEqual({ kind: "done", query: "call the accountant" });
    expect(parse("tick off call the accountant")).toEqual({ kind: "done", query: "call the accountant" });
    expect(parse("cross off the toner order")).toEqual({ kind: "done", query: "toner order" });
    expect(parse("done with the W-9")).toEqual({ kind: "done", query: "W-9" });
  });
});

describe("stepping aside", () => {
  it("leaves questions, other requests and half-sentences alone", () => {
    for (const s of [
      "", "remind me", "remind me to", "remind me tomorrow", "set a reminder", "what are my reminders?", "can I add a to-do?", "how do I set a reminder",
      "add Jane Roe to my contacts", "add a contact", "new invoice", "mark the invoice paid", "finish setting up my account", "show my to-do list",
      "add this to the list and also email Bob about the invoice", "add call Bob to my to-do list because he asked",
    ]) expect(parseDirect(s, today), s).toBeNull();
  });
});

describe("running them", () => {
  const ctx = (over = {}) => ({ todos: [] as Todo[], reminders: [], today, newId: () => "id1", ...over });

  it("plans a to-do for the day asked, once", () => {
    const action = parse("add call the accountant to my to-do list for Friday")!;
    const r = runDirect(action, ctx());
    expect(r.todos![0]).toMatchObject({ title: "call the accountant", day: "2026-06-19", done: false });
    expect(r.text).toMatch(/Jun 19, 2026/);
    expect(r.undo).toEqual({ todos: [] });
    expect(runDirect(action, ctx({ todos: r.todos! })).todos).toBeUndefined(); // the same one is not added twice
  });

  it("sets a reminder for the day asked", () => {
    const r = runDirect(parse("remind me to renew the permit on Friday")!, ctx());
    expect(r.reminders![0]).toMatchObject({ text: "renew the permit", on: "2026-06-19" });
  });

  it("says so when the day is too far away, and sets nothing", () => {
    const r = runDirect(parse("remind me to file the report on Dec 15")!, ctx());
    expect(r.reminders).toBeUndefined();
    expect(r.text).toContain(`${MAX_REMIND_DAYS} days ahead`);
    expect(r.text).toContain("183 days away");
  });
});

describe("\"add X as a task\" and misspelled months", () => {
  const today = "2026-12-01";
  it('reads: Add "Call Chris" as a task on December 12th', () => {
    expect(parseTaskRequest('Add "Call Chris" as a task on December 12th', today)).toEqual({ kind: "todo", title: "Call Chris", day: "2026-12-12" });
  });
  it("still reads it with the month misspelled, as in the real request", () => {
    expect(parseTaskRequest('Add "Call Chris" as a task on decemeber 12th', today)).toEqual({ kind: "todo", title: "Call Chris", day: "2026-12-12" });
    expect(parseTaskRequest("add order toner as a to-do on 15 febuary", today)).toMatchObject({ kind: "todo", title: "order toner", day: "2027-02-15" });
  });
  it("takes it for today with no day, and steps aside when more than a day follows", () => {
    expect(parseTaskRequest("add call the bank as a task", today)).toEqual({ kind: "todo", title: "call the bank" });
    expect(parseTaskRequest("add call the bank as a task and tell everyone why it matters", today)).toBeNull();
  });
  it("leaves ordinary words in a title alone", () => {
    expect(parseTaskRequest("add marching band forms to my to-do list", today)).toMatchObject({ kind: "todo", title: "marching band forms" });
    expect(fixMonthTypos("remind me to buy a decimal 12 pack")).toBe("remind me to buy a decimal 12 pack");
    expect(fixMonthTypos("due septmber 3rd")).toBe("due september 3rd");
  });
});
