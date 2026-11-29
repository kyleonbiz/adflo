import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * No AI model is involved here: in the test server /api/assistant answers 501, so every reply below comes from fixed rules.
 * "Add Pat Rivera as a lead, pat@..." becomes the same Approve card the AI makes, and nothing is saved until Approve.
 */
const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};

test.describe("contacts and vendors by plain request, without AI", () => {
  test("a contact: card first, saved only on Approve, then in Contacts", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Add Pat Rivera as a lead, pat@rivera.example, at Rivera Plumbing");
    const card = page.getByTestId("proposal-card");
    await expect(card).toContainText("Pat Rivera");
    await expect(card).toContainText("pat@rivera.example");
    await expect(card).toContainText("Rivera Plumbing");

    await page.goto("/app/contacts");
    await expect(page.getByTestId("contact-row").filter({ hasText: "Pat Rivera" })).toHaveCount(0);

    await page.goto("/app/assistant");
    await say(page, "Add Pat Rivera as a lead, pat@rivera.example, at Rivera Plumbing");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText("Pat Rivera added to Contacts");

    await page.goto("/app/contacts");
    await expect(page.getByTestId("contact-row").filter({ hasText: "Pat Rivera" })).toHaveCount(1);
  });

  test("a vendor: card first, saved only on Approve, then in Vendors", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Add Ridgeline Lumber as a vendor, contact Dana Cole, dana@ridgeline.example, category Supplies");
    await expect(page.getByTestId("proposal-card")).toContainText("Ridgeline Lumber");

    await page.goto("/app/vendors");
    await expect(page.getByTestId("vendor-card").filter({ hasText: "Ridgeline Lumber" })).toHaveCount(0);

    await page.goto("/app/assistant");
    await say(page, "Add Ridgeline Lumber as a vendor, contact Dana Cole, dana@ridgeline.example, category Supplies");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText("Ridgeline Lumber added to Vendors");

    await page.goto("/app/vendors");
    await expect(page.getByTestId("vendor-card").filter({ hasText: "Ridgeline Lumber" })).toHaveCount(1);
  });

  test("asks for what is missing, and a name with a sentence in it is left alone", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "add a vendor named Ridgeline Lumber");
    await expect(page.getByTestId("assistant-log")).toContainText("needs an email address");
    await expect(page.getByTestId("proposal-card")).toHaveCount(0);
    await page.getByRole("link", { name: "Open the vendor form" }).click();
    await expect(page.getByRole("dialog").getByLabel("Vendor name")).toHaveValue("Ridgeline Lumber"); // the form opens with what was understood
  });
});
