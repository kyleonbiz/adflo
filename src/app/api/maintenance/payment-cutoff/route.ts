import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { cutoffEmail, WARN_AFTER_HOURS, type CutoffEmailKind } from "@/lib/billing/cutoff-email";
import { CUTOFF_HOURS, cutoffDue, LAPSED_STATUSES, warningDue } from "@/lib/billing/sync";
import { recordJobRun } from "@/lib/control/job-runs";
import { onboardingMailReady, sendOnboardingEmail } from "@/lib/mail/onboarding";
import { siteOrigin } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_PER_RUN = 200;
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;

type Row = { id: string; name: string; owner_name: string | null; owner_email: string | null; status: string; billing_status: string | null; past_due_since: string | null; auto_suspended_at: string | null; cutoff_warning_sent_at: string | null };

/**
 * Daily job (Vercel Cron): service is cut off after 72 hours of no payment. A client whose Stripe subscription has been past due
 * or unpaid for 24 hours is emailed a warning (once), and at 72 hours is suspended, the same switch staff use in the Control Center,
 * so the workspace locks and nothing is deleted; the owner is emailed that it is paused. Each step is claimed in the database first,
 * so a rerun does nothing twice. When payment recovers, the Stripe webhook switches service back on. Protected by CRON_SECRET.
 * `?dry=1` counts who is due without changing or sending anything. Needs SUPABASE_SERVICE_ROLE_KEY; emails need SMTP_USER and SMTP_PASSWORD
 * (without them the cut-off still happens, and the emails are skipped).
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "Not configured." }, 503);
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const mailReady = onboardingMailReady();

  const { data, error } = await admin.from("clients")
    .select("id, name, owner_name, owner_email, status, billing_status, past_due_since, auto_suspended_at, cutoff_warning_sent_at")
    .eq("status", "active").is("auto_suspended_at", null).in("billing_status", [...LAPSED_STATUSES]).not("past_due_since", "is", null);
  if (error) { await recordJobRun("payment-cutoff", false, "could not load clients"); return reply({ ok: false, error: "Could not load clients." }, 500); }

  const now = new Date();
  const billingUrl = `${siteOrigin(req.url)}/app/billing`;
  let warned = 0, due = 0, suspended = 0, failed = 0, noEmail = 0;
  const send = async (c: Row, kind: CutoffEmailKind) => {
    const to = (c.owner_email ?? "").trim();
    if (!mailReady || !EMAIL.test(to)) { noEmail++; return false; }
    await sendOnboardingEmail({ to, ...cutoffEmail(kind, { company: c.name, ownerName: c.owner_name ?? "", billingUrl }) });
    return true;
  };

  for (const c of (data ?? []) as Row[]) {
    if (warned + due >= MAX_PER_RUN) break;
    if (cutoffDue(c, now)) {
      due++;
      if (dry) continue;
      const { data: claimed, error: e } = await admin.from("clients")
        .update({ status: "suspended", auto_suspended_at: now.toISOString() })
        .eq("id", c.id).eq("status", "active").is("auto_suspended_at", null).select("id");
      if (e) { failed++; continue; }
      if (!claimed?.length) continue;
      suspended++;
      try { await send(c, "paused"); } catch { failed++; } // the cut-off stands even if the notice cannot be sent
    } else if (warningDue(c, WARN_AFTER_HOURS, now)) {
      if (dry) { warned++; continue; }
      if (!mailReady || !EMAIL.test((c.owner_email ?? "").trim())) { noEmail++; continue; }
      // Claimed first: only one run can set it, so only one run sends; released if sending fails.
      const { data: claimed, error: e } = await admin.from("clients").update({ cutoff_warning_sent_at: now.toISOString() }).eq("id", c.id).is("cutoff_warning_sent_at", null).select("id");
      if (e) { failed++; continue; }
      if (!claimed?.length) continue;
      try { await send(c, "warning"); warned++; } catch { failed++; await admin.from("clients").update({ cutoff_warning_sent_at: null }).eq("id", c.id); }
    }
  }
  if (!dry) await recordJobRun("payment-cutoff", failed === 0, `${warned} warned, ${suspended} cut off, ${failed} failed${noEmail ? `, ${noEmail} without an email` : ""}`);
  // Counts only: no names or addresses are returned or logged.
  return reply({ ok: true, dry, warned, due, suspended, failed, noEmail, cutoffHours: CUTOFF_HOURS }, 200);
}

export const GET = run;
export const POST = run;
