import { brandedEmail } from "@/lib/mail/layout";

/** A new trial starts with this many example records (3 licenses and 2 vendors), which do not count as the owner's own work. */
export const EXAMPLE_RECORDS = 5;
/** A renewal this close counts as coming up. */
const SOON_DAYS = 60;

export interface TrialRecords {
  /** Name and expiry day (`YYYY-MM-DD`) of each license record. */
  licenses: { name: string; expiresOn: string }[];
  /** Records of every kind, licenses included. */
  totalRecords: number;
  documents: number;
}

export interface TrialSummary {
  tracked: number;
  documents: number;
  expired: number;
  soon: { name: string; expiresOn: string; days: number }[];
  /** True once the owner has added something beyond the example records. */
  ownWork: boolean;
}

const DAY = 86_400_000;
const dayNumber = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY;

/** What AdFlo is keeping track of for a trial, as of `today` (`YYYY-MM-DD`). Pure. */
export function summarizeTrial(r: TrialRecords, today: string): TrialSummary {
  const t = dayNumber(today);
  const dated = r.licenses.filter((l) => /^\d{4}-\d{2}-\d{2}/.test(l.expiresOn)).map((l) => ({ name: l.name, expiresOn: l.expiresOn.slice(0, 10), days: Math.round(dayNumber(l.expiresOn) - t) }));
  return {
    tracked: r.totalRecords,
    documents: r.documents,
    expired: dated.filter((l) => l.days < 0).length,
    soon: dated.filter((l) => l.days >= 0 && l.days <= SOON_DAYS).sort((a, b) => a.days - b.days),
    ownWork: r.totalRecords > EXAMPLE_RECORDS || r.documents > 0,
  };
}

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f<>]+/g, " ").replace(/\s{2,}/g, " ").trim();
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const when = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

/** The summary email, a few days in: what AdFlo is tracking for them so far, or, if they have added nothing yet, how to start. Says plainly how many days are left. */
export function trialMidwayEmail(s: TrialSummary, d: { company: string; ownerName: string; daysLeft: number; appUrl: string; continueUrl: string }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const left = `${plural(d.daysLeft, "day")} left in your free trial`;
  const fine = ["AdFlo is an Administrative Operations Platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.", "When the trial ends your records stay readable and nothing is deleted. Subscribe any time to keep working."];

  if (!s.ownWork) {
    const intro = [`Hi ${who},`, `You are a few days into your free AdFlo trial for ${company}, and your workspace still has only the example records. It takes about ten minutes to make it yours, and then AdFlo can start watching your deadlines.`];
    const steps = ["Add your licenses and insurance with their expiry dates. AdFlo sends reminders before each one runs out.", "Upload a few key documents to E-Files, such as your certificate of insurance and your contractor license.", "Add your equipment or your team so their dates are tracked too."];
    return {
      subject: `Add your first records to your AdFlo trial`,
      text: [...intro, "", ...steps.map((x, i) => `${i + 1}. ${x}`), "", `${left}.`, `Open AdFlo: ${d.appUrl}`, "", ...fine].join("\n"),
      html: brandedEmail({ preheader: `${left}. Add your licenses and insurance so AdFlo can watch the dates.`, headline: "Make your workspace yours", intro, steps, buttons: [{ label: "Add your records", url: d.appUrl }], fine }),
    };
  }

  const panel: [string, string][] = [["Records tracked", String(s.tracked)], ["Documents stored", String(s.documents)], ["Renewals in 60 days", String(s.soon.length)]];
  if (s.expired) panel.push(["Already expired", String(s.expired)]);
  const intro = [`Hi ${who},`, `Here is what AdFlo is keeping track of for ${company} so far. ${left}.`];
  const lines = s.soon.slice(0, 3).map((l) => `${oneLine(l.name)}: ${dateLabel(l.expiresOn)} (${when(l.days)})`);
  if (lines.length) intro.push(`Coming up next: ${lines.join("; ")}.`);
  else intro.push("Nothing is due in the next 60 days. AdFlo keeps watching, and will remind you before anything is.");
  if (s.expired) intro.push(`${plural(s.expired, "record")} already past ${s.expired === 1 ? "its" : "their"} expiry date. They are marked as late on your dashboard.`);
  return {
    subject: s.soon.length ? `${plural(s.soon.length, "renewal")} coming up: your AdFlo trial so far` : `Your AdFlo trial so far`,
    text: [...intro, "", ...panel.map(([k, v]) => `${k}: ${v}`), "", `Open AdFlo: ${d.appUrl}`, `Keep going after the trial: ${d.continueUrl}`, "", ...fine].join("\n"),
    html: brandedEmail({ preheader: `${left}. Here is what AdFlo is tracking for you.`, headline: "Here is what AdFlo is tracking", intro, panel, buttons: [{ label: "Open AdFlo", url: d.appUrl }, { label: "Continue with AdFlo", url: d.continueUrl }], fine }),
  };
}

/** "You haven't been back": a short, warm nudge with one real reason to return, the soonest deadline AdFlo is watching, if there is one. */
export function trialInactiveEmail(s: TrialSummary, d: { company: string; ownerName: string; daysAway: number; daysLeft: number; appUrl: string; continueUrl: string }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const next = s.soon[0];
  const intro = [`Hi ${who},`, `It has been ${plural(d.daysAway, "day")} since you last opened AdFlo, and your free trial for ${company} has ${plural(d.daysLeft, "day")} left.`];
  if (next) intro.push(`One thing AdFlo is watching for you: ${oneLine(next.name)} expires ${dateLabel(next.expiresOn)} (${when(next.days)}).`);
  else intro.push("If you add your licenses, insurance and equipment with their dates, AdFlo will watch them and remind you before anything runs out. It takes about ten minutes.");
  intro.push("If something got in the way, or you are not sure where to start, just reply to this email.");
  const fine = ["AdFlo is an Administrative Operations Platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.", "Your records stay readable when the trial ends, and nothing is deleted."];
  return {
    subject: next ? `${oneLine(next.name)} expires ${when(next.days)}: pick up where you left off` : "Pick up where you left off in AdFlo",
    text: [...intro, "", `Open AdFlo: ${d.appUrl}`, "", ...fine].join("\n"),
    html: brandedEmail({ preheader: `${plural(d.daysLeft, "day")} left in your free trial.`, headline: "Pick up where you left off", intro, buttons: [{ label: "Open AdFlo", url: d.appUrl }], fine }),
  };
}

/** The day-7 check-in: a short, plain note that asks how the trial is going and invites a reply. No summary, no button. */
export function trialCheckinEmail(d: { company: string; ownerName: string; daysLeft: number }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const intro = [
    `Hi ${who},`,
    `You are a week into your free AdFlo trial for ${company}, with ${plural(d.daysLeft, "day")} left. How is it going?`,
    "Is anything confusing, missing, or not working the way you expected? Reply to this email with a sentence or two. It comes straight to our team and we read every one.",
    "If you tell us which paperwork or deadlines take up the most of your time, we will show you how to set that up in AdFlo.",
    "The AdFlo team",
  ];
  const fine = ["Your records stay readable when the trial ends, and nothing is deleted."];
  return {
    subject: `How is AdFlo going for ${company}?`,
    text: [...intro, "", ...fine].join("\n"),
    html: brandedEmail({ preheader: "A quick question about your trial. Just reply to this email.", headline: "How is your trial going?", intro, fine }),
  };
}
