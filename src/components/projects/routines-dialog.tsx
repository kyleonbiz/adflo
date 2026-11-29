"use client";

import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ROUTINES, routineProgress, type Routine } from "@/lib/projects/routines";
import type { Project } from "@/lib/projects/types";

const EVERY = { daily: "every day", weekly: "every week", monthly: "every month", quarterly: "every quarter", yearly: "every year" } as const;

/** Ready-made administrative routines: pick one and its repeating tasks are added to your task list. */
export function RoutinesDialog({ open, projects, onClose, onAdd }: { open: boolean; projects: Project[]; onClose: () => void; onAdd: (routine: Routine) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto p-6">
        <DialogTitle>Recurring routines</DialogTitle>
        <DialogDescription className="mt-1">The administrative chores a business has to keep doing. Adding a routine puts its tasks on your list, each repeating on its own schedule: finish one and the next is set.</DialogDescription>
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
