import { describe, expect, it } from "vitest";
import { ROUTINES, addRoutine, routineById, routineProgress } from "@/lib/projects/routines";
import type { Project } from "@/lib/projects/types";

const T = "2026-11-30";
let n = 0;
const id = () => `t${++n}`;
const mine = (): Project => ({ id: "p1", name: "Office move", client: "", description: "", status: "active", startOn: T, dueOn: "2027-01-01", tasks: [{ id: "x", title: "Book movers", assignee: "", dueOn: T, repeat: "none", done: false, doneOn: null, followUpId: null }] });

describe("routines", () => {
  it("are a handful of administrative chores, each repeating on a real schedule, with no bookkeeping in them", () => {
    expect(ROUTINES.map((r) => r.id)).toEqual(["monthly-documents", "annual-licenses", "quarterly-equipment", "quarterly-vendors", "quarterly-access"]);
    for (const r of ROUTINES) {
      expect(r.tasks.length).toBeGreaterThan(0);
      for (const t of r.tasks) { expect(["monthly", "quarterly", "yearly"]).toContain(t.repeat); expect(t.firstInDays).toBeGreaterThan(0); }
    }
    expect(JSON.stringify(ROUTINES)).not.toMatch(/bookkeep|reconcil|payroll/i);
  });

  it("adds the tasks to the General tasks list (made if needed), due on their first dates", () => {
    const r = addRoutine([mine()], routineById("annual-licenses")!, T, id);
    expect(r.added).toBe(3);
    const general = r.projects.find((p) => p.id === "general")!;
    expect(general.name).toBe("General tasks");
    expect(general.tasks.map((t) => [t.title, t.repeat, t.dueOn])).toEqual([
      ["Confirm renewal dates for every license and permit", "yearly", "2026-12-14"],
      ["Check required documents are on file for each license", "yearly", "2026-12-14"],
      ["Review insurance coverage and update certificates", "yearly", "2026-12-21"],
    ]);
    expect(r.projects.find((p) => p.id === "p1")!.tasks).toHaveLength(1); // other projects are untouched
  });

  it("never doubles a routine, and adds only what is missing", () => {
    const routine = routineById("quarterly-access")!;
    const first = addRoutine([], routine, T, id);
    expect(addRoutine(first.projects, routine, T, id)).toMatchObject({ added: 0, projects: first.projects });
    const partial = first.projects.map((p) => ({ ...p, tasks: p.tasks.slice(0, 1) }));
    expect(routineProgress(routine, partial)).toEqual({ added: 1, total: 2 });
    expect(addRoutine(partial, routine, T, id).added).toBe(1);
    expect(routineProgress(routine, first.projects)).toEqual({ added: 2, total: 2 });
  });

  it("matches a task you already have by title, ignoring case, but only a repeating one", () => {
    const routine = routineById("monthly-documents")!;
    const own = mine();
    own.tasks.push({ id: "y", title: "FILE ANY UNSORTED DOCUMENTS", assignee: "", dueOn: T, repeat: "monthly", done: false, doneOn: null, followUpId: null });
    own.tasks.push({ id: "z", title: "Remove duplicate and outdated files", assignee: "", dueOn: T, repeat: "none", done: false, doneOn: null, followUpId: null });
    expect(routineProgress(routine, [own])).toEqual({ added: 1, total: 3 });
    expect(addRoutine([own], routine, T, id).added).toBe(2);
  });
});
