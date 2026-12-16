import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { recordJobRun } from "@/lib/control/job-runs";
import { trialEnded, trialEnding } from "@/lib/discord/events";
import { notifyStaff } from "@/lib/discord/notify";
import { INACTIVE_AFTER_DAYS, daysAway, dueNudge, inactiveCandidate, trialNudgeEmail, type TrialClient, type TrialNudge } from "@/lib/control/trial-nudge";
import { summarizeTrial, trialCheckinEmail, trialInactiveEmail, trialMidwayEmail } from "@/lib/control/trial-midway";
import { trialDaysLeft } from "@/lib/billing/trial";
import { onboardingMailReady, sendOnboardingEmail } from "@/lib/mail/onboarding";
import { siteOrigin } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_PER_RUN = 200;
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;
const COLUMN: Record<TrialNudge, "trial_checkin_sent_at" | "trial_inactive_sent_at" | "trial_midway_sent_at" | "trial_ending_sent_at" | "trial_ended_sent_at"> = { checkin: "trial_checkin_sent_at", inactive: "trial_inactive_sent_at", midway: "trial_midway_sent_at", ending: "trial_ending_sent_at", ended: "trial_ended_sent_at" };

type Row = { id: string; name: string; status: string; owner_name: string | null; owner_email: string | null; workspace_id: string | null; stripe_subscription_id: string | null; billing_status: string | null; trial_ends_at: string | null; trial_ending_sent_at: string | null; trial_ended_sent_at: string | null; trial_midway_sent_at: string | null; trial_inactive_sent_at: string | null; trial_checkin_sent_at: string | null; created_by: string | null };

/**
 * When the owner was last seen: the newest of their sessions and sign-in (asked of the database) and the newest record or file
 * they saved. Null if it cannot be worked out, in which case nobody is emailed.
 */
async function lastSeen(admin: NonNullable<ReturnType<typeof createServiceSupabase>>, c: Row): Promise<string | null> {
  try {
    const times: string[] = [];
    if (c.created_by) {
      const { data, error } = await admin.rpc("trial_last_seen", { p_user: c.created_by });
      if (error) return null;
      if (typeof data === "string") times.push(data);
    }
    if (c.workspace_id) {
      const [rec, doc] = await Promise.all([
        admin.from("workspace_records").select("updated_at").eq("workspace_id", c.workspace_id).order("updated_at", { ascending: false }).limit(1),
        admin.from("documents").select("created_at").eq("workspace_id", c.workspace_id).order("created_at", { ascending: false }).limit(1),
      ]);
      const r = (rec.data as { updated_at?: string }[] | null)?.[0]?.updated_at; if (r) times.push(r);
      const d = (doc.data as { created_at?: string }[] | null)?.[0]?.created_at; if (d) times.push(d);
    }
    const ms = times.map((t) => Date.parse(t)).filter((t) => !Number.isNaN(t));
    return ms.length ? new Date(Math.max(...ms)).toISOString() : null;
  } catch { return null; }
}

/** What AdFlo holds for a trial's workspace, read with the service role. A trial with no workspace yet counts as empty. */
async function summaryFor(admin: NonNullable<ReturnType<typeof createServiceSupabase>>, workspaceId: string | null, now: Date) {
  let licenses: { name: string; expiresOn: string }[] = [], total = 0, documents = 0;
  if (workspaceId) {
    const [recs, docs] = await Promise.all([
      admin.from("workspace_records").select("kind, data").eq("workspace_id", workspaceId).limit(5000),
      admin.from("documents").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).is("deleted_at", null).eq("status", "ready"),
    ]);
    const rows = (recs.data ?? []) as { kind: string; data: { name?: unknown; expiresOn?: unknown } }[];
    total = rows.length;
    licenses = rows.filter((r) => r.kind === "licenses" && typeof r.data?.name === "string" && typeof r.data?.expiresOn === "string").map((r) => ({ name: r.data.name as string, expiresOn: r.data.expiresOn as string }));
    documents = docs.count ?? 0;
  }
  return summarizeTrial({ licenses, totalRecords: total, documents }, now.toISOString().slice(0, 10));
}

