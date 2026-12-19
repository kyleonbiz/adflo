import { brandedEmail } from "@/lib/mail/layout";
import { CUTOFF_HOURS } from "./sync";

export type CutoffEmailKind = "warning" | "paused";

/** The warning goes out once a client has been overdue this many hours (a daily job always lands in the window once). */
export const WARN_AFTER_HOURS = 24;

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f<>]+/g, " ").replace(/\s{2,}/g, " ").trim();

/** The two payment emails, in the same layout as the other AdFlo emails: a warning while there is still time, and a notice once service is paused. */
export function cutoffEmail(kind: CutoffEmailKind, d: { company: string; ownerName: string; billingUrl: string }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const warning = kind === "warning";
  const subject = warning ? "Your AdFlo payment is overdue" : "Your AdFlo account is paused";
  const intro = warning
    ? [`Hi ${who},`, `We could not collect your latest AdFlo payment for ${company}. Service is switched off automatically after ${CUTOFF_HOURS} hours without payment.`, "Update your card or pay the open invoice from Manage billing to keep everything on. Nothing is deleted either way."]
    : [`Hi ${who},`, `Your AdFlo account for ${company} has been paused because payment was not received within ${CUTOFF_HOURS} hours.`, "Pay the open invoice from Manage billing and your workspace comes back on automatically. Nothing has been deleted. Questions first? Just reply to this email."];
  const fine = "AdFlo is an Administrative Operations Platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.";
  return {
    subject,
    text: [...intro, "", `Manage billing: ${d.billingUrl}`, "", fine].join("\n"),
    html: brandedEmail({ preheader: intro[1], headline: warning ? "Your payment is overdue" : "Your account is paused", intro, buttons: [{ label: "Manage billing", url: d.billingUrl }], fine: [fine] }),
  };
}

/** How many days ahead of a renewal the reminder goes out: a week for a yearly plan, three days for a monthly one. */
export const RENEWAL_NOTICE_DAYS = { year: 7, month: 3 } as const;

/** Whether a renewal reminder is due: an active, renewing subscription whose period ends inside the notice window, not yet announced for this period. */
export function renewalNoticeDue(
  c: { status: string; billing_status: string | null; billing_interval: string | null; current_period_end: string | null; cancel_at_period_end: boolean; renewal_notice_for: string | null },
  now: Date = new Date(),
): boolean {
  if (c.status !== "active" || c.billing_status !== "active" || c.cancel_at_period_end || !c.current_period_end) return false;
  const end = new Date(c.current_period_end).getTime();
  if (Number.isNaN(end) || end <= now.getTime()) return false;
  if (c.renewal_notice_for && new Date(c.renewal_notice_for).getTime() === end) return false;
  const days = c.billing_interval === "year" ? RENEWAL_NOTICE_DAYS.year : RENEWAL_NOTICE_DAYS.month;
  return end - now.getTime() <= days * 86_400_000;
}

/** The heads-up before a renewal: when the card on file will be charged, and where to change the card or cancel first. */
export function renewalEmail(d: { company: string; ownerName: string; renewsOn: string; billingUrl: string }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const intro = [`Hi ${who},`, `Your AdFlo subscription for ${company} renews on ${oneLine(d.renewsOn)}. The card on file will be charged then.`, "To change your card, switch plan or cancel before that, open Billing. Nothing else is needed if you are staying."];
  const fine = "AdFlo is an Administrative Operations Platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.";
  return {
    subject: `Your AdFlo subscription renews on ${oneLine(d.renewsOn)}`,
    text: [...intro, "", `Billing: ${d.billingUrl}`, "", fine].join("\n"),
    html: brandedEmail({ preheader: intro[1], headline: "Your subscription renews soon", intro, buttons: [{ label: "Open billing", url: d.billingUrl }], fine: [fine] }),
  };
}
