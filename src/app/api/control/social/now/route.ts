import { NextResponse } from "next/server";
import { assistantConfigured } from "@/lib/assistant/llm";
import { fail, staffRoute } from "@/lib/control/api";
import { facebookConfigured } from "@/lib/facebook/graph";
import { createDraft, publishPost } from "@/lib/facebook/queue";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Staff run the agent by hand, without waiting for the daily job.
 *  { action: "draft" }: Owner or Support. Writes one new draft; nothing is published.
 *  { action: "publish", id }: Owner only. Publishes one post that is already approved.
 */
export function POST(req: Request) {
  return staffRoute(req, async ({ staff }) => {
    const b = (await req.json().catch(() => null)) as { action?: unknown; id?: unknown } | null;
    const db = createServiceSupabase();
    if (!db) return fail(503, "not_configured", "The service key is not set.");
    if (b?.action === "draft") {
      if (!assistantConfigured()) return fail(503, "not_configured", "ANTHROPIC_API_KEY is not set, so nothing can be drafted.");
      const made = await createDraft(db, new Date());
      return made.ok ? NextResponse.json({ ok: true }) : fail(502, "draft_failed", made.error);
    }
    if (b?.action === "publish") {
      if (staff.role !== "owner") return fail(403, "read_only", "Only the Owner can publish a post.");
      if (typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return fail(400, "invalid", "Send the post to publish.");
      if (!facebookConfigured()) return fail(503, "not_configured", "Facebook is not connected.");
      const done = await publishPost(db, b.id);
      return done.ok ? NextResponse.json({ ok: true }) : fail(502, "publish_failed", done.error);
    }
    return fail(400, "invalid", "Send draft or publish.");
  });
}
