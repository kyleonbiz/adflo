import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { renewalEmail, renewalNoticeDue } from "@/lib/billing/cutoff-email";
import { recordJobRun } from "@/lib/control/job-runs";
import { onboardingMailReady, sendOnboardingEmail } from "@/lib/mail/onboarding";
import { siteOrigin } from "@/lib/site-url";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_PER_RUN = 200;
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;

type Row = { id: string; name: string; owner_name: string | null; owner_email: string | null; status: string; billing_status: string | null; billing_interval: string | null; current_period_end: string | null; cancel_at_period_end: boolean; renewal_notice_for: string | null };

/**
 * Daily job (Vercel Cron): emails the owner before a paid subscription renews (7 days ahead for yearly, 3 for monthly), once per
 * renewal, with the date and a link to Billing. Subscriptions set to cancel are skipped. Each notice is claimed in the database
 * first so a rerun sends nothing twice, and released if sending fails. Protected by CRON_SECRET. `?dry=1` counts who is due without
 * sending. Needs SUPABASE_SERVICE_ROLE_KEY and SMTP_USER and SMTP_PASSWORD.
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
    .select("id, name, owner_name, owner_email, status, billing_status, billing_interval, current_period_end, cancel_at_period_end, renewal_notice_for")
    .eq("status", "active").eq("billing_status", "active").eq("cancel_at_period_end", false).not("current_period_end", "is", null);
  if (error) { await recordJobRun("payment-reminders", false, "could not load clients"); return reply({ ok: false, error: "Could not load clients." }, 500); }

  const now = new Date();
  const billingUrl = `${siteOrigin(req.url)}/app/billing`;
  let due = 0, sent = 0, failed = 0, noEmail = 0;
  for (const c of (data ?? []) as Row[]) {
    if (due >= MAX_PER_RUN) break;
    if (!renewalNoticeDue(c, now)) continue;
    due++;
    if (dry) continue;
    const to = (c.owner_email ?? "").trim();
    if (!mailReady || !EMAIL.test(to)) { noEmail++; continue; }
    const periodEnd = c.current_period_end as string;
    const { data: claimed, error: e } = await admin.from("clients").update({ renewal_notice_for: periodEnd }).eq("id", c.id).eq("current_period_end", periodEnd)
      .or(`renewal_notice_for.is.null,renewal_notice_for.neq.${periodEnd}`).select("id");
    if (e) { failed++; continue; }
    if (!claimed?.length) continue;
    const renewsOn = new Date(periodEnd).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
    try { await sendOnboardingEmail({ to, ...renewalEmail({ company: c.name, ownerName: c.owner_name ?? "", renewsOn, billingUrl }) }); sent++; }
    catch { failed++; await admin.from("clients").update({ renewal_notice_for: c.renewal_notice_for }).eq("id", c.id); }
  }
  if (!dry) await recordJobRun("payment-reminders", failed === 0, `${sent} reminded, ${failed} failed${noEmail ? `, ${noEmail} without an email` : ""}`);
  // Counts only: no names or addresses are returned or logged.
  return reply({ ok: true, dry, due, sent, failed, noEmail }, 200);
}

export const GET = run;
export const POST = run;
