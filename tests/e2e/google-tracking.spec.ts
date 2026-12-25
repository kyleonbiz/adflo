import { expect, test, type Page } from "@playwright/test";

/** Stands in for Google: records each address the container could see, as the real one does (load, and every history change). */
async function watch(page: Page) {
  const seen: string[] = [];
  await page.exposeFunction("__googleSaw", (href: string) => { seen.push(href); });
  await page.route(/googletagmanager\.com/, (r) => r.fulfill({ contentType: "text/javascript", body: `
    const tell = () => window.__googleSaw(location.href); tell();
    for (const k of ["pushState", "replaceState"]) { const o = history[k]; history[k] = function () { const r = o.apply(this, arguments); tell(); return r; }; }
    addEventListener("popstate", tell);` }));
  return seen;
}
const running = (page: Page) => page.evaluate(() => Boolean((window as unknown as { __adfloGtmLoaded?: boolean }).__adfloGtmLoaded));
const agree = (page: Page) => page.getByRole("button", { name: "Yes, that is fine" }).click();
const privateOnes = (seen: string[]) => seen.filter((u) => /\/(app|control|start)(\/|$|\?)|next=|email=/.test(u));

test.describe("Google runs on public pages only", () => {
  test("signing in, going back and forward never shows it the app", async ({ page }) => {
    const seen = await watch(page);
    await page.goto("/launch");
    await agree(page);
    await page.goto("/login");
    await expect.poll(() => seen.length).toBeGreaterThan(1);
    await page.getByRole("button", { name: /^(Log in|Sign in)$/ }).click();
    await page.waitForURL(/\/app\/overview/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await running(page)).toBe(false);
    await page.goBack();
    await page.waitForURL(/\/launch/);
    await page.goForward();
    await page.waitForURL(/\/app\/overview/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await running(page)).toBe(false);
    expect(privateOnes(seen)).toEqual([]);
  });

  test("a link from a public page into the app leaves it behind, and it still runs on the next public page", async ({ page }) => {
    const seen = await watch(page);
    await page.goto("/login");
    await agree(page);
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect.poll(() => running(page)).toBe(true);
    await page.evaluate(() => { const a = document.createElement("a"); a.href = "/app/people?q=Smith"; a.textContent = "Into the app"; document.body.prepend(a); });
    await page.getByRole("link", { name: "Into the app" }).click();
    await page.waitForURL(/\/app\/people/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await running(page)).toBe(false);
    expect(privateOnes(seen)).toEqual([]);
  });

  test("an earlier yes loads nothing in the app, on a private link, or where the address names someone", async ({ page }) => {
    const seen = await watch(page);
    await page.addInitScript(() => localStorage.setItem("adflo.ads-consent", "granted"));
    for (const path of ["/app/people?q=Smith", "/control", "/agreement/none", "/login?next=%2Fapp%2Fpeople%3Fq%3DSmith", "/signup?email=a%40example.com"]) {
      await page.goto(path);
      await page.waitForTimeout(500);
      expect(await running(page), path).toBe(false);
    }
    expect(seen).toEqual([]);
    await page.goto("/launch");
    await expect.poll(() => running(page)).toBe(true);
  });
});
