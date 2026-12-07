import { expect, test } from "./fixtures";

test.describe("launch list", () => {
  test("the launch page asks for an email and consent, and says the list is not on yet when mail is not set up", async ({ page }) => {
    await page.goto("/launch");
    await expect(page.getByRole("heading", { level: 1, name: "Get your free trial the day AdFlo opens." })).toBeVisible();
    const form = page.getByRole("form", { name: "Join the launch list" });
    await expect(form.getByRole("button", { name: "Get my free trial at launch" })).toBeVisible();

    await form.getByLabel("Work email").fill("owner@example.com");
    await form.getByRole("button", { name: "Get my free trial at launch" }).click(); // consent box is required by the browser
    await expect(form.getByLabel(/Send me the launch email/)).toBeFocused();
    await form.getByLabel(/Send me the launch email/).check();
    await form.getByRole("button", { name: "Get my free trial at launch" }).click();
    // The dev server has no SMTP settings, so the server says so in words the visitor can follow.
    await expect(page.getByRole("status")).toContainText("not switched on yet");
  });
});
