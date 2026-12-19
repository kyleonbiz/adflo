import { expect, test } from "./fixtures";

// Walks every same-origin link the app serves, starting from the public pages, the sample app and the Control center
// preview, and fails on any page that is missing, shows a not-found or error screen, or throws an uncaught error.
// Each page opens in its own browser tab, because some pages redirect as they load and would interrupt the next one.

const seeds = [
  "/", "/login", "/signup", "/launch", "/start", "/terms", "/privacy", "/security", "/partners", "/status",
  "/forgot-password", "/reset-password", "/two-factor", "/unsubscribe", "/terms/subscription-billing",
  "/terms/acceptable-use", "/terms/ai-disclosure", "/terms/data-processing", "/terms/email-consent",
  "/app", "/app/overview", "/app/calendar", "/app/vendors", "/app/invoices", "/app/licenses", "/app/forms",
  "/app/contacts", "/app/projects", "/app/people", "/app/equipment", "/app/reporting", "/app/setup", "/app/help", "/app/billing",
  "/app/support", "/app/activity", "/app/assistant", "/app/file-reset",
  "/control", "/control/clients", "/control/billing", "/control/support", "/control/plans", "/control/team",
  "/control/sales", "/control/industries", "/control/audit", "/control/monitoring", "/control/security",
  "/control/agreements", "/control/onboarding", "/control/login", "/control/verify",
];

// Answers the app gives on purpose when a feature is not switched on in preview (no Stripe, no signed-in workspace).
const expectedFailures = [/\/api\/billing$/, /\/api\/usage$/];

const notFoundOrError = /This page could not be found|Application error|Unhandled Runtime Error|Something went wrong/i;

test.describe("internal links", () => {
  test.setTimeout(20 * 60_000);

  test("every internal page loads without a broken link or uncaught error", async ({ context, baseURL }) => {
    const origin = new URL(baseURL ?? "http://localhost:3101").origin;
    const queue = [...seeds];
    const seen = new Set(seeds);
    const problems: string[] = [];
    let visited = 0;

    while (queue.length) {
      const path = queue.shift()!;
      // Files such as images are checked with a plain request: opening them in a tab is not a page load.
      if (/\.[a-z0-9]{2,5}$/i.test(path.split("?")[0])) {
        const res = await context.request.get(origin + path).catch(() => null);
        visited++;
        if (!res) problems.push(`${path}: request failed`);
        else if (res.status() >= 400) problems.push(`${path}: HTTP ${res.status()}`);
        continue;
      }
      const page = await context.newPage();
      const pageErrors: string[] = [];
      const badRequests = new Set<string>();
      page.on("pageerror", (e) => pageErrors.push(e.message.split("\n")[0]));
      page.on("response", (r) => {
        const url = new URL(r.url());
        if (url.origin === origin && r.status() >= 400 && !expectedFailures.some((re) => re.test(url.pathname))) {
          badRequests.add(`${r.status()} ${url.pathname}`);
        }
      });

      try {
        const response = await page.goto(path, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch((e: Error) => {
          problems.push(`${path}: navigation failed (${e.message.split("\n")[0]})`);
          return null;
        });
        if (response) {
          visited++;
          await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
          // Some pages redirect after they load (for example /app to /app/overview); links resolve against where the page ended up.
          const landed = new URL(page.url());
          const current = landed.pathname + landed.search;

          if (response.status() >= 400) problems.push(`${path}: HTTP ${response.status()}`);
          const body = (await page.locator("body").innerText({ timeout: 5_000 }).catch(() => "")).slice(0, 20_000);
          const shown = body.match(notFoundOrError);
          if (shown) problems.push(`${path}: shows "${shown[0]}"`);
          for (const err of pageErrors) problems.push(`${path}: uncaught error: ${err}`);
          for (const req of badRequests) problems.push(`${path}: failed request ${req}`);

          const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") ?? "")).catch(() => [] as string[]);
          for (const href of hrefs) {
            let url: URL;
            try { url = new URL(href, origin + current); } catch { continue; }
            if (url.origin !== origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname.includes("[")) continue;
            const next = url.pathname + url.search;
            if (!seen.has(next)) { seen.add(next); queue.push(next); }
          }
        }
      } finally {
        await page.close();
      }
    }

    expect(problems, `broken links or errors (${visited} pages visited)`).toEqual([]);
    expect(visited, "pages visited").toBeGreaterThanOrEqual(seeds.length);
  });
});
