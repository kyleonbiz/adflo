import { expect, test } from "./fixtures";

// AdFlo can be added to a phone's home screen. These checks make sure the files that make that work are served, and that the
// service worker is registered without caching anything (the installability check needs a fetch handler, nothing more).

test("the web app manifest and its icons are served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest.name).toBe("AdFlo");
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/app");
  for (const icon of manifest.icons as { src: string }[]) {
    expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  }
});

test("the home screen icon and iOS web app tags are in the page", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/apple-touch-icon.png");
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
});

test("the service worker is served from the site root and has no cache", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toContain('addEventListener("fetch"');
  expect(body).not.toMatch(/caches\./);
});
