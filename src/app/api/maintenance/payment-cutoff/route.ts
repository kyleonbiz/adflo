import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { CUTOFF_HOURS, cutoffDue, LAPSED_STATUSES } from "@/lib/billing/sync";
import { recordJobRun } from "@/lib/control/job-runs";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_PER_RUN = 200;

type Row = { id: string; status: string; billing_status: string | null; past_due_since: string | null; auto_suspended_at: string | null };

/**
 * Daily job (Vercel Cron): service is cut off after 72 hours of no payment. A client whose Stripe subscription has been past due
 * or unpaid for that long is suspended, the same switch staff use in the Control Center, so the workspace locks and nothing is
 * deleted. Each client is claimed in the database first (suspended only while still active and not already cut off), so a rerun
 * does nothing twice. When payment recovers, the Stripe webhook switches service back on. Protected by CRON_SECRET.
 * `?dry=1` counts who is due without changing anything. Needs SUPABASE_SERVICE_ROLE_KEY.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin) return reply({ ok: false, error: "Not configured." }, 503);
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  const { data, error } = await admin.from("clients")
    .select("id, status, billing_status, past_due_since, auto_suspended_at")
    .eq("status", "active").is("auto_suspended_at", null).in("billing_status", [...LAPSED_STATUSES]).not("past_due_since", "is", null)
    .lte("past_due_since", new Date(Date.now() - CUTOFF_HOURS * 3_600_000).toISOString());
  if (error) { await recordJobRun("payment-cutoff", false, "could not load clients"); return reply({ ok: false, error: "Could not load clients." }, 500); }

  const now = new Date();
  let suspended = 0, due = 0, failed = 0;
  for (const c of (data ?? []) as Row[]) {
    if (due >= MAX_PER_RUN) break;
    if (!cutoffDue(c, now)) continue;
    due++;
    if (dry) continue;
    const { data: claimed, error: e } = await admin.from("clients")
      .update({ status: "suspended", auto_suspended_at: now.toISOString() })
      .eq("id", c.id).eq("status", "active").is("auto_suspended_at", null).select("id");
    if (e) failed++;
    else if (claimed?.length) suspended++;
  }
  if (!dry) await recordJobRun("payment-cutoff", failed === 0, `${suspended} cut off, ${failed} failed`);
  // Counts only: no names or addresses are returned or logged.
  return reply({ ok: true, dry, due, suspended, failed, cutoffHours: CUTOFF_HOURS }, 200);
}

export const GET = run;
export const POST = run;
