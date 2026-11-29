import { NextResponse, type NextRequest } from "next/server";
import { canonicalControlUrl } from "@/lib/canonical-host";
import { CSP_ENDPOINT_NAME, CSP_REPORT_ONLY_HEADER, CSP_REPORT_PATH, contentSecurityPolicy, wantsCsp } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/proxy";

/** Pages and APIs that need the signed-in session looked at (refreshed, and gated) on every request. */
export function needsSession(path: string): boolean {
  return path === "/app" || path.startsWith("/app/") || path === "/control" || path.startsWith("/control/")
    || path === "/api/dms" || path.startsWith("/api/dms/") || path === "/api/control" || path.startsWith("/api/control/") || path === "/login" || path === "/signup";
}

export async function proxy(request: NextRequest) {
  // Control center pages always live at the canonical address, whichever address was typed.
  const canonical = canonicalControlUrl(request.nextUrl);
  if (canonical) return NextResponse.redirect(canonical, 308);

  // The Content-Security-Policy, in report-only mode: a fresh nonce for this request goes on the request (Next reads it from
  // there and puts it on its own scripts) and the policy goes on the response (the browser reports what it would block).
  // The request header uses the plain "Content-Security-Policy" name Next documents for this: it only travels from here to
  // Next and is never sent to the browser, which gets the report-only header below. (Vercel did not pass the nonce through
  // when the request header was named "...-Report-Only", so scripts reached the browser without it.)
  const path = request.nextUrl.pathname;
  const csp = wantsCsp(path) ? contentSecurityPolicy() : null;
  if (csp) {
    request.headers.set("x-nonce", csp.nonce);
    request.headers.set("content-security-policy", csp.value);
  }
  // TEMP DIAGNOSTIC (removed right after): what Vercel passes to the handler, by who set it.
  if (path.startsWith("/trial/zz-echo")) {
    request.headers.set("content-security-policy", "default-src 'self'; script-src 'nonce-DIAGREQ'");
    request.headers.set("x-diag-req", "set-on-request");
  }
  const response = needsSession(path) ? await updateSession(request) : NextResponse.next({ request });
  if (path.startsWith("/trial/zz-echo")) {
    response.headers.set("x-diag-resp", "set-on-response");
    if (path.startsWith("/trial/zz-echo2")) response.headers.set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'");
  }
  if (csp) {
    response.headers.set(CSP_REPORT_ONLY_HEADER, csp.value);
    response.headers.set("Reporting-Endpoints", `${CSP_ENDPOINT_NAME}="${CSP_REPORT_PATH}"`);
  }
  return response;
}

export const config = {
  matcher: [
    "/app/:path*", "/control/:path*", "/api/dms/:path*", "/api/control/:path*", "/login", "/signup",
    // Pages that only need the Content-Security-Policy (no session check): public token pages, the password pages, status.
    "/start", "/status", "/forgot-password", "/reset-password", "/agreement/:path*", "/form/:path*", "/invite/:path*", "/invoice/:path*", "/trial/:path*",
  ],
};
