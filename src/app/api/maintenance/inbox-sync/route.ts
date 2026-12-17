import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { recordJobRun } from "@/lib/control/job-runs";
import { mailboxKey } from "@/lib/inbox/mailbox/crypto";
import { syncMailbox } from "@/lib/inbox/mailbox/sync";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_MAILBOXES = 100;

/**
 * Daily safety net (Vercel Cron): checks every connected mailbox for new documents, for workspaces nobody has opened the Inbox in.
 * An open Inbox checks its own mailbox about once a minute. Protected by CRON_SECRET; needs MAILBOX_TOKEN_KEY.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const admin = createServiceSupabase();
  if (!admin || !mailboxKey()) return reply({ ok: true, checked: 0, skipped: "Not set up." }, 200);
  const { data, error } = await admin.from("workspace_mailboxes").select("workspace_id").eq("status", "connected").order("last_synced_at", { ascending: true, nullsFirst: true }).limit(MAX_MAILBOXES);
  if (error) { await recordJobRun("inbox-sync", false, "could not load mailboxes"); return reply({ ok: false, error: "Could not load mailboxes." }, 500); }
  let added = 0, failed = 0;
  for (const m of (data ?? []) as { workspace_id: string }[]) {
    const r = await syncMailbox(admin, m.workspace_id, { force: true }).catch(() => ({ ok: false as const }));
    if (r.ok) added += r.added; else failed++;
  }
  await recordJobRun("inbox-sync", failed === 0, `${(data ?? []).length} mailboxes, ${added} new, ${failed} failed`);
  return reply({ ok: true, checked: (data ?? []).length, added, failed }, 200);
}

export const GET = run;
export const POST = run;
