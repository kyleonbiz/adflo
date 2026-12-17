import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The server's secret for connected mailboxes: 32 random bytes as base64 (`openssl rand -base64 32`) in MAILBOX_TOKEN_KEY.
 * It encrypts the saved refresh tokens and signs the state of the connect flow. Returns null when it is missing or the wrong size.
 */
export function mailboxKey(env: Record<string, string | undefined> = process.env): Buffer | null {
  const raw = env.MAILBOX_TOKEN_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

/** AES-256-GCM. The result is `v1.<iv>.<tag>.<data>`, all base64url. */
export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** The text `encryptSecret` made, or null if it was changed or the key is wrong. */
export function decryptSecret(sealed: string, key: Buffer): string | null {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch { return null; }
}

export interface ConnectState { workspaceId: string; userId: string; provider: "google" | "microsoft"; exp: number; nonce: string }

/** A signed, short-lived value that travels through the provider's consent screen and proves the callback is ours. */
export function signState(state: Omit<ConnectState, "nonce" | "exp">, key: Buffer, now = Date.now(), ttlMs = 10 * 60_000): string {
  const body = Buffer.from(JSON.stringify({ ...state, exp: now + ttlMs, nonce: randomBytes(8).toString("hex") })).toString("base64url");
  const sig = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readState(value: string, key: Buffer, now = Date.now()): ConnectState | null {
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", key).update(body).digest();
  let given: Buffer;
  try { given = Buffer.from(sig, "base64url"); } catch { return null; }
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as ConnectState;
    if (typeof s.exp !== "number" || s.exp < now) return null;
    if (s.provider !== "google" && s.provider !== "microsoft") return null;
    if (typeof s.workspaceId !== "string" || typeof s.userId !== "string") return null;
    return s;
  } catch { return null; }
}
