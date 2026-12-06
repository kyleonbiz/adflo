import { canChase } from "./chase";
import type { Invoice } from "./types";

/** One request sends at most this many reminders, so a long selection cannot become a flood of email. */
export const MAX_BULK_REMINDERS = 50;

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;

export type SkipReason = "still a draft" | "already paid or void" | "not due yet" | "no client email";
export interface ReminderSkip { id: string; number: string; reason: SkipReason }
export interface ReminderPlan { send: Invoice[]; skipped: ReminderSkip[] }

/**
 * Which of the selected invoices get a payment reminder today, and why the rest do not. The same rule as the single "Send reminder"
 * action: only sent invoices that are due today or overdue, with a client email address.
 */
export function planBulkReminders(invoices: Invoice[], today: string): ReminderPlan {
  const send: Invoice[] = [];
  const skipped: ReminderSkip[] = [];
  for (const inv of invoices) {
    const skip = (reason: SkipReason) => skipped.push({ id: inv.id, number: inv.number, reason });
    if (inv.status === "draft") { skip("still a draft"); continue; }
    if (inv.status === "paid" || inv.status === "void") { skip("already paid or void"); continue; }
    if (!canChase(inv, today)) { skip("not due yet"); continue; }
    if (!EMAIL.test((inv.clientEmail ?? "").trim())) { skip("no client email"); continue; }
    send.push(inv);
  }
  return { send, skipped };
}

/** The words the page shows for each reason, in the order the reasons are counted. */
export const SKIP_LABEL: Record<SkipReason, string> = {
  "still a draft": "drafts",
  "already paid or void": "paid or void",
  "not due yet": "not due yet",
  "no client email": "no client email",
};

/** A short line such as "2 not due yet, 1 no client email", or "" when nothing was skipped. */
export function skipSummary(skipped: { reason: SkipReason }[]): string {
  const counts = new Map<SkipReason, number>();
  for (const s of skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  return [...counts].map(([reason, n]) => `${n} ${SKIP_LABEL[reason]}`).join(", ");
}
