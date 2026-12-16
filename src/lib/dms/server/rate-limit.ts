export interface RateRule {
  /** Namespace so different limits for one caller do not share a counter. */
  name: string;
  max: number;
  windowMs: number;
}

interface RateResult {
  ok: boolean;
  retryAfterSec: number;
}

/**
 * Sliding-window limiter held in this process's memory.
 *
 * It is per instance: on a multi-instance or serverless deployment each
 * instance counts separately, so the effective limit is `max × instances` and
 * counters reset on restart. It blunts accidental loops and casual abuse; put a
 * shared limiter (CDN/WAF rule or Redis) in front for hard guarantees.
 */
const g = globalThis as unknown as { __dmsRate?: Map<string, number[]> };
const hits = (g.__dmsRate ??= new Map<string, number[]>());
const MAX_KEYS = 10_000;

export function checkRate(key: string, rule: RateRule, now = Date.now()): RateResult {
  const id = `${rule.name}:${key}`;
  const windowStart = now - rule.windowMs;
  const recent = (hits.get(id) ?? []).filter((t) => t > windowStart);
  if (recent.length >= rule.max) {
    hits.set(id, recent);
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + rule.windowMs - now) / 1000)) };
  }
  recent.push(now);
  hits.set(id, recent);
  if (hits.size > MAX_KEYS) prune(now, rule.windowMs);
  return { ok: true, retryAfterSec: 0 };
}

function prune(now: number, windowMs: number) {
  for (const [k, v] of hits) {
    if (!v.length || v[v.length - 1] <= now - windowMs) hits.delete(k);
  }
  // Still over budget (every key active): drop the oldest entries.
  for (const k of hits.keys()) {
    if (hits.size <= MAX_KEYS) break;
    hits.delete(k);
  }
}

export function resetRateLimits() {
  hits.clear();
}

/** Best-effort client address for unauthenticated routes. */
export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "unknown";
}

export const MUTATION_RATE: RateRule = { name: "mutate", max: 120, windowMs: 60_000 };
export const UPLOAD_RATE: RateRule = { name: "upload-init", max: 60, windowMs: 60_000 };
export const SHARE_CREATE_RATE: RateRule = { name: "share-create", max: 20, windowMs: 60_000 };
/** Emailing share links: per signed-in user, so the feature cannot be used to spam strangers. */
export const SHARE_EMAIL_RATE: RateRule = { name: "share-email", max: 20, windowMs: 60 * 60_000 };
export const INVITE_RATE: RateRule = { name: "invite", max: 20, windowMs: 60 * 60_000 };
export const PUBLIC_SHARE_RATE: RateRule = { name: "share-public", max: 60, windowMs: 60_000 };

/**
 * Shared limiter for the public routes (security finding 12). When Upstash Redis is configured
 * (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`), the count is kept there, so every
 * serverless instance shares one budget. Fixed one-minute-style windows: INCR, and the expiry is set
 * only when the key is new. If Redis is unreachable or not configured, this falls back to the
 * per-instance limiter above, so a Redis outage never turns the routes off.
 */
export async function checkRateShared(key: string, rule: RateRule, now = Date.now()): Promise<RateResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return checkRate(key, rule, now);
  const id = `rl:${rule.name}:${key}`;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([
        ["INCR", id],
        ["PEXPIRE", id, rule.windowMs, "NX"],
        ["PTTL", id],
      ]),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    const out = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    const count = Number(out[0]?.result);
    const ttl = Number(out[2]?.result);
    if (!Number.isFinite(count) || !Number.isFinite(ttl)) throw new Error("upstash reply");
    if (count > rule.max) {
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((ttl > 0 ? ttl : rule.windowMs) / 1000)) };
    }
    return { ok: true, retryAfterSec: 0 };
  } catch {
    return checkRate(key, rule, now);
  }
}
