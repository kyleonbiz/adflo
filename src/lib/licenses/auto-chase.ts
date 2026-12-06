import { daysBetween, formatDayLong } from "@/lib/dates";
import { brandedEmail } from "@/lib/mail/layout";
import { daysLeft, expiryText, licenseStatus, missingDocuments, plural } from "./logic";
import type { License } from "./types";

/**
 * The automatic license chase: when a workspace has switched it on, the owners and admins are emailed about each license whose
 * renewal has not been started (or is in progress) while it is inside its renewal window or already expired. It is the internal
 * nudge: nobody outside the business is emailed. Once a week per license, at most MAX_NUDGES times, then it is left to the team.
 */
/** A license that is still not submitted is nudged again after this many days. */
export const NUDGE_GAP_DAYS = 7;
/** At most this many automatic nudges per renewal, so a forgotten license does not nag forever. */
export const MAX_NUDGES = 6;

export interface NudgeTarget { license: License; sent: number; left: number }

/** Licenses to nudge today: renewal not submitted, inside the renewal window or expired, nudged over a week ago (or never), and under the cap. Most urgent first. */
export function nudgeTargets(licenses: License[], today: string): NudgeTarget[] {
  return licenses
    .filter((l) => l.stage !== "submitted" && licenseStatus(l, today) !== "active")
    .filter((l) => (l.autoNudgedOn ?? []).length < MAX_NUDGES)
    .filter((l) => {
      const last = (l.autoNudgedOn ?? []).at(-1);
      return !last || daysBetween(last, today) >= NUDGE_GAP_DAYS;
    })
    .map((license) => ({ license, sent: (license.autoNudgedOn ?? []).length, left: daysLeft(license, today) }))
    .sort((a, b) => a.left - b.left || a.license.name.localeCompare(b.license.name));
}

/** Records that a nudge was sent today on the license itself, so the next run waits a week. */
export const logLicenseNudge = (l: License, today: string): License => ({ ...l, autoNudgedOn: [...(l.autoNudgedOn ?? []), today].slice(-MAX_NUDGES) });

const oneLine = (s: string) => s.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/\s{2,}/g, " ").trim();

/** One email to an owner or admin listing the renewals still to start. Subject and body say how many; each line says how long is left. */
export function nudgeEmail(targets: NudgeTarget[], today: string, o: { team: string; appUrl: string }): { subject: string; text: string; html: string } {
  const team = oneLine(o.team) || "your team";
  const n = targets.length;
  const subject = `${plural(n, "renewal")} still to start in AdFlo`;
  const lead = "These renewals have not been started or submitted yet. Start them, or mark them submitted in AdFlo once they are filed.";
  const rows = targets.map(({ license: l }) => {
    const missing = missingDocuments(l);
    const detail = [expiryText(daysLeft(l, today)), `expires ${formatDayLong(l.expiresOn)}`, ...(missing > 0 ? [`${plural(missing, "document")} still needed`] : [])].join(" · ");
    return [oneLine(l.name), detail] as [string, string];
  });
  const text = [
    `Hi,`, "", `This is your AdFlo license reminder for ${team}.`, lead, "",
    ...rows.map(([k, v]) => `- ${k}: ${v}`),
    "", "Open AdFlo to review them.",
  ].join("\n");
  const html = brandedEmail({
    preheader: lead,
    headline: "Renewals still to start",
    intro: [`Hi, this is your AdFlo license reminder for ${team}.`, lead],
    panel: rows,
    buttons: [{ label: "Open AdFlo", url: o.appUrl }],
    fine: ["You get this because license chasing is on for your workspace. You can turn it off in Settings, Automations."],
  });
  return { subject, text, html };
}
