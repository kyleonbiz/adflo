import "server-only";

const GRAPH = "https://graph.facebook.com/v23.0";

export const facebookConfigured = () => !!(process.env.FACEBOOK_PAGE_ID?.trim() && process.env.FACEBOOK_PAGE_TOKEN?.trim());

export type PublishResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Publishes a post to AdFlo's Page (now, or at `publishAt` when given) with a Page access token. Normally it is a photo post: the image with the text as its caption.
 * With `image` null (staff removed the picture from that post) it is a text post. An empty image is never accepted as "no picture". The token goes in the Authorization header, never in the URL, and the error kept for staff is
 * Facebook's own short message with nothing of ours in it.
 */
export async function publishToPage(message: string, image: Uint8Array | null, doFetch: typeof fetch = fetch, publishAt?: Date): Promise<PublishResult> {
  const pageId = process.env.FACEBOOK_PAGE_ID?.trim();
  const token = process.env.FACEBOOK_PAGE_TOKEN?.trim();
  if (!pageId || !token) return { ok: false, error: "Facebook is not connected." };
  if (image && !image.length) return { ok: false, error: "The post image is empty." };
  try {
    const form = new FormData();
    form.set("message", message);
    // Facebook holds a scheduled post and publishes it itself at that time. It must be at least 10 minutes away.
    if (publishAt) { form.set("published", "false"); form.set("scheduled_publish_time", String(Math.floor(publishAt.getTime() / 1000))); }
    else form.set("published", "true");
    if (image) form.set("source", new Blob([image as BlobPart], { type: "image/png" }), "post.png");
    const res = await doFetch(`${GRAPH}/${encodeURIComponent(pageId)}/${image ? "photos" : "feed"}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await res.json().catch(() => null)) as { id?: string; post_id?: string; error?: { message?: string } } | null;
    const id = json?.post_id ?? json?.id;
    if (res.ok && id) return { ok: true, id };
    return { ok: false, error: (json?.error?.message ?? `Facebook returned ${res.status}.`).replaceAll(token, "[token]").slice(0, 280) };
  } catch {
    return { ok: false, error: "Could not reach Facebook." };
  }
}
