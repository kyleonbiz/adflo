"use client";

import { useState } from "react";
import { Plus, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROUTINES, routineProgress, type Routine } from "@/lib/projects/routines";
import { TASK_REPEATS, type Project, type TaskRepeat } from "@/lib/projects/types";

const EVERY = { daily: "every day", weekly: "every week", monthly: "every month", quarterly: "every quarter", yearly: "every year" } as const;

/** Ready-made administrative routines: pick one and its repeating tasks are added to your task list. */
export function RoutinesDialog({ open, projects, onClose, onAdd }: { open: boolean; projects: Project[]; onClose: () => void; onAdd: (routine: Routine) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [task, setTask] = useState("");
  const [repeat, setRepeat] = useState<Exclude<TaskRepeat, "none">>("monthly");
  const reset = () => { setAdding(false); setName(""); setTask(""); setRepeat("monthly"); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !task.trim()) return;
    onAdd({ id: `custom-${Date.now()}`, name: name.trim(), summary: "Your own routine", tasks: [{ title: task.trim(), repeat, firstInDays: 7 }] });
    reset();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle>Recurring Routines</DialogTitle>
            <DialogDescription className="mt-1">The administrative chores a business has to keep doing. Adding a routine puts its tasks on your list, each repeating on its own schedule: finish one and the next is set.</DialogDescription>
          </div>
          {!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> Add Routine</Button>}
        </div>
        {adding && (
          <form onSubmit={submit} aria-label="New routine" className="mt-4 space-y-3 rounded-xl border bg-card p-4">
            <div className="space-y-1.5">
              <Label htmlFor="routine-name">Routine name</Label>
              <Input id="routine-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example, Vehicle checks" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="routine-task">Task to repeat</Label>
              <Input id="routine-task" value={task} onChange={(e) => setTask(e.target.value)} placeholder="For example, Check tyres and lights" required />
            </div>
            <div className="space-y-1.5">
              <Label>Repeats</Label>
              <Select value={repeat} onValueChange={(v) => setRepeat(v as Exclude<TaskRepeat, "none">)}>
                <SelectTrigger className="h-9 rounded-lg text-sm" aria-label="Repeats"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TASK_REPEATS.filter((r) => r.value !== "none").map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={reset}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!name.trim() || !task.trim()}>Add to my tasks</Button>
            </div>
          </form>
        )}
        <ul className="mt-4 space-y-3" aria-label="Routines">
          {ROUTINES.map((r) => {
            const { added, total } = routineProgress(r, projects);
            return (
              <li key={r.id} data-testid="routine" className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold">{r.name}</h3>
                    <p className="text-sm text-muted-foreground">{r.summary}</p>
                  </div>
                  <Button size="sm" disabled={added === total} onClick={() => onAdd(r)} aria-label={added === total ? `${r.name} is already on your list` : `Add ${r.name}`}>
                    {added === total ? "On your list" : added > 0 ? `Add the other ${total - added}` : "Add to my tasks"}
                  </Button>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {r.tasks.map((t) => (
                    <li key={t.title} className="flex items-start gap-2 text-muted-foreground"><Repeat className="mt-0.5 size-3.5 shrink-0" aria-hidden /> <span>{t.title} <span className="text-xs">({EVERY[t.repeat]})</span></span></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
