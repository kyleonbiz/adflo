import { expect, test } from "./fixtures";

/**
 * No AI model is involved here: in the test server /api/assistant answers 501, so every reply below comes from fixed rules.
 * "Invoice Acme $1,200 due Friday" becomes the same Approve card the AI makes, and nothing is saved until Approve.
 */
test.describe("invoice by plain request, without AI", () => {
  const say = async (page: import("@playwright/test").Page, text: string) => {
    await page.getByLabel("Message Addy").fill(text);
    await page.getByRole("button", { name: "Send" }).click();
  };

  test("turns a sentence into a card, and saves nothing", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Hey Addy, create an invoice for Rivera Plumbing for $1,200 for the water heater swap, due in 2 weeks");
    const card = page.getByTestId("proposal-card");
    await expect(card).toContainText("Rivera Plumbing");
    await expect(card).toContainText("$1,200.00");
    await expect(card).toContainText("water heater swap");

    await page.goto("/app/invoices");
    await expect(page.getByTestId("invoice-card").filter({ hasText: "Rivera Plumbing" })).toHaveCount(0);
  });

  test("approving in a workspace with no saved invoice yet explains what to do and still saves nothing", async ({ page }) => {
    // A proposal copies the business details (From) from the last saved invoice. The very first invoice has none to copy,
    // so the card says to use Edit. Approving with an earlier invoice is covered in tests/unit/assistant-invoice-rule.test.ts.
    await page.goto("/app/assistant");
    await say(page, "Invoice Rivera Plumbing $1,200 for the water heater swap due in 2 weeks");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-card").getByRole("alert")).toContainText(/Use Edit/i);
    await expect(page.getByTestId("proposal-approved")).toHaveCount(0);
    await page.goto("/app/invoices");
    await expect(page.getByTestId("invoice-card").filter({ hasText: "Rivera Plumbing" })).toHaveCount(0);
  });

  test("asks for what is missing instead of guessing, and offers the form with the rest filled in", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "create an invoice for Rivera Plumbing");
    await expect(page.getByTestId("assistant-log")).toContainText("How much is it for?");
    await expect(page.getByTestId("proposal-card")).toHaveCount(0);
    await page.getByRole("link", { name: "Open the invoice form" }).click();
    await expect(page.getByRole("dialog").getByLabel("Client", { exact: true })).toHaveValue("Rivera Plumbing"); // the form opens with what was understood
  });

  test("a plain 'new invoice' still just opens the blank form", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "new invoice");
    await expect(page.getByTestId("proposal-card")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Open a draft invoice|Open .*invoice/i })).toBeVisible();
  });
});
