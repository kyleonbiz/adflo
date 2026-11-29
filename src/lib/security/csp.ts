import { createHash } from "node:crypto";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";

/**
 * The Content-Security-Policy, sent in REPORT-ONLY mode for now: the browser says what it would have blocked, to
 * /api/csp-report, and blocks nothing. The enforced header in next.config.ts (framing, base, forms, objects) is separate and
 * unchanged. Once a few weeks of reports are quiet, send the same value as `Content-Security-Policy` instead.
 */
export const CSP_REPORT_ONLY_HEADER = "Content-Security-Policy-Report-Only";
export const CSP_REPORT_PATH = "/api/csp-report";
export const CSP_ENDPOINT_NAME = "csp-endpoint";

/** Pages that are rendered for each request, so Next can put a fresh nonce on its scripts. Static pages cannot carry one. */
const EXACT = new Set(["/login", "/signup", "/start", "/status", "/forgot-password", "/reset-password"]);
const PREFIXES = ["/app", "/control", "/agreement/", "/form/", "/invite/", "/invoice/", "/trial/"];
export function wantsCsp(path: string): boolean {
  if (EXACT.has(path)) return true;
  return PREFIXES.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));
}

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

export function buildCsp({ nonce, dev = false, supabaseUrl }: { nonce: string; dev?: boolean; supabaseUrl?: string }): string {
  const db = supabaseSources(supabaseUrl);
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    // Scripts: only ones carrying this request's nonce (Next adds it to its own), what those load ('strict-dynamic'), and the
    // fixed theme script by hash. Injected inline script has none of these and is the thing this stops. 'self' is only the
    // fallback for old browsers that do not know 'strict-dynamic'.
    ["script-src", ["'self'", `'nonce-${nonce}'`, THEME_HASH, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])]],
    // Styles keep 'unsafe-inline': the interface sets style attributes (menus, popovers, charts), which a nonce cannot cover.
    // Style injection is far less dangerous than script injection; revisit once scripts are enforced.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", ...db.http]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", ...db.http, ...db.ws, ...(dev ? ["ws://localhost:*", "ws://127.0.0.1:*"] : [])]],
    ["frame-src", ["'self'", "blob:", ...db.http]],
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

/** A fresh nonce and the policy that carries it, for one request. */
export function contentSecurityPolicy(env: { dev?: boolean; supabaseUrl?: string } = { dev: process.env.NODE_ENV === "development", supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL }): { nonce: string; value: string } {
  const nonce = newNonce();
  return { nonce, value: buildCsp({ nonce, ...env }) };
}
