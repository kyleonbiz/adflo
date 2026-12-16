import { expect, test } from "@playwright/test";

test.describe("inbox", () => {
  test("the preview explains the inbox and shows an example address", async ({ page }) => {
    await page.goto("/app/inbox");
    await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("needs a connected workspace");
    await expect(page.getByTestId("inbox-address")).toContainText("@inbox.adflo.pro");
    await expect(page.getByRole("button", { name: "Copy" })).toBeDisabled();
  });

  test("is in the menu under Records", async ({ page }) => {
    await page.goto("/app/overview");
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Inbox" }).click();
    await expect(page).toHaveURL(/\/app\/inbox$/);
  });
});
