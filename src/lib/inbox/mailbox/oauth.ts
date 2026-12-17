export type Provider = "google" | "microsoft";

interface Config {
  label: string; authUrl: string; tokenUrl: string; scopes: string[]; idEnv: string; secretEnv: string;
}

export const PROVIDERS: Record<Provider, Config> = {
  google: {
    label: "Gmail",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    // gmail.readonly reads mail (never changes or deletes it); gmail.send sends replies from the customer's own address.
    scopes: ["openid", "email", "https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/gmail.send"],
    idEnv: "GOOGLE_MAIL_CLIENT_ID", secretEnv: "GOOGLE_MAIL_CLIENT_SECRET",
  },
  microsoft: {
    label: "Outlook",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: ["openid", "email", "offline_access", "User.Read", "Mail.Read", "Mail.Send"],
    idEnv: "MICROSOFT_MAIL_CLIENT_ID", secretEnv: "MICROSOFT_MAIL_CLIENT_SECRET",
  },
};

export const isProvider = (v: unknown): v is Provider => v === "google" || v === "microsoft";

type Env = Record<string, string | undefined>;

/** The provider's app credentials, or null while the owner has not set them up. */
export function credentials(p: Provider, env: Env = process.env): { id: string; secret: string } | null {
  const id = env[PROVIDERS[p].idEnv]?.trim(), secret = env[PROVIDERS[p].secretEnv]?.trim();
  return id && secret ? { id, secret } : null;
}

/** Which providers can be offered right now. */
export const availableProviders = (env: Env = process.env): Record<Provider, boolean> => ({ google: !!credentials("google", env), microsoft: !!credentials("microsoft", env) });

export const redirectUri = (origin: string) => `${origin}/api/inbox/mailbox/callback`;

export function authorizeUrl(p: Provider, c: { id: string }, origin: string, state: string, loginHint?: string): string {
  const q = new URLSearchParams({ client_id: c.id, redirect_uri: redirectUri(origin), response_type: "code", scope: PROVIDERS[p].scopes.join(" "), state });
  if (p === "google") { q.set("access_type", "offline"); q.set("prompt", "consent"); q.set("include_granted_scopes", "true"); }
  else q.set("prompt", "select_account");
  if (loginHint) q.set("login_hint", loginHint);
  return `${PROVIDERS[p].authUrl}?${q}`;
}

export interface Tokens { accessToken: string; refreshToken?: string; expiresIn: number }

async function tokenCall(p: Provider, c: { id: string; secret: string }, form: Record<string, string>, f: typeof fetch): Promise<Tokens | null> {
  const res = await f(PROVIDERS[p].tokenUrl, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, ...form }), cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  const j = (await res.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number } | null;
  if (!j?.access_token) return null;
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresIn: j.expires_in ?? 3000 };
}

export const exchangeCode = (p: Provider, c: { id: string; secret: string }, code: string, origin: string, f: typeof fetch = fetch) =>
  tokenCall(p, c, { grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) }, f);

/** A fresh access token from the saved refresh token, or null when the customer withdrew access (they must reconnect). */
export const refreshAccess = (p: Provider, c: { id: string; secret: string }, refreshToken: string, f: typeof fetch = fetch) =>
  tokenCall(p, c, { grant_type: "refresh_token", refresh_token: refreshToken }, f);

/** The email address of the account that just signed in. */
export async function accountEmail(p: Provider, accessToken: string, f: typeof fetch = fetch): Promise<string | null> {
  const url = p === "google" ? "https://openidconnect.googleapis.com/v1/userinfo" : "https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName";
  const res = await f(url, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" }).catch(() => null);
  if (!res?.ok) return null;
  const j = (await res.json().catch(() => null)) as { email?: string; mail?: string; userPrincipalName?: string } | null;
  const email = (j?.email ?? j?.mail ?? j?.userPrincipalName ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

/** Withdraws the customer's grant at the provider when they disconnect. Best effort. */
export async function revokeAccess(p: Provider, refreshToken: string, f: typeof fetch = fetch): Promise<void> {
  if (p !== "google") return; // Microsoft has no public revoke call for a refresh token; the customer removes the app in their account.
  await f(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: "POST" }).catch(() => undefined);
}
