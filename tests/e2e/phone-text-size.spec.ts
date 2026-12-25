import { expect, test } from "@playwright/test";

const rootSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
const ROUTES = ["overview", "inbox", "people", "licenses", "equipment", "supplies", "invoices", "expenses", "contacts", "vendors", "projects", "forms", "calendar", "duties", "reporting", "activity", "assistant", "help", "billing", "support", "setup"];

test.describe("text size on a phone", () => {
  test("is full size on a phone, smaller on a desktop, and a picked size wins", async ({ page }) => {
    await page.goto("/app/overview");
    expect(await page.evaluate(rootSize)).toBeCloseTo(12.32, 1);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(rootSize)).toBe(16);
    await page.evaluate(() => localStorage.setItem("adflo.ui-size", "88"));
    await page.reload();
    expect(await page.evaluate(rootSize)).toBeCloseTo(14.08, 1);
  });

  for (const width of [360, 390]) {
    test(`no page scrolls sideways on a ${width}px phone`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height: 800 });
      const wide: string[] = [];
      for (const r of ["/app", ...ROUTES.map((x) => `/app/${x}`), "/app/contacts/demo-c-5", "/app/vendors/demo-v-1", "/control", "/control/clients", "/control/support"]) {
        await page.goto(r);
        await page.waitForLoadState("networkidle");
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) wide.push(`${r} by ${over}px`);
      }
      expect(wide).toEqual([]);
    });
  }
});
