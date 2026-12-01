import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** The AI endpoint is stubbed to fail the way a rejected or expired key, a rate limit or an outage would (503, "ai_unavailable"). */
const say = async (page: Page, message: string) => {
  await page.getByLabel("Message Addy").fill(message);
  await page.getByRole("button", { name: "Send" }).click();
};
const failAi = (page: Page) => page.route("**/api/assistant", (route) =>
  route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "ai_unavailable", message: "The AI model could not answer right now." } }) }));

test.describe("when the AI model is unavailable", () => {
  test("Addy says so, answers by the built-in rules, and keeps the conversation going", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/assistant", (route) => { calls++; return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "ai_unavailable", message: "The AI model could not answer right now." } }) }); });
    await page.goto("/app/assistant");
    const log = page.getByTestId("assistant-log");

    // Something only the AI would take: the rules do not recognise it, so it goes to the AI, which fails.
    await say(page, "which of my vendors has been the most reliable over the last year");
    await expect(log).toContainText("I could not reach the AI model just now, so I used my built-in answers");
    await expect(log).toContainText("which of my vendors has been the most reliable"); // the owner's message stays in the conversation
    await expect(log).not.toContainText("Something went wrong");
    await expect(log).not.toContainText("could not answer right now");

    // The next message tries the AI again, and a request the rules understand still works.
    await say(page, "which of my vendors has been the most reliable over the last year, please");
    await expect.poll(() => calls).toBeGreaterThanOrEqual(2);
    await say(page, "Add call the accountant to my to-do list");
    await expect(log).toContainText('Added "call the accountant" to your to-do list for today.');
  });

  test("simple requests never need the AI, so they work the same when it is down", async ({ page }) => {
    await failAi(page);
    await page.goto("/app/assistant");
    await say(page, "invoice Rivera Plumbing $400 for the gutter repair");
    await expect(page.getByTestId("proposal-card")).toContainText("Rivera Plumbing");
    await expect(page.getByTestId("assistant-log")).not.toContainText("could not reach the AI model");
  });
});
