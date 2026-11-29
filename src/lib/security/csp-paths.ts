// No imports here on purpose: next.config.ts loads this file before the app's path aliases exist.

/** The directives every page enforces: they need no per-request values. (Framing is also blocked by X-Frame-Options.) */
export const ENFORCED_CSP = "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

/** The same directives without frame-ancestors, for a <meta> tag: browsers ignore frame-ancestors in a meta policy. */
export const ENFORCED_CSP_META = "base-uri 'self'; form-action 'self'; object-src 'none'";

/** Pages that are rendered for each request, so Next can put a fresh nonce on their scripts. Static pages cannot carry one. */
const EXACT = ["login", "signup", "start", "status", "forgot-password", "reset-password"] as const;
const SEGMENTS = ["app", "control"] as const; // the page itself and everything under it
const UNDER = ["agreement", "form", "invite", "invoice", "trial"] as const; // only what is under it

export function wantsCsp(path: string): boolean {
  if (path.startsWith("/") && (EXACT as readonly string[]).includes(path.slice(1))) return true;
  if (SEGMENTS.some((s) => path === `/${s}` || path.startsWith(`/${s}/`))) return true;
  return UNDER.some((s) => path.startsWith(`/${s}/`));
}

/**
 * The pages that are NOT handled by the proxy's policy, as a pattern for next.config.ts's header `source`.
 *
 * Why this exists: on Vercel, a Content-Security-Policy *response* header set before the page renders (by the config or
 * the proxy) replaces the request header Next reads the nonce from, so every script reaches the browser without one.
 * The per-request pages therefore must not get an enforced CSP response header; their enforced directives travel in a
 * <meta> tag instead (see the root layout), and everything else keeps the header.
 */
export const UNCOVERED_PATTERN = `(?!(?:${EXACT.join("|")})$|(?:${SEGMENTS.join("|")})(?:/.*)?$|(?:${UNDER.join("|")})/).*`;
export const UNCOVERED_SOURCE = `/(${UNCOVERED_PATTERN})`;
