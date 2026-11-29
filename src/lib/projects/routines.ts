import { addDays } from "@/lib/dates";
import { GENERAL_PROJECT_ID, generalProject, isGeneral } from "./logic";
import type { Project, Task, TaskRepeat } from "./types";

/**
 * Ready-made administrative routines: a handful of repeating tasks for the chores a business has to keep doing (a monthly look at
 * its documents, a yearly check of every license, a quarterly walk-round of its equipment). Each task repeats on its own schedule, so
 * finishing one schedules the next. Added to the General tasks list, where every repeating chore already lives.
 */
export interface RoutineTask { title: string; repeat: Exclude<TaskRepeat, "none">; /** Days from today to the first due date. */ firstInDays: number }
export interface Routine { id: string; name: string; summary: string; tasks: RoutineTask[] }

export const ROUTINES: Routine[] = [
  {
    id: "monthly-documents", name: "Monthly document review", summary: "Keep your records filed and your expiry dates in view.",
    tasks: [
      { title: "File any unsorted documents", repeat: "monthly", firstInDays: 7 },
      { title: "Check documents and certificates expiring in the next 60 days", repeat: "monthly", firstInDays: 7 },
      { title: "Remove duplicate and outdated files", repeat: "monthly", firstInDays: 10 },
    ],
  },
  {
    id: "annual-licenses", name: "Annual license check", summary: "Confirm every license, permit and policy is current, with its paperwork.",
    tasks: [
      { title: "Confirm renewal dates for every license and permit", repeat: "yearly", firstInDays: 14 },
      { title: "Check required documents are on file for each license", repeat: "yearly", firstInDays: 14 },
      { title: "Review insurance coverage and update certificates", repeat: "yearly", firstInDays: 21 },
    ],
  },
  {
    id: "quarterly-equipment", name: "Quarterly equipment check", summary: "Know where your tools and vehicles are, and that each is up to date.",
    tasks: [
      { title: "Walk through tools and vehicles and note anything missing or in repair", repeat: "quarterly", firstInDays: 14 },
      { title: "Check service and inspection dates for every item", repeat: "quarterly", firstInDays: 14 },
      { title: "Update who has each item and where it is kept", repeat: "quarterly", firstInDays: 14 },
    ],
  },
  {
    id: "quarterly-vendors", name: "Quarterly vendor update", summary: "Keep subcontractor and supplier paperwork current.",
    tasks: [
      { title: "Collect updated certificates of insurance from subcontractors", repeat: "quarterly", firstInDays: 14 },
      { title: "Check each vendor has a current W-9 on file", repeat: "quarterly", firstInDays: 14 },
      { title: "Review vendor contracts ending in the next 90 days", repeat: "quarterly", firstInDays: 21 },
    ],
  },
  {
    id: "quarterly-access", name: "Team access review", summary: "Make sure only the right people can get into your records.",
    tasks: [
      { title: "Review who has access and remove anyone who has left", repeat: "quarterly", firstInDays: 14 },
      { title: "Check each person has the right level of access", repeat: "quarterly", firstInDays: 14 },
    ],
  },
];

export const routineById = (id: string) => ROUTINES.find((r) => r.id === id);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The routine's tasks already on the list, matched by title, so adding a routine twice never doubles it. */
export function routineProgress(routine: Routine, projects: Project[]): { added: number; total: number } {
  const have = projects.flatMap((p) => p.tasks).filter((t) => t.repeat !== "none");
  return { added: routine.tasks.filter((rt) => have.some((t) => same(t.title, rt.title))).length, total: routine.tasks.length };
}

/**
 * Adds a routine's repeating tasks to the General tasks list (made if it is not there yet), skipping any the person already has.
 * Returns the new list and how many tasks were added.
 */
export function addRoutine(projects: Project[], routine: Routine, today: string, newId: () => string): { projects: Project[]; added: number } {
  const have = projects.flatMap((p) => p.tasks);
  const fresh: Task[] = routine.tasks
    .filter((rt) => !have.some((t) => t.repeat !== "none" && same(t.title, rt.title)))
    .map((rt) => ({ id: newId(), title: rt.title, assignee: "", dueOn: addDays(today, rt.firstInDays), repeat: rt.repeat, done: false, doneOn: null, followUpId: null }));
  if (fresh.length === 0) return { projects, added: 0 };
  const base = projects.some(isGeneral) ? projects : [...projects, generalProject(today)];
  return { projects: base.map((p) => (p.id === GENERAL_PROJECT_ID ? { ...p, tasks: [...p.tasks, ...fresh] } : p)), added: fresh.length };
}
