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
  const path = request.nextUrl.pathname;
  const csp = wantsCsp(path) ? contentSecurityPolicy() : null;
  if (csp) {
    request.headers.set("x-nonce", csp.nonce);
    request.headers.set(CSP_REPORT_ONLY_HEADER, csp.value);
  }
  const response = needsSession(path) ? await updateSession(request) : NextResponse.next({ request });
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
