import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { recordJobRun } from "@/lib/control/job-runs";
import { dashboardCard } from "@/lib/discord/dashboard";
import { loadDashboardStats } from "@/lib/discord/dashboard-stats";
import { WEBHOOK } from "@/lib/discord/notify";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const UA = { "user-agent": "AdFlo-notices/1.0" };

/**
 * Daily job (Vercel Cron): keeps one card in the #dashboard Discord channel up to date with the week's numbers. The first run
 * posts the card and remembers its message ID (discord_dashboard table); later runs edit that same card. Protected by CRON_SECRET.
 * Needs DISCORD_WEBHOOK_DASHBOARD and SUPABASE_SERVICE_ROLE_KEY. Counts only: no names or addresses are posted or logged.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const url = process.env.DISCORD_WEBHOOK_DASHBOARD?.trim() ?? "";
  if (!url) return reply({ ok: true, enabled: false }, 200);
  if (!WEBHOOK.test(url)) { await recordJobRun("discord-dashboard", false, "webhook is not a Discord address"); return reply({ ok: false, error: "The dashboard webhook is not a Discord address." }, 503); }
  const db = createServiceSupabase();
  if (!db) return reply({ ok: false, error: "Not configured." }, 503);

  const now = new Date();
  const stats = await loadDashboardStats(db, now);
  const body = JSON.stringify({ username: "AdFlo", allowed_mentions: { parse: [] }, embeds: [dashboardCard(stats, now)] });
  const headers = { "content-type": "application/json", ...UA };
  const { data: saved } = await db.from("discord_dashboard").select("message_id").eq("id", "main").maybeSingle();

  let messageId = saved?.message_id as string | undefined;
  let edited = false;
  if (messageId) {
    const res = await fetch(`${url}/messages/${messageId}`, { method: "PATCH", headers, body, signal: AbortSignal.timeout(10_000) });
    if (res.ok) edited = true;
    else if (res.status !== 404) { await recordJobRun("discord-dashboard", false, `edit failed: HTTP ${res.status}`); return reply({ ok: false, error: `Discord returned ${res.status}.` }, 502); }
    else messageId = undefined; // the card was deleted: post a new one below
  }
  if (!edited) {
    const res = await fetch(`${url}?wait=true`, { method: "POST", headers, body, signal: AbortSignal.timeout(10_000) });
    const posted = res.ok ? ((await res.json()) as { id?: string }) : null;
    if (!posted?.id) { await recordJobRun("discord-dashboard", false, `post failed: HTTP ${res.status}`); return reply({ ok: false, error: `Discord returned ${res.status}.` }, 502); }
    const { error } = await db.from("discord_dashboard").upsert({ id: "main", message_id: posted.id, updated_at: now.toISOString() }, { onConflict: "id" });
    if (error) { await recordJobRun("discord-dashboard", false, "could not save the card id"); return reply({ ok: false, error: "Could not save the card." }, 500); }
  }
  await recordJobRun("discord-dashboard", true, edited ? "card updated" : "card posted");
  return reply({ ok: true, updated: edited, posted: !edited }, 200);
}

export const GET = run;
export const POST = run;
