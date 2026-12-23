import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderCard, hookOf } from "./card";
import { draftPost } from "./draft";
import { publishToPage } from "./graph";
import { nextTopic } from "./posts";

/**
 * Publishes one approved post. The row is claimed first (approved to published, only if still approved), so two callers can never post it twice.
 * A failed publish puts the post back as "failed" with Facebook's message, for staff to retry.
 */
export async function publishPost(db: SupabaseClient, id: string, now = new Date()): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: claimed } = await db.from("facebook_posts").update({ status: "published", updated_at: now.toISOString() }).eq("id", id).eq("status", "approved").select("body");
  if (!claimed?.length) return { ok: false, error: "That post is not approved, or was already published." };
  const body = claimed[0].body as string;
  // Every post goes out with its image. If the image cannot be made, the post fails and can be retried; it never goes out as text alone.
  let image: Uint8Array;
  try { image = await renderCard(hookOf(body)); } catch { image = new Uint8Array(); }
  const result = image.length ? await publishToPage(body, image) : { ok: false as const, error: "Could not make the post image." };
  if (result.ok) {
    await db.from("facebook_posts").update({ facebook_post_id: result.id, published_at: now.toISOString(), error: null }).eq("id", id);
    return { ok: true };
  }
  await db.from("facebook_posts").update({ status: "failed", error: result.error, updated_at: now.toISOString() }).eq("id", id);
  return { ok: false, error: result.error };
}

/** Writes one new draft on the next topic in the rotation. `status` is "approved" only for the auto-approve setting. */
export async function createDraft(db: SupabaseClient, status: "draft" | "approved" = "draft"): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: past } = await db.from("facebook_posts").select("topic").order("created_at", { ascending: true }).limit(200);
  const topic = nextTopic((past ?? []).map((r) => r.topic as string));
  const drafted = await draftPost(topic);
  if (!drafted.ok) return { ok: false, error: `Draft skipped: ${drafted.reason}.` };
  const { error } = await db.from("facebook_posts").insert({ topic, body: drafted.body, status });
  return error ? { ok: false, error: "Could not save the draft." } : { ok: true };
}
