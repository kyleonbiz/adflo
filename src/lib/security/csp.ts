import { createHash } from "node:crypto";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";
import { gtmId, isPublicPath } from "@/lib/marketing/google-ads";

/**
 * The Content-Security-Policy, sent in REPORT-ONLY mode for now: the browser says what it would have blocked, to
 * /api/csp-report, and blocks nothing. The enforced header in next.config.ts (framing, base, forms, objects) is separate and
 * unchanged. Once a few weeks of reports are quiet, send the same value as `Content-Security-Policy` instead.
 */
export const CSP_REPORT_ONLY_HEADER = "Content-Security-Policy-Report-Only";
export const CSP_ENFORCED_HEADER = "Content-Security-Policy";

/**
 * Which header carries the policy to the browser. Set `CSP_MODE=enforce` in the host's environment to block what the policy
 * disallows; anything else (including unset) keeps report-only. Rolling back is setting it back and redeploying. The
 * policy is the same either way, and violations are reported to /api/csp-report in both modes.
 */
export function cspResponseHeader(mode: string | undefined = process.env.CSP_MODE): string {
  return mode?.trim().toLowerCase() === "enforce" ? CSP_ENFORCED_HEADER : CSP_REPORT_ONLY_HEADER;
}
export const CSP_REPORT_PATH = "/api/csp-report";
export const CSP_ENDPOINT_NAME = "csp-endpoint";

export { wantsCsp } from "./csp-paths";

/** 128 random bits, different on every request. */
export function newNonce(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
}

/** The root layout's one fixed inline script (the theme reset), allowed by its hash so the layout can stay static. */
const THEME_HASH = `'sha256-${createHash("sha256").update(THEME_INIT_SCRIPT).digest("base64")}'`;

/** The database's address as the browser sees it: web requests and the websocket form of it. Empty when it is not a valid address. */
export function supabaseSources(url: string | undefined): { http: string[]; ws: string[] } {
  try {
    if (!url) return { http: [], ws: [] };
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return { http: [], ws: [] };
    return { http: [u.origin], ws: [u.origin.replace(/^http/, "ws")] };
  } catch {
    return { http: [], ws: [] };
  }
}

export function buildCsp({ nonce, dev = false, supabaseUrl, google = true }: { nonce: string; dev?: boolean; supabaseUrl?: string; /** Off on signed-in and private pages, where Google's tags never run. */ google?: boolean }): string {
  const db = supabaseSources(supabaseUrl);
  // Cloudflare Turnstile (the sign-in human check) and Plausible (analytics), each only when switched on by its env var.
  const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? ["https://challenges.cloudflare.com"] : [];
  // Google Tag Manager's measurement calls, only when the container is switched on (it still loads only after the visitor agrees).
  const gtm = google && gtmId() ? ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.g.doubleclick.net", "https://www.google.com"] : [];
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    // Scripts: only ones carrying this request's nonce (Next adds it to its own), what those load ('strict-dynamic'), and the
    // fixed theme script by hash. Injected inline script has none of these and is the thing this stops. 'self' is only the
    // fallback for old browsers that do not know 'strict-dynamic'.
    ["script-src", ["'self'", `'nonce-${nonce}'`, THEME_HASH, "'strict-dynamic'", ...turnstile, ...(dev ? ["'unsafe-eval'"] : [])]],
    // Styles keep 'unsafe-inline': the interface sets style attributes (menus, popovers, charts), which a nonce cannot cover.
    // Style injection is far less dangerous than script injection; revisit once scripts are enforced.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", ...db.http, ...gtm]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", ...db.http, ...db.ws, ...gtm, ...(dev ? ["ws://localhost:*", "ws://127.0.0.1:*"] : [])]],
    ["frame-src", ["'self'", "blob:", ...db.http, ...turnstile]],
    ["media-src", ["'self'", "blob:", ...db.http]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
    ["report-uri", [CSP_REPORT_PATH]],
    ["report-to", [CSP_ENDPOINT_NAME]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

/** A fresh nonce and the policy that carries it, for one request to `path`. */
export function contentSecurityPolicy(path: string, env: { dev?: boolean; supabaseUrl?: string } = { dev: process.env.NODE_ENV === "development", supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL }): { nonce: string; value: string } {
  const nonce = newNonce();
  return { nonce, value: buildCsp({ nonce, google: isPublicPath(path), ...env }) };
}
