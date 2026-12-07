import { expect, test } from "./fixtures";

test.describe("unsubscribe page", () => {
  test("a link without a valid token says so and changes nothing", async ({ page }) => {
    await page.goto("/unsubscribe?e=owner%40example.com&t=not-a-real-token");
    await expect(page.getByRole("heading", { level: 1, name: "This link is not valid" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Unsubscribe" })).toHaveCount(0);
  });

  test("the page is not indexed by search engines", async ({ page }) => {
    await page.goto("/unsubscribe");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
