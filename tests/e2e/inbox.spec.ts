import { expect, test } from "@playwright/test";

test.describe("inbox", () => {
  test("the preview offers to connect an email and shows an example forwarding address", async ({ page }) => {
    await page.goto("/app/inbox");
    await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("needs a connected workspace");
    await expect(page.getByText("Connect your email")).toBeVisible();
    await page.getByText("Or use a private forwarding address").click();
    await expect(page.getByTestId("inbox-address")).toContainText("@inbox.adflo.pro");
    await expect(page.getByRole("button", { name: "Copy" })).toBeDisabled();
  });

  test("is in the menu under Records", async ({ page }) => {
    await page.goto("/app/overview");
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Inbox" }).click();
    await expect(page).toHaveURL(/\/app\/inbox$/);
  });
});
