import { expect, test } from "@playwright/test";

test.describe("administrative duties", () => {
  test("lists the twelve duties, links to where each is handled, and is in the menu", async ({ page }) => {
    await page.goto("/app/overview");
    await page.getByRole("link", { name: "Admin Duties" }).first().click();
    await expect(page.getByRole("heading", { name: "Administrative Duties", level: 1 })).toBeVisible();
    await expect(page.getByTestId("duty")).toHaveCount(12);
    await expect(page.getByTestId("duties-summary")).toHaveText("8 in AdFlo, 2 partly, 2 outside AdFlo");
    await expect(page.getByText("Outside AdFlo", { exact: true })).toHaveCount(2);
    await page.getByTestId("duty").filter({ hasText: "Order and stock inventory" }).getByRole("link", { name: "Inventory" }).click();
    await expect(page.getByRole("heading", { name: "Inventory", level: 1 })).toBeVisible();
  });
});
