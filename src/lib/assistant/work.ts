import type { AuditEntry } from "@/lib/audit/logic";

/**
 * How much administrative work Addy took off the team in a month, counted from the Activity log: things the owner approved that she
 * prepared, tasks she created, and reminders and to-dos she set or ticked off. Proposals that were rejected or undone are not counted
 * (they are logged with other wording). Pure, and counts only what was logged, so it is a floor, not an estimate of time saved.
 */
export interface AddyWork { records: number; tasks: number; reminders: number; todos: number; total: number }

const has = (e: AuditEntry, text: string) => e.verb.toLowerCase().startsWith(text);

/** `month` is `YYYY-MM`, as an entry's ISO timestamp starts. */
export function addyWork(entries: readonly AuditEntry[], month: string): AddyWork {
  const w: AddyWork = { records: 0, tasks: 0, reminders: 0, todos: 0, total: 0 };
  for (const e of entries) {
    if (!e.at.startsWith(month)) continue;
    if (has(e, "approved addy's proposal")) w.records++;
    else if (has(e, "asked addy to create the task")) w.tasks++;
    else if (has(e, "asked addy to set a reminder")) w.reminders++;
    else if (has(e, "asked addy to add") || has(e, "asked addy to tick off")) w.todos++;
  }
  w.total = w.records + w.tasks + w.reminders + w.todos;
  return w;
}
