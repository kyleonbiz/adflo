import { expect, test } from "./fixtures";

// The Content-Security-Policy is report-only: it must not block anything, and it must be quiet on the pages people really use.
// The browser fires a "securitypolicyviolation" event for each thing it would have blocked (report-only ones included), so
// a clean page has none. The listener is added before the page's own scripts run.
const WATCH = () => {
  const w = window as unknown as { __csp: string[] };
  w.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) => w.__csp.push(`${e.disposition} ${e.effectiveDirective} ${e.blockedURI.slice(0, 120)}`));
};
// A cold development server reloads a page while it compiles it, which destroys the page context mid-read: read again when that happens.
async function violationsOf(page: import("@playwright/test").Page): Promise<string[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
    } catch (e) {
      if (attempt >= 5 || !/context was destroyed|navigation/i.test(String(e))) throw e;
      await page.waitForLoadState("load");
      await page.waitForTimeout(500);
    }
  }
}
const PAGES = ["/login", "/forgot-password", "/status", "/app/overview", "/app/invoices", "/app/support", "/app/help", "/control"];

test.describe("content security policy (report-only)", () => {
  for (const path of PAGES) {
    test(`${path}: nonce on the scripts, and nothing the policy would block`, async ({ page }) => {
      await page.addInitScript(WATCH);
      // A cold development server compiles each page on first use and reloads while it does; warm it first, then measure.
      await page.request.get(path);
      const response = await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(1500);

      const header = response?.headers()["content-security-policy-report-only"] ?? "";
      const nonce = /'nonce-([^']+)'/.exec(header)?.[1];
      expect(nonce, "the policy carries a nonce").toBeTruthy();
      expect(header).toContain("'strict-dynamic'");
      expect(header).toContain("report-uri /api/csp-report");
      // These pages must NOT send an enforced Content-Security-Policy header: on Vercel it replaces the nonce Next reads from the
      // request, and every script then loses its nonce. Their enforced directives are in a <meta> tag, and framing is blocked by
      // X-Frame-Options. (A local server would not show the problem, which is why this is checked here.)
      expect(response?.headers()["content-security-policy"]).toBeUndefined();
      expect(response?.headers()["x-frame-options"]).toBe("DENY");
      // Next puts this request's nonce on its own scripts (the browser hides the attribute, so ask the server's HTML).
      const html = await (await page.request.get(path)).text();
      // The enforced directives travel in a meta tag (React writes the apostrophes as &#x27;, which the browser reads back as ').
      const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1]?.replaceAll("&#x27;", "'");
      expect(meta).toBe("base-uri 'self'; form-action 'self'; object-src 'none'");
      const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
      const withNonce = scripts.filter((s) => /\bnonce="/.test(s));
      expect(withNonce.length, "the page's scripts carry a nonce").toBeGreaterThan(0);
      const violations = await violationsOf(page);
      expect(violations, violations.join("\n")).toEqual([]);
    });
  }

  test("the check itself works: a load the policy would block is noticed", async ({ page }) => {
    await page.addInitScript(WATCH);
    await page.request.get("/login");
    await page.goto("/login");
    await page.evaluate(() => { const img = new Image(); img.src = "https://csp-probe.invalid/probe.png"; document.body.appendChild(img); });
    await expect.poll(() => violationsOf(page)).toContainEqual(expect.stringMatching(/^report img-src https:\/\/csp-probe\.invalid/));
    // ...and the image was only reported, not blocked by the policy (it fails later only because the host does not exist).
  });

  test("each request gets a different nonce", async ({ request }) => {
    const get = async () => /'nonce-([^']+)'/.exec((await request.get("/login")).headers()["content-security-policy-report-only"] ?? "")?.[1];
    const [a, b] = [await get(), await get()];
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });

  test("static marketing pages stay static, with the enforced header and no per-request policy", async ({ request }) => {
    for (const path of ["/", "/privacy", "/partners"]) {
      const headers = (await request.get(path)).headers();
      expect(headers["content-security-policy-report-only"]).toBeUndefined();
      expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    }
  });

  test("the report endpoint accepts a report quietly and ignores junk", async ({ request }) => {
    const good = await request.post("/api/csp-report", { headers: { "content-type": "application/csp-report" }, data: JSON.stringify({ "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "https://evil.example/x.js?token=secret", "document-uri": "https://www.adflo.pro/invoice/abc123def" } }) });
    expect(good.status()).toBe(204);
    expect(await good.text()).toBe("");
    expect((await request.post("/api/csp-report", { headers: { "content-type": "text/plain" }, data: "nope" })).status()).toBe(204);
    expect((await request.post("/api/csp-report", { headers: { "content-type": "application/csp-report" }, data: "{not json" })).status()).toBe(204);
  });
});
