import { secretMatches } from "@/app/api/maintenance/cleanup-uploads/route";
import { assistantConfigured } from "@/lib/assistant/llm";
import { dateKeyInTz } from "@/lib/facebook/calendar";
import { recordJobRun } from "@/lib/control/job-runs";
import { facebookConfigured } from "@/lib/facebook/graph";
import { QUEUE_TARGET } from "@/lib/facebook/posts";
import { createDraft, publishToday } from "@/lib/facebook/queue";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * Daily job (Vercel Cron) for AdFlo's own Facebook Page, following the 90-day calendar (Monday, Tuesday, Thursday and Friday). Two steps:
 *  1. If a post is approved for today, hand it to Facebook to publish at that weekday's planned time, moved a little so it is never on the dot.
 *  2. If fewer than QUEUE_TARGET posts are waiting, draft one for the next calendar day that has none. A draft is not published until staff
 *     approve it in Control center > Social posts, unless FACEBOOK_AUTO_APPROVE=on (a post flagged for a person's check, such as the trial offer, is never auto-approved).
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
  const autoApprove = process.env.FACEBOOK_AUTO_APPROVE?.trim().toLowerCase() === "on";
  let failed = false;

  // 1. Publish today's post.
  if (facebookConfigured()) {
    const done = await publishToday(db, now, Math.random());
    notes.push(done.note);
    if (done.failed) failed = true;
  } else notes.push("Facebook not connected");
  const { count: missed } = await db.from("facebook_posts").select("id", { count: "exact", head: true }).eq("status", "approved").lt("slot", dateKeyInTz(now));
  if (missed) notes.push(`${missed} approved post(s) missed their day`);

  // 2. Draft ahead.
  const { count: waiting } = await db.from("facebook_posts").select("id", { count: "exact", head: true }).in("status", ["draft", "approved"]);
  if ((waiting ?? 0) < QUEUE_TARGET) {
    if (!assistantConfigured()) notes.push("no Anthropic key, no draft");
    else {
      try {
        const made = await createDraft(db, now, autoApprove ? "approved" : "draft");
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
