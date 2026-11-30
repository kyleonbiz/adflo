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
  const fine = "AdFlo is an administrative management platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.";
  return {
    subject,
    text: [...intro, "", `Manage billing: ${d.billingUrl}`, "", fine].join("\n"),
    html: brandedEmail({ preheader: intro[1], headline: warning ? "Your payment is overdue" : "Your account is paused", intro, buttons: [{ label: "Manage billing", url: d.billingUrl }], fine: [fine] }),
  };
}