/**
 * Daily job (Vercel Cron): a free trial's owner is emailed once a few days in (what AdFlo is tracking for them so far), once at day 7 (a short check-in note asking how it is going), once if they have not been back, once when the trial is
 * about to end, and once after it has ended, with a link to continue. Only self-serve trials that have not subscribed and have no workspace. Each email is claimed in the database
 * first (its time is set where it is still empty), so a rerun never sends it twice, and the claim is released if sending fails.
 * Protected by CRON_SECRET. `?dry=1` counts who is due. Needs SMTP_USER, SMTP_PASSWORD and SUPABASE_SERVICE_ROLE_KEY.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "Not configured." }, 503);
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  if (!dry && !onboardingMailReady()) return reply({ ok: false, error: "Email is not set up (SMTP_USER and SMTP_PASSWORD)." }, 503);

  const { data, error } = await admin.from("clients")
    .select("id, name, status, owner_name, owner_email, workspace_id, stripe_subscription_id, billing_status, trial_ends_at, trial_ending_sent_at, trial_ended_sent_at, trial_midway_sent_at, trial_inactive_sent_at, trial_checkin_sent_at, created_by")
    .eq("self_serve", true).eq("status", "trial").not("trial_ends_at", "is", null);
  if (error) { await recordJobRun("trial-nudges", false, "could not load trials"); return reply({ ok: false, error: "Could not load trials." }, 500); }

  const now = new Date();
  const continueUrl = `${siteOrigin(req.url)}/trial/continue`;
  let checkin = 0, inactive = 0, midway = 0, ending = 0, ended = 0, failed = 0, noEmail = 0;
  const count = (k: TrialNudge) => { if (k === "checkin") checkin++; else if (k === "inactive") inactive++; else if (k === "midway") midway++; else if (k === "ending") ending++; else ended++; };
  for (const c of (data ?? []) as Row[]) {
    if (checkin + inactive + midway + ending + ended + failed >= MAX_PER_RUN) break;
    const tc: TrialClient = { selfServe: true, status: c.status, workspaceId: c.workspace_id, hasSubscription: !!c.stripe_subscription_id && ["active", "trialing", "past_due"].includes(c.billing_status ?? ""), endsAt: c.trial_ends_at, endingSentAt: c.trial_ending_sent_at, endedSentAt: c.trial_ended_sent_at, midwaySentAt: c.trial_midway_sent_at, inactiveSentAt: c.trial_inactive_sent_at, checkinSentAt: c.trial_checkin_sent_at };
    let kind: TrialNudge | null = dueNudge(tc, now);
    let away = 0;
    // The owner is only looked up when nothing else is due and the dates allow it: "not back in a few days" needs their last visit.
    if (!kind && inactiveCandidate(tc, now)) {
      const seen = await lastSeen(admin, c);
      const days = daysAway(seen, now);
      if (days !== null && days >= INACTIVE_AFTER_DAYS) { kind = "inactive"; away = days; }
    }
    if (!kind) continue;
    const to = (c.owner_email ?? "").trim();
    if (!EMAIL.test(to)) { noEmail++; continue; }
    if (dry) { count(kind); continue; }
    const col = COLUMN[kind];
    try {
      // Claimed first: only one run can set it, so only one run sends.
      const { data: claimed, error: e } = await admin.from("clients").update({ [col]: now.toISOString() }).eq("id", c.id).is(col, null).select("id");
      if (e) { failed++; continue; }
      if (!claimed?.length) continue;
      try {
        const mail = kind === "checkin"
          ? trialCheckinEmail({ company: c.name, ownerName: c.owner_name ?? "", daysLeft: trialDaysLeft(c.trial_ends_at, now) })
          : kind === "inactive"
          ? trialInactiveEmail(await summaryFor(admin, c.workspace_id, now), { company: c.name, ownerName: c.owner_name ?? "", daysAway: away, daysLeft: trialDaysLeft(c.trial_ends_at, now), appUrl: `${siteOrigin(req.url)}/app/overview`, continueUrl })
          : kind === "midway"
          ? trialMidwayEmail(await summaryFor(admin, c.workspace_id, now), { company: c.name, ownerName: c.owner_name ?? "", daysLeft: trialDaysLeft(c.trial_ends_at, now), appUrl: `${siteOrigin(req.url)}/app/overview`, continueUrl })
          : trialNudgeEmail(kind, { company: c.name, ownerName: c.owner_name ?? "", continueUrl });
        await sendOnboardingEmail({ to, ...mail });
        count(kind);
        if (kind === "ending" || kind === "ended") {
          const day = (c.trial_ends_at ?? "").slice(0, 10);
          const owner = c.owner_name ?? "";
          await notifyStaff(kind === "ending"
            ? trialEnding({ company: c.name, owner, endsOn: day, daysLeft: trialDaysLeft(c.trial_ends_at, now) })
            : trialEnded({ company: c.name, owner, endedOn: day }));
        }
      } catch {
        failed++;
        await admin.from("clients").update({ [col]: null }).eq("id", c.id);
      }
    } catch { failed++; }
  }
  if (!dry) await recordJobRun("trial-nudges", failed === 0, `${checkin} check-in, ${inactive} not back, ${midway} summary, ${ending} ending, ${ended} ended, ${failed} failed${noEmail ? `, ${noEmail} without an email` : ""}`);
  // Counts only: no names or addresses are returned or logged.
  return reply({ ok: true, dry, checkin, inactive, midway, ending, ended, failed, noEmail }, 200);
}

export const GET = run;
export const POST = run;
