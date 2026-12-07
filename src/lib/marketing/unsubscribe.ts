import { createHmac, timingSafeEqual } from "node:crypto";

/** Signing secret for unsubscribe links. Set it on Vercel; at least 32 characters. Without it, no link is valid. */
export const UNSUBSCRIBE_SECRET_ENV = "MARKETING_UNSUBSCRIBE_SECRET";

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

export const normalizeEmail = (v: string) => v.trim().toLowerCase();
export const isEmail = (v: string) => v.length <= 254 && EMAIL.test(v);

/** The token that goes in an unsubscribe link: an HMAC of the address, so only links we sent can unsubscribe anyone. */
export function unsubscribeToken(email: string, secret: string | undefined): string | null {
  if (!secret || secret.length < 32) return null;
  return createHmac("sha256", secret).update(`unsubscribe:${normalizeEmail(email)}`).digest("base64url");
}

export function tokenMatches(email: string, token: unknown, secret: string | undefined): boolean {
  const expected = unsubscribeToken(email, secret);
  if (!expected || typeof token !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The link to put at the foot of every launch or marketing email, or null when the secret is not set. */
export function unsubscribeUrl(email: string, secret: string | undefined, origin: string): string | null {
  const token = unsubscribeToken(email, secret);
  if (!token) return null;
  return `${origin.replace(/\/+$/, "")}/unsubscribe?e=${encodeURIComponent(normalizeEmail(email))}&t=${token}`;
}
