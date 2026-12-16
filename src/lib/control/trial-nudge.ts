import { brandedEmail } from "@/lib/mail/layout";

export type TrialNudge = "checkin" | "inactive" | "midway" | "ending" | "ended";

/** The "trial ends soon" email goes out once the trial has this many hours or fewer left (a daily job always lands in the window once). */
export const ENDING_WITHIN_HOURS = 30;
/** The "trial ended" email goes out for a trial that ended up to this many days ago, then never. */
export const ENDED_WITHIN_DAYS = 4;
/** The summary email ("what AdFlo is tracking for you") goes out once a trial has this many hours or fewer left (a 14-day trial: day 5), but not within the last two days, where the ending email takes over. */
export const MIDWAY_WITHIN_HOURS = 9 * 24;
/** The check-in note ("how is it going? just reply") goes out at day 7 of a 14-day trial, on the same rule. */
export const CHECKIN_WITHIN_HOURS = 7 * 24;
/** Two of the in-trial emails (summary, check-in, "you haven't been back") are never sent closer together than this. A little under two days, so a daily job lands on the second day. */
const MIN_GAP_MS = 47 * 3_600_000;
const MIDWAY_NOT_AFTER_HOURS = 48;
/** "You haven't been back": an owner not seen for this many days, once, while the trial still has more than the last three days left. */
export const INACTIVE_AFTER_DAYS = 4;
const INACTIVE_NOT_AFTER_HOURS = 72;
/** A trial this old has run at least INACTIVE_AFTER_DAYS (14-day trial). */
const INACTIVE_MAX_HOURS_LEFT = 14 * 24 - INACTIVE_AFTER_DAYS * 24;

export interface TrialClient {
  selfServe: boolean;
  status: string;
  workspaceId: string | null;
  hasSubscription: boolean;
  endsAt: string | null;
  endingSentAt: string | null;
  endedSentAt: string | null;
  midwaySentAt?: string | null;
  inactiveSentAt?: string | null;
  checkinSentAt?: string | null;
}

/** True when one of the in-trial emails went out too recently for another to follow. */
function recentlyEmailed(c: TrialClient, now: Date): boolean {
  return [c.midwaySentAt, c.checkinSentAt, c.inactiveSentAt].some((t) => { const ms = t ? Date.parse(t) : NaN; return !Number.isNaN(ms) && now.getTime() - ms < MIN_GAP_MS; });
}

/**
 * Which email, if any, a self-serve trial is due today: a nudge before it ends and one after it has. Only an unpaid trial (its
 * workspace or not), and each email only once. Pure.
 */
export function dueNudge(c: TrialClient, now: Date = new Date()): TrialNudge | null {
  if (!c.selfServe || c.status !== "trial" || c.hasSubscription || !c.endsAt) return null;
  const ends = Date.parse(c.endsAt);
  if (Number.isNaN(ends)) return null;
  const hoursLeft = (ends - now.getTime()) / 3_600_000;
  if (hoursLeft > 0) {
    if (hoursLeft <= ENDING_WITHIN_HOURS) return !c.endingSentAt ? "ending" : null;
    if (hoursLeft <= MIDWAY_NOT_AFTER_HOURS || recentlyEmailed(c, now)) return null;
    if (hoursLeft <= MIDWAY_WITHIN_HOURS && !c.midwaySentAt) return "midway";
    if (hoursLeft <= CHECKIN_WITHIN_HOURS && !c.checkinSentAt) return "checkin";
    return null;
  }
  return -hoursLeft <= ENDED_WITHIN_DAYS * 24 && !c.endedSentAt ? "ended" : null;
}

/**
 * Could this trial be due the "you haven't been back" email once we know when its owner was last seen? A cheap check on the
 * dates alone, so the job only looks anyone up when it has to. Never when another email is due, and not within two days of another in-trial email. Pure.
 */
export function inactiveCandidate(c: TrialClient, now: Date = new Date()): boolean {
  if (!c.selfServe || c.status !== "trial" || c.hasSubscription || !c.endsAt || c.inactiveSentAt) return false;
  const ends = Date.parse(c.endsAt);
  if (Number.isNaN(ends)) return false;
  const hoursLeft = (ends - now.getTime()) / 3_600_000;
  if (hoursLeft <= INACTIVE_NOT_AFTER_HOURS || hoursLeft > INACTIVE_MAX_HOURS_LEFT) return false;
  return !recentlyEmailed(c, now);
}

/** Whole days since `lastSeen`; null when it is unknown (then nobody is emailed, since we cannot tell they were away). */
export function daysAway(lastSeen: string | null | undefined, now: Date = new Date()): number | null {
  const t = lastSeen ? Date.parse(lastSeen) : NaN;
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f<>]+/g, " ").replace(/\s{2,}/g, " ").trim();

/** The email itself. It says plainly what happens to the account and links to the page where they continue. */
export function trialNudgeEmail(kind: "ending" | "ended", d: { company: string; ownerName: string; continueUrl: string }): { subject: string; text: string; html: string } {
  const who = oneLine(d.ownerName).split(" ")[0] || "there";
  const company = oneLine(d.company) || "your company";
  const ending = kind === "ending";
  const subject = ending ? `Your AdFlo trial ends soon` : `Your AdFlo trial has ended`;
  const intro = ending
    ? [`Hi ${who},`, `Your free AdFlo trial for ${company} ends soon. When it does, the account is paused until you subscribe.`, "Subscribe now and AdFlo sets up your real workspace straight away, ready for your own records."]
    : [`Hi ${who},`, `Your free AdFlo trial for ${company} has ended, so the account is paused.`, "When you subscribe, AdFlo sets up your real workspace straight away. Questions first? Just reply to this email."];
  const fine = "AdFlo is an Administrative Operations Platform for contractors and property managers: records, paperwork, compliance deadlines and equipment in one place, alongside your accounting and payroll software.";
  return {
    subject,
    text: [...intro, "", `Continue with AdFlo: ${d.continueUrl}`, "", fine].join("\n"),
    html: brandedEmail({ preheader: intro[1], headline: ending ? "Your trial ends soon" : "Your trial has ended", intro: intro.slice(0), buttons: [{ label: "Continue with AdFlo", url: d.continueUrl }], fine: [fine] }),
  };
}
