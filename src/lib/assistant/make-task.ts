import { formatDayShort } from "@/lib/dates";
import { GENERAL_PROJECT_ID, generalProject, isGeneral } from "@/lib/projects/logic";
import type { Project, Task } from "@/lib/projects/types";
import { taskFormSchema } from "@/lib/projects/validation";
import { findOne } from "./change";
import { looksSensitive } from "./guardrails";

/** A task Addy was asked to create in the Tasks module. These are real tasks (with a due date, an assignee, a repeat), not the Dashboard's personal to-do list. */
export interface TaskInput { title: string; due?: string; assignee?: string; repeat?: string; project?: string }

export type MadeTask =
  | { ok: true; projects: Project[]; text: string; title: string }
  | { ok: false; error: string };

/**
 * Creates the task straight away, the way the Tasks page's own form would: same checks, with no project named it goes in the built-in
 * "General tasks", and a named project is found by name (none or two matches creates nothing). The caller saves `projects` and keeps the
 * old list for Undo. Pure.
 */
export function createTask(projects: Project[], input: TaskInput, today: string, newId: () => string): MadeTask {
  if (looksSensitive(input.title) || looksSensitive(input.assignee ?? "")) return { ok: false, error: "That looks like a card number, Social Security number or password, so I will not write it down." };
  const parsed = taskFormSchema.safeParse({ title: input.title ?? "", assignee: input.assignee ?? "", dueOn: input.due ?? "", repeat: input.repeat || "none" });
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  const v = parsed.data;

  let target: Project;
  let base = projects;
  if (input.project?.trim()) {
    const open = projects.filter((p) => !isGeneral(p) && p.status !== "completed");
    const r = findOne(open, (p) => p.name, input.project.trim());
    if (!r.ok) return { ok: false, error: r.error.replace("record", "project") };
    target = r.record;
  } else {
    if (!projects.some(isGeneral)) base = [...projects, generalProject(today)];
    target = base.find(isGeneral)!;
  }
  const dup = target.tasks.find((t) => !t.done && t.title.trim().toLowerCase() === v.title.toLowerCase() && (t.dueOn ?? "") === v.dueOn);
  if (dup) return { ok: false, error: `"${dup.title}" is already on ${isGeneral(target) ? "your task list" : target.name}${v.dueOn ? ` for ${formatDayShort(v.dueOn)}` : ""}.` };

  const task: Task = { id: newId(), title: v.title, assignee: v.assignee, dueOn: v.dueOn || null, repeat: v.repeat as Task["repeat"], done: false, doneOn: null, followUpId: null };
  const where = isGeneral(target) ? "your task list" : target.name;
  return {
    ok: true,
    title: v.title,
    projects: base.map((p) => (p.id === target.id ? { ...p, tasks: [...p.tasks, task] } : p)),
    text: `Task "${v.title}" added to ${where}${v.dueOn ? `, due ${formatDayShort(v.dueOn)}` : ""}${v.assignee ? `, assigned to ${v.assignee}` : ""}.`,
  };
}

export { GENERAL_PROJECT_ID };
