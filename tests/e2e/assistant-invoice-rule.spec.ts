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

  test("a workspace's first invoice with no business name anywhere asks for it on the card, then makes the draft", async ({ page }) => {
    // No earlier invoice, no remembered sender and no business name from setup: the card asks for the name instead of failing.
    await page.goto("/app/assistant");
    await say(page, "Invoice Rivera Plumbing $1,200 for the water heater swap due in 2 weeks");
    const card = page.getByTestId("proposal-card");
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card.getByRole("alert")).toContainText(/business name/i);
    await expect(page.getByTestId("proposal-approved")).toHaveCount(0);

    await page.goto("/app/invoices");
    await expect(page.getByTestId("invoice-card").filter({ hasText: "Rivera Plumbing" })).toHaveCount(0); // nothing saved while it waits for the name

    await page.goto("/app/assistant");
    await say(page, "Invoice Rivera Plumbing $1,200 for the water heater swap due in 2 weeks");
    await page.getByTestId("proposal-card").getByRole("button", { name: "Approve" }).click();
    const field = page.getByLabel("Your business name");
    await expect(field).toBeVisible();
    await field.fill("x");
    await page.getByTestId("proposal-card").getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Enter your business name (at least 2 characters).")).toBeVisible();
    await field.fill("Blue Ridge Roofing");
    await page.getByTestId("proposal-card").getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText(/created as a draft/i);

    await page.goto("/app/invoices");
    const made = page.getByTestId("invoice-card").filter({ hasText: "Rivera Plumbing" });
    await expect(made).toHaveCount(1);
    await expect(made).toContainText("$1,200.00");
  });

  test("a workspace's first invoice uses the details this browser remembered, and Approve makes the draft", async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem("adflo.invoice.sender", JSON.stringify({ fromName: "Blue Ridge Roofing", fromAddress: "1 Main St", fromPhone: "", fromEmail: "office@blueridge.example", paymentMethods: "Check" })); } catch { /* storage unavailable */ }
    });
    await page.goto("/app/assistant");
    await say(page, "Invoice Rivera Plumbing $1,200 for the water heater swap due in 2 weeks");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText(/created as a draft/i);
    await page.goto("/app/invoices");
    const made = page.getByTestId("invoice-card").filter({ hasText: "Rivera Plumbing" });
    await expect(made).toHaveCount(1);
    await expect(made).toContainText("$1,200.00");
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
