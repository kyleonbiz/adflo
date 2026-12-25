import { createHash } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { getScriptNonceFromHeader } from "next/dist/server/app-render/get-script-nonce-from-header";
import { buildCsp, contentSecurityPolicy, cspResponseHeader, newNonce, supabaseSources, wantsCsp } from "@/lib/security/csp";
import { ENFORCED_CSP, ENFORCED_CSP_META, UNCOVERED_PATTERN, UNCOVERED_SOURCE } from "@/lib/security/csp-paths";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `))?.split(" ").slice(1) ?? [];

describe("wantsCsp", () => {
  it("covers the pages that are rendered per request", () => {
    for (const p of ["/login", "/signup", "/start", "/status", "/forgot-password", "/reset-password", "/app", "/app/overview", "/control", "/control/support/x", "/invoice/abc", "/agreement/abc", "/form/abc", "/invite/abc", "/trial/welcome"]) expect(wantsCsp(p), p).toBe(true);
  });
  it("leaves static pages, assets and APIs alone", () => {
    for (const p of ["/", "/privacy", "/partners", "/api/dms/bootstrap", "/api/csp-report", "/_next/static/x.js", "/application", "/appx", "/login/x", "/invoice"]) expect(wantsCsp(p), p).toBe(false);
  });
});

describe("nonce", () => {
  it("is random per call, long enough, and in the form Next recognises", () => {
    const seen = new Set(Array.from({ length: 200 }, () => newNonce()));
    expect(seen.size).toBe(200);
    for (const n of seen) expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
  it("is found by Next in our policy, so Next puts it on its own scripts", () => {
    const { nonce, value } = contentSecurityPolicy("/login", { dev: false, supabaseUrl: "https://abc.supabase.co" });
    expect(getScriptNonceFromHeader(value)).toBe(nonce);
  });
});

describe("buildCsp", () => {
  const saved = process.env.NEXT_PUBLIC_GTM_ID;
  process.env.NEXT_PUBLIC_GTM_ID = "off"; // read while the constants below are built
  afterAll(() => { if (saved === undefined) delete process.env.NEXT_PUBLIC_GTM_ID; else process.env.NEXT_PUBLIC_GTM_ID = saved; });
  it("lets Google's measurement calls out only when the tag manager is on", () => {
    expect(directive(buildCsp({ nonce: "n" }), "connect-src").join(" ")).not.toContain("googletagmanager");
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "GTM-KFCJ5P8V");
    expect(directive(buildCsp({ nonce: "n" }), "connect-src")).toContain("https://www.googletagmanager.com");
    for (const path of ["/app/overview", "/control", "/agreement/abc"]) expect(contentSecurityPolicy(path).value).not.toContain("google");
    expect(contentSecurityPolicy("/signup").value).toContain("googletagmanager");
    vi.unstubAllEnvs();
  });
  const prod = buildCsp({ nonce: "NONCE123456789012345a==", dev: false, supabaseUrl: "https://abc.supabase.co" });

  it("allows scripts only by nonce, hash and what those load", () => {
    const s = directive(prod, "script-src");
    expect(s).toContain("'nonce-NONCE123456789012345a=='");
    expect(s).toContain("'strict-dynamic'");
    expect(s).not.toContain("'unsafe-inline'");
    expect(s).not.toContain("'unsafe-eval'");
    expect(s.filter((x) => x.includes("*") || /^https?:/.test(x))).toEqual([]);
  });
  it("allows the layout's fixed inline script by its exact hash", () => {
    const hash = `'sha256-${createHash("sha256").update(THEME_INIT_SCRIPT).digest("base64")}'`;
    expect(directive(prod, "script-src")).toContain(hash);
  });
  it("keeps the strict directives", () => {
    expect(directive(prod, "object-src")).toEqual(["'none'"]);
    expect(directive(prod, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(prod, "base-uri")).toEqual(["'self'"]);
    expect(directive(prod, "form-action")).toEqual(["'self'"]);
    expect(directive(prod, "default-src")).toEqual(["'self'"]);
  });
  it("lets the app talk to its own database and show its files, and nobody else", () => {
    expect(directive(prod, "connect-src")).toEqual(["'self'", "https://abc.supabase.co", "wss://abc.supabase.co"]);
    expect(directive(prod, "img-src")).toEqual(["'self'", "data:", "blob:", "https://abc.supabase.co"]);
    expect(directive(prod, "frame-src")).toEqual(["'self'", "blob:", "https://abc.supabase.co"]);
    expect(prod).not.toMatch(/\*/);
  });
  it("reports to our endpoint", () => {
    expect(directive(prod, "report-uri")).toEqual(["/api/csp-report"]);
    expect(directive(prod, "report-to")).toEqual(["csp-endpoint"]);
  });
  it("only development gets eval and local websockets", () => {
    const dev = buildCsp({ nonce: "n", dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws://localhost:*");
    expect(prod).not.toContain("localhost");
  });
  it("without a database address it adds no extra hosts", () => {
    expect(directive(buildCsp({ nonce: "n" }), "connect-src")).toEqual(["'self'"]);
  });
  it("a different nonce gives a different policy", () => {
    expect(buildCsp({ nonce: "a" })).not.toBe(buildCsp({ nonce: "b" }));
  });
});

describe("supabaseSources", () => {
  it("gives the web and websocket forms", () => {
    expect(supabaseSources("https://abc.supabase.co/rest/v1?x=1")).toEqual({ http: ["https://abc.supabase.co"], ws: ["wss://abc.supabase.co"] });
    expect(supabaseSources("http://127.0.0.1:54321")).toEqual({ http: ["http://127.0.0.1:54321"], ws: ["ws://127.0.0.1:54321"] });
  });
  it("ignores anything that is not a web address", () => {
    for (const bad of [undefined, "", "not a url", "javascript:alert(1)", "ftp://x.test", "https://a.test; script-src *"]) {
      const r = supabaseSources(bad);
      expect(r.http.join(" ")).not.toMatch(/[; ]/);
      if (bad !== "https://a.test; script-src *") expect(r).toEqual({ http: [], ws: [] });
    }
  });
});

describe("which pages get the enforced CSP header", () => {
  // next.config.ts sends the enforced header on exactly the pages the proxy does NOT give a per-request policy. On Vercel, an
  // enforced CSP response header on a per-request page replaces the nonce Next needs, so the two sets must never overlap.
  const gets = (path: string) => new RegExp(`^/(${UNCOVERED_PATTERN})$`).test(path);
  const PATHS = ["/", "/privacy", "/partners", "/robots.txt", "/sitemap.xml", "/icon.png", "/opengraph-image", "/_next/static/chunks/a.js", "/api/status", "/api/csp-report", "/api/dms/documents", "/auth/signout", "/share/abc", "/application", "/applications/x", "/appx", "/controls", "/loginx", "/login-help", "/startup", "/statuses", "/invoice", "/forms", "/trial", "/trials/x",
    "/login", "/signup", "/start", "/status", "/forgot-password", "/reset-password", "/app", "/app/overview", "/app/support/123", "/control", "/control/login", "/control/support/9", "/agreement/t", "/form/t", "/invite/t", "/invoice/t", "/trial/welcome", "/trial/continue"];
  it("is exactly the pages without a per-request policy, for every page and edge case", () => {
    for (const p of PATHS) expect(gets(p), p).toBe(!wantsCsp(p));
  });
  it("never overlaps: no page has both the header and the proxy's nonce policy", () => {
    for (const p of PATHS) expect(gets(p) && wantsCsp(p), p).toBe(false);
  });
  it("is a pattern the Next config can use as a source", () => {
    expect(UNCOVERED_SOURCE).toBe(`/(${UNCOVERED_PATTERN})`);
    expect(UNCOVERED_PATTERN).not.toMatch(/\((?!\?)/); // only non-capturing groups inside, which path-to-regexp requires
  });
  it("the meta tag enforces the same directives the header does, minus the one a meta tag cannot carry", () => {
    expect(ENFORCED_CSP).toBe("frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    expect(ENFORCED_CSP_META).toBe(ENFORCED_CSP.replace("frame-ancestors 'none'; ", ""));
    expect(ENFORCED_CSP_META).not.toContain("frame-ancestors");
  });
});

describe("cspResponseHeader", () => {
  it("stays report-only unless CSP_MODE is enforce", () => {
    for (const m of [undefined, "", "report-only", "off", "true"]) expect(cspResponseHeader(m), String(m)).toBe("Content-Security-Policy-Report-Only");
  });
  it("enforces for CSP_MODE=enforce, ignoring case and spaces", () => {
    for (const m of ["enforce", " Enforce ", "ENFORCE"]) expect(cspResponseHeader(m), m).toBe("Content-Security-Policy");
  });
});
