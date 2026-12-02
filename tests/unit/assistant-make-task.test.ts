import { describe, expect, it } from "vitest";
import { createTask } from "@/lib/assistant/make-task";
import { runTool, type ToolState } from "@/lib/assistant/tools";
import { emptyConfig } from "@/lib/setup/types";
import { GENERAL_PROJECT_ID } from "@/lib/projects/logic";
import type { Project } from "@/lib/projects/types";

const today = "2026-12-01";
let n = 0;
const id = () => `t-${++n}`;
const project = (o: Partial<Project> = {}): Project => ({ id: "p1", name: "Smith Kitchen Remodel", client: "Smith", description: "", status: "active", startOn: "2026-11-01", dueOn: "2027-02-01", tasks: [], ...o });

describe("createTask", () => {
  it("puts a task with no project into General tasks, creating that project the first time", () => {
    const r = createTask([], { title: "Call Chris", due: "2026-12-12" }, today, id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.projects).toHaveLength(1);
    expect(r.projects[0]).toMatchObject({ id: GENERAL_PROJECT_ID, tasks: [{ title: "Call Chris", dueOn: "2026-12-12", done: false, repeat: "none", assignee: "" }] });
    expect(r.text).toBe('Task "Call Chris" added to your task list, due Dec 12.');
  });
  it("adds to a named project, found by name, with an assignee and a repeat", () => {
    const r = createTask([project()], { title: "Order cabinets", due: "2026-12-05", assignee: "Sam", repeat: "weekly", project: "smith kitchen" }, today, id);
    expect(r.ok && r.projects[0].tasks[0]).toMatchObject({ title: "Order cabinets", assignee: "Sam", repeat: "weekly", dueOn: "2026-12-05" });
    expect(r.ok && r.text).toMatch(/Smith Kitchen Remodel.*Sam/);
  });
  it("creates nothing when the project is not found, is ambiguous, or is finished", () => {
    expect(createTask([project()], { title: "x task", project: "Boat" }, today, id)).toMatchObject({ ok: false, error: expect.stringMatching(/could not find/) });
    expect(createTask([project(), project({ id: "p2", name: "Smith Bathroom" })], { title: "x task", project: "Smith" }, today, id)).toMatchObject({ ok: false, error: expect.stringMatching(/More than one/) });
    expect(createTask([project({ status: "completed" })], { title: "x task", project: "Smith" }, today, id)).toMatchObject({ ok: false });
  });
  it("checks it like the Tasks form does", () => {
    expect(createTask([], { title: "  " }, today, id)).toMatchObject({ ok: false });
    expect(createTask([], { title: "Call", due: "soon" }, today, id)).toMatchObject({ ok: false });
    expect(createTask([], { title: "Call", repeat: "weekly" }, today, id)).toMatchObject({ ok: false, error: expect.stringMatching(/due date/) });
    expect(createTask([], { title: "Call", repeat: "hourly" }, today, id)).toMatchObject({ ok: false });
  });
  it("will not store card numbers, and will not add the same open task twice", () => {
    expect(createTask([], { title: "pay 4111 1111 1111 1111" }, today, id)).toMatchObject({ ok: false });
    const first = createTask([], { title: "Call Chris", due: "2026-12-12" }, today, id);
    if (!first.ok) throw new Error("setup");
    expect(createTask(first.projects, { title: "call chris", due: "2026-12-12" }, today, id)).toMatchObject({ ok: false, error: expect.stringMatching(/already on/) });
    expect(createTask(first.projects, { title: "Call Chris", due: "2026-12-13" }, today, id).ok).toBe(true);
  });
  it("does not change the list it was given", () => {
    const before = [project()];
    createTask(before, { title: "Order cabinets", project: "Smith" }, today, id);
    expect(before[0].tasks).toHaveLength(0);
  });
});

describe("create_task tool", () => {
  const state = (): ToolState => ({ config: emptyConfig(), snapshot: null, today, links: [], proposals: [], actions: [], tasks: [], now: 0 });
  it("queues a task and does not touch the personal to-do list", () => {
    const s = state();
    expect(JSON.parse(runTool(s, "create_task", { title: "Call Chris", due: "2026-12-12", assignee: "Sam" }))).toHaveProperty("queued", "task");
    expect(s.tasks).toEqual([{ title: "Call Chris", due: "2026-12-12", assignee: "Sam", repeat: undefined, project: undefined }]);
    expect(s.actions).toEqual([]);
  });
  it("asks for what is missing", () => {
    const s = state();
    expect(JSON.parse(runTool(s, "create_task", { title: " " }))).toHaveProperty("error");
    expect(JSON.parse(runTool(s, "create_task", { title: "x", due: "friday" }))).toHaveProperty("error");
    expect(JSON.parse(runTool(s, "create_task", { title: "x", repeat: "weekly" }))).toHaveProperty("error");
    expect(s.tasks).toEqual([]);
  });
});
