import { expect, test } from "@playwright/test";

// These tests start from an empty workspace; the preview opens with the contractor sample for a first-time visitor.
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => { try { window.localStorage.setItem("adflo.sample-opt-out.v1", "1"); } catch { /* storage blocked */ } });
});

// The preview of the Control center (no database) shows the bell from the built-in sample clients and tickets.
test("the Control center has a notifications bell that opens a list with links", async ({ page }) => {
  await page.goto("/control");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await expect(bell).toBeVisible();
  await bell.click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link").first()).toHaveAttribute("href", /\/control\//);
});
