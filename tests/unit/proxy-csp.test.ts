import { describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const sessions: string[] = [];
vi.mock("@/lib/supabase/proxy", () => ({ updateSession: async (req: NextRequest) => { sessions.push(req.nextUrl.pathname); return NextResponse.next({ request: req }); } }));
import { config, needsSession, proxy } from "@/proxy";

const run = async (path: string) => {
  const req = new NextRequest(`https://www.adflo.pro${path}`);
  const res = await proxy(req);
  return { req, res };
};

describe("proxy: content security policy (report-only)", () => {
  it("puts the policy on the response and the same nonce on the request, for per-request pages", async () => {
    for (const path of ["/login", "/app/overview", "/control/support", "/invoice/abc", "/status", "/forgot-password"]) {
      const { req, res } = await run(path);
      const header = res.headers.get("content-security-policy-report-only") ?? "";
      const nonce = /'nonce-([^']+)'/.exec(header)?.[1];
      expect(nonce, path).toBeTruthy();
      expect(req.headers.get("x-nonce"), path).toBe(nonce);
      // Next finds the nonce in the request's plain CSP header (it never reaches the browser; see the proxy).
      expect(req.headers.get("content-security-policy"), path).toBe(header);
      expect(res.headers.get("reporting-endpoints"), path).toBe('csp-endpoint="/api/csp-report"');
      // Report-only: the browser must never be sent the policy as an enforced header.
      expect(res.headers.get("content-security-policy"), path).toBeNull();
    }
  });
  it("uses a new nonce for every request", async () => {
    const a = (await run("/login")).res.headers.get("content-security-policy-report-only");
    const b = (await run("/login")).res.headers.get("content-security-policy-report-only");
    expect(a).not.toBe(b);
  });
  it("does not touch APIs", async () => {
    const { res } = await run("/api/dms/bootstrap");
    expect(res.headers.get("content-security-policy-report-only")).toBeNull();
    expect(res.headers.get("reporting-endpoints")).toBeNull();
  });
  it("still checks the session exactly where it did before, and not on the public pages", async () => {
    sessions.length = 0;
    for (const p of ["/login", "/signup", "/app", "/app/x", "/control", "/control/x", "/api/dms/documents", "/api/control/clients"]) await run(p);
    expect(sessions).toEqual(["/login", "/signup", "/app", "/app/x", "/control", "/control/x", "/api/dms/documents", "/api/control/clients"]);
    sessions.length = 0;
    for (const p of ["/status", "/invoice/abc", "/agreement/abc", "/forgot-password", "/trial/welcome", "/start"]) await run(p);
    expect(sessions).toEqual([]);
    expect(needsSession("/applications")).toBe(false);
    expect(needsSession("/app")).toBe(true);
  });
  it("is only asked about the pages it handles", () => {
    expect(config.matcher).toEqual(expect.arrayContaining(["/login", "/app/:path*", "/invoice/:path*", "/status", "/reset-password"]));
    expect(config.matcher.join(" ")).not.toMatch(/privacy|partners|^\/$/);
  });
});
