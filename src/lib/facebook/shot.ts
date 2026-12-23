import "server-only";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { pictureUrl } from "./card-spec";

/** The first line of a post is its hook. */
export const hookOf = (body: string): string => body.trim().split(/\r?\n/)[0].trim();

const cache = new Map<string, Uint8Array>();

/** A real AdFlo screenshot, as the PNG file on the website. A failure throws, so the post fails rather than going out without its picture. */
export async function shotImage(key: string): Promise<Uint8Array> {
  const hit = cache.get(key);
  if (hit) return hit;
  const path = pictureUrl(key);
  if (!path) throw new Error(`unknown screenshot ${key}`);
  const res = await fetch(`${CANONICAL_ORIGIN}${path}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`screenshot ${key}: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  cache.set(key, bytes);
  return bytes;
}
