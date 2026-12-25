import { expect, test } from "@playwright/test";

const cookies = "Advertising cookies";

test.describe("public pages: nothing blocks the way in", () => {
  for (const [device, size] of [["desktop", { width: 1366, height: 768 }], ["phone", { width: 390, height: 700 }]] as const) {
    test(`the cookie question never keeps sign-up or log-in from being used on ${device}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/signup");
      await expect(page.getByRole("region", { name: cookies })).toBeVisible();
      await page.getByRole("checkbox").first().check();
      await page.getByRole("link", { name: /^(Log in|Sign in)$/ }).click();
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("region", { name: cookies })).toBeVisible();
      await page.getByRole("link", { name: "Create an account" }).click();
      await expect(page).toHaveURL(/\/signup$/);
    });
  }

  test("the cookie question is not shown over the app, the Control center or a client's link", async ({ page }) => {
    for (const path of ["/app/invoices", "/control", "/agreement/none"]) {
      await page.goto(path);
      await page.waitForLoadState("load");
      await page.waitForTimeout(500);
      await expect(page.getByRole("region", { name: cookies })).toHaveCount(0);
    }
  });

  test("an address that does not exist offers a way back", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res?.status()).toBe(404);
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
