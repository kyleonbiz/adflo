import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { recordJobRun } from "@/lib/control/job-runs";
import { facebookConfigured } from "@/lib/facebook/graph";
import { createDraft, publishPost } from "@/lib/facebook/queue";
import { QUEUE_TARGET } from "@/lib/facebook/posts";
import { postDelayMinutes, shouldPostToday } from "@/lib/facebook/variety";
import { assistantConfigured } from "@/lib/assistant/llm";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * Daily job (Vercel Cron) for AdFlo's own Facebook Page. Two steps:
 *  1. Publish at most one approved post whose time has come. The row is claimed first, so a retry never posts it twice.
 *  2. If fewer than QUEUE_TARGET posts are waiting, ask Claude for one new draft on the next topic. A draft is not published
 *     until staff approve it in Control center > Social posts, unless FACEBOOK_AUTO_APPROVE=on.
 * Protected by CRON_SECRET. Needs SUPABASE_SERVICE_ROLE_KEY; ANTHROPIC_API_KEY for drafting; FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN for publishing.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return reply({ ok: false, error: "Not configured." }, 503);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!secretMatches(bearer ?? req.headers.get("x-cron-secret"), secret)) return reply({ ok: false, error: "Unauthorized." }, 401);
  const db = createServiceSupabase();
  if (!db) return reply({ ok: false, error: "Not configured." }, 503);

  const now = new Date();
  const notes: string[] = [];
  // Off unless FACEBOOK_AUTO_APPROVE=on: then a draft that passed the wording checks is approved without a person, and goes out on the next run.
  const autoApprove = process.env.FACEBOOK_AUTO_APPROVE?.trim().toLowerCase() === "on";
  let failed = false;

  // 1. Publish.
  if (facebookConfigured()) {
    const { data: due } = await db.from("facebook_posts").select("id, body").eq("status", "approved").or(`scheduled_for.is.null,scheduled_for.lte.${now.toISOString()}`).order("scheduled_for", { ascending: true, nullsFirst: true }).limit(1);
    const post = due?.[0];
    const { data: latest } = await db.from("facebook_posts").select("published_at").eq("status", "published").order("published_at", { ascending: false }).limit(1);
    const last = latest?.[0]?.published_at ? new Date(latest[0].published_at as string) : null;
    if (post && !shouldPostToday(now, last, Math.random())) notes.push("holding the post today");
    else if (post) {
      // Not at a fixed hour: Facebook is told to publish it some time in the next few hours.
      const result = await publishPost(db, post.id as string, now, new Date(now.getTime() + postDelayMinutes(Math.random()) * 60_000));
      if (result.ok) notes.push("1 published");
      else { failed = true; notes.push("publish failed"); }
    }
  } else notes.push("Facebook not connected");

  // 2. Draft.
  const { count: waiting } = await db.from("facebook_posts").select("id", { count: "exact", head: true }).in("status", ["draft", "approved"]);
  if ((waiting ?? 0) < QUEUE_TARGET) {
    if (!assistantConfigured()) notes.push("no Anthropic key, no draft");
    else {
      try {
        const made = await createDraft(db, autoApprove ? "approved" : "draft");
        if (made.ok) notes.push(autoApprove ? "1 drafted and auto-approved" : "1 drafted");
        else { if (made.error.startsWith("Could not")) failed = true; notes.push(made.error.replace(/\.$/, "").toLowerCase()); }
      } catch {
        failed = true;
        notes.push("drafting failed");
      }
    }
  } else notes.push("queue full");

  await recordJobRun("facebook-agent", !failed, notes.join(", "));
  return reply({ ok: !failed, notes }, failed ? 502 : 200);
}

export const GET = run;
export const POST = run;
