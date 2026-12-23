import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dateKeyInTz, openSlots, slotByKey, slotTime } from "./calendar";
import { hookOf, renderCard } from "./card";
import type { CardSpec } from "./card-spec";
import { draftPost } from "./draft";
import { publishToPage } from "./graph";
import { audienceTag, pickHashtags, stripHashtags } from "./hashtags";
import { duplicateOf } from "./similarity";
import { assignVariants, VARIANT_WINDOW } from "./variety";

/** The picture for a post: its card spec, in a look chosen against the posts published before it, so no two nearby posts share a palette and layout. */
export async function buildCard(db: SupabaseClient, post: { id: string; body: string; card: unknown }): Promise<{ png: Uint8Array; visual: string }> {
  const { data: before } = await db.from("facebook_posts").select("body").eq("status", "published").neq("id", post.id).order("published_at", { ascending: false }).limit(VARIANT_WINDOW);
  const hooks = [...(before ?? [])].reverse().map((r) => hookOf(r.body as string));
  const variants = assignVariants([...hooks, hookOf(post.body)]);
  const variant = variants[variants.length - 1];
  const spec = (post.card && typeof post.card === "object" && "kind" in post.card ? post.card : { kind: "H" }) as CardSpec;
  return { png: await renderCard(hookOf(post.body), variant, spec), visual: `${spec.kind}${spec.kind === "P" ? `:${spec.shot}` : ""} look ${variant}` };
}

/**
 * Publishes one approved post. The row is claimed first (approved to published, only if still approved), so two callers can never post it twice.
 * A failed publish puts the post back as "failed" with Facebook's message, for staff to retry. With `publishAt` at least 11 minutes away, Facebook holds the post
 * and publishes it then.
 */
export async function publishPost(db: SupabaseClient, id: string, now = new Date(), publishAt?: Date): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: claimed } = await db.from("facebook_posts").update({ status: "published", updated_at: now.toISOString() }).eq("id", id).eq("status", "approved").select("body, card");
  if (!claimed?.length) return { ok: false, error: "That post is not approved, or was already published." };
  const body = claimed[0].body as string;
  // Every post goes out with its picture. If it cannot be made, the post fails and can be retried; it never goes out as text alone.
  let built: { png: Uint8Array; visual: string } | null = null;
  try { built = await buildCard(db, { id, body, card: claimed[0].card }); } catch { built = null; }
  const goLive = publishAt && publishAt.getTime() - now.getTime() >= 11 * 60_000 ? publishAt : undefined;
  const result = built ? await publishToPage(body, built.png, fetch, goLive) : { ok: false as const, error: "Could not make the post image." };
  if (result.ok) {
    await db.from("facebook_posts").update({ facebook_post_id: result.id, published_at: (goLive ?? now).toISOString(), visual: built?.visual ?? null, error: null }).eq("id", id);
    return { ok: true };
  }
  await db.from("facebook_posts").update({ status: "failed", error: result.error, updated_at: now.toISOString() }).eq("id", id);
  return { ok: false, error: result.error };
}

/**
 * Publishes today's post, if one is approved for today. Its time is the planned time for that weekday, moved by up to 40 minutes. Returns what happened, in words.
 * A post approved after its time goes out straight away; one approved after its day does not go out by itself.
 */
export async function publishToday(db: SupabaseClient, now: Date, random: number): Promise<{ note: string; failed?: boolean }> {
  const key = dateKeyInTz(now);
  const slot = slotByKey(key);
  if (!slot) return { note: "no post planned today" };
  const { data } = await db.from("facebook_posts").select("id").eq("slot", key).eq("status", "approved").limit(1);
  if (!data?.length) return { note: "nothing approved for today" };
  const done = await publishPost(db, data[0].id as string, now, slotTime(slot, random));
  return done.ok ? { note: "1 published" } : { note: "publish failed", failed: true };
}

/** Writes one new draft for the next calendar slot that has none. It knows every earlier post, so it refuses to repeat their wording or openings. `status` is "approved" only for the auto-approve setting, and never for a post that needs a person's check. */
export async function createDraft(db: SupabaseClient, now = new Date(), status: "draft" | "approved" = "draft"): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: rows } = await db.from("facebook_posts").select("body, slot").order("created_at", { ascending: true }).limit(400);
  const taken = new Set((rows ?? []).map((r) => r.slot as string | null).filter((s): s is string => !!s));
  const slot = openSlots(dateKeyInTz(now), taken, 1)[0];
  const past = (rows ?? []).map((r) => stripHashtags(r.body as string));
  const drafted = await draftPost(slot, { avoidHooks: past.slice(-15).map(hookOf), duplicate: (body) => duplicateOf(body, past) });
  if (!drafted.ok) return { ok: false, error: `Draft skipped: ${drafted.reason}.` };
  const tags = pickHashtags(slot.key, audienceTag(slot.week, slot.day), slot.kind);
  const body = `${drafted.body}\n\n${tags.join(" ")}`;
  const { error } = await db.from("facebook_posts").insert({ topic: slot.subject.slice(0, 120), body, slot: slot.key, card: drafted.card, status: slot.review ? "draft" : status });
  return error ? { ok: false, error: "Could not save the draft." } : { ok: true };
}
