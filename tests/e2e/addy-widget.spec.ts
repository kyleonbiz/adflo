import { expect, test } from "./fixtures";

const nav = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "Services" });

test.describe("Addy chat in the corner", () => {
  test("a button sits in the bottom-left corner of every page and opens a chat panel over the page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/app/overview");
    const launcher = page.getByTestId("addy-launcher");
    await expect(launcher).toBeVisible();
    const box = (await launcher.boundingBox())!;
    expect(box.x).toBeLessThan(80); // left
    expect(box.y + box.height).toBeGreaterThan(800 - 40); // bottom
    await expect(page.getByTestId("addy-panel")).toHaveCount(0); // built only when first opened

    await launcher.click();
    const panel = page.getByTestId("addy-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("I am Addy, your administrative assistant");
    await expect(page.getByLabel("Message Addy")).toBeFocused();
    const p = (await panel.boundingBox())!;
    expect(p.x).toBeLessThan(40);
    expect(p.y + p.height).toBeLessThanOrEqual(800);

    // Escape closes it and puts focus back on the button.
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(launcher).toBeFocused();
  });

  test("the conversation is kept when you close the chat and when you move to another page", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill({ status: 501, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "not_in_plan", message: "x" } }) }));
    await page.goto("/app/overview");
    await page.getByTestId("addy-launcher").click();
    await page.getByLabel("Message Addy").fill("Add call the accountant to my to-do list");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByTestId("assistant-log")).toContainText('Added "call the accountant"');

    await page.getByTestId("addy-launcher").click(); // closes
    await expect(page.getByTestId("addy-panel")).toBeHidden();
    await nav(page).getByRole("link", { name: "Invoices", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/invoices/);
    await page.getByTestId("addy-launcher").click();
    await expect(page.getByTestId("assistant-log")).toContainText('Added "call the accountant"');
  });

  test("it is not drawn on Addy's own page, which has the same chat full size", async ({ page }) => {
    await page.goto("/app/assistant");
    await expect(page.getByRole("heading", { level: 1, name: "Addy" })).toBeVisible();
    await expect(page.getByTestId("addy-launcher")).toHaveCount(0);
  });

  test("another part of the app can open it with a message ready, without sending it", async ({ page }) => {
    await page.goto("/app/supplies");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByTestId("addy-panel")).toBeVisible();
    await expect(page.getByLabel("Message Addy")).toHaveValue("What inventory is running low?");
  });

  test("on a phone the chat fits the screen with no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto("/app/overview");
    await page.getByTestId("addy-launcher").click();
    const p = (await page.getByTestId("addy-panel").boundingBox())!;
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width).toBeLessThanOrEqual(390);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
