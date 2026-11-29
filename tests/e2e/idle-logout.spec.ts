import { expect, test } from "./fixtures";

test.describe("signed out for being away", () => {
  test("the sign-in page explains why", async ({ page }) => {
    await page.goto("/login?reason=idle&next=%2Fapp%2Finvoices");
    await expect(page.getByRole("status")).toContainText("signed out because you were away");
    await expect(page.getByRole("button", { name: /log in/i }).first()).toBeVisible();
  });

  test("an ordinary visit to the sign-in page has no such note", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("signed out because you were away")).toHaveCount(0);
  });

  test("the idle sign-out only goes to our own pages", async ({ request }) => {
    const res = await request.post("/auth/signout", { form: { reason: "idle", from: "https://evil.example/" }, maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers().location).toContain("/login?reason=idle&next=%2Fapp%2Foverview");
    expect(res.headers().location).not.toContain("evil");
  });
});
