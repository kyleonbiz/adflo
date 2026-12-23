import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderCard, hookOf } from "./card";
import { draftPost } from "./draft";
import { publishToPage } from "./graph";
import { nextTopic } from "./posts";
import { duplicateOf } from "./similarity";
import { assignVariants, shapeFor, VARIANT_WINDOW } from "./variety";

/**
 * Publishes one approved post. The row is claimed first (approved to published, only if still approved), so two callers can never post it twice.
 * A failed publish puts the post back as "failed" with Facebook's message, for staff to retry.
 */
export async function publishPost(db: SupabaseClient, id: string, now = new Date(), publishAt?: Date): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: claimed } = await db.from("facebook_posts").update({ status: "published", updated_at: now.toISOString() }).eq("id", id).eq("status", "approved").select("body");
  if (!claimed?.length) return { ok: false, error: "That post is not approved, or was already published." };
  const body = claimed[0].body as string;
  // Every post goes out with its image. If the image cannot be made, the post fails and can be retried; it never goes out as text alone.
  // Its look is chosen against the posts before it, so no two nearby posts share a palette and layout.
  let image: Uint8Array;
  try {
    const { data: before } = await db.from("facebook_posts").select("body").eq("status", "published").neq("id", id).order("published_at", { ascending: false }).limit(VARIANT_WINDOW);
    const hooks = [...(before ?? [])].reverse().map((r) => hookOf(r.body as string));
    const variants = assignVariants([...hooks, hookOf(body)]);
    image = await renderCard(hookOf(body), variants[variants.length - 1]);
  } catch { image = new Uint8Array(); }
  const goLive = publishAt && publishAt.getTime() - now.getTime() >= 11 * 60_000 ? publishAt : undefined;
  const result = image.length ? await publishToPage(body, image, fetch, goLive) : { ok: false as const, error: "Could not make the post image." };
  if (result.ok) {
    await db.from("facebook_posts").update({ facebook_post_id: result.id, published_at: (goLive ?? now).toISOString(), error: null }).eq("id", id);
    return { ok: true };
  }
  await db.from("facebook_posts").update({ status: "failed", error: result.error, updated_at: now.toISOString() }).eq("id", id);
  return { ok: false, error: result.error };
}

/** Writes one new draft on the next topic. It knows every earlier post, so it picks a new shape and ending and refuses to repeat their wording or openings. `status` is "approved" only for the auto-approve setting. */
export async function createDraft(db: SupabaseClient, status: "draft" | "approved" = "draft"): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: past } = await db.from("facebook_posts").select("topic, body").order("created_at", { ascending: true }).limit(300);
  const rows = past ?? [];
  const topic = nextTopic(rows.map((r) => r.topic as string));
  const kept = rows.map((r) => r.body as string);
  const drafted = await draftPost(topic, {
    ...shapeFor(rows.length),
    avoidHooks: kept.slice(-15).map(hookOf),
    duplicate: (body) => duplicateOf(body, kept),
  });
  if (!drafted.ok) return { ok: false, error: `Draft skipped: ${drafted.reason}.` };
  const { error } = await db.from("facebook_posts").insert({ topic, body: drafted.body, status });
  return error ? { ok: false, error: "Could not save the draft." } : { ok: true };
}
