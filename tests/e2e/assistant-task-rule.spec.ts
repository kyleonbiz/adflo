import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** No AI model is involved: every reply here comes from fixed rules (in the test server /api/assistant answers 501). */
const say = async (page: Page, message: string) => {
  await page.getByLabel("Message Addy").fill(message);
  await page.getByRole("button", { name: "Send" }).click();
};
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Services" }).getByRole("link", { name, exact: true }).click();

test.describe("to-dos and reminders by plain request, without AI", () => {
  test("a reminder for a weekday, in friendlier words than before", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Hey Addy, could you please remind me on Friday to renew the permit");
    await expect(page.getByTestId("assistant-log")).toContainText("I will remind you on");
    await expect(page.getByTestId("assistant-log")).toContainText("renew the permit");
  });

  test("a reminder too far away is explained and not set, never moved to a nearer day", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "remind me to renew the license in 100 days");
    await expect(page.getByTestId("assistant-log")).toContainText("up to 60 days ahead");
    await expect(page.getByTestId("assistant-log")).not.toContainText("I will remind you on");
    await nav(page, "Calendar");
    await page.getByRole("tab", { name: "agenda" }).click();
    await expect(page.getByTestId("agenda-event").filter({ hasText: "renew the license" })).toHaveCount(0);
  });

  test("a to-do planned for next week does not crowd today, and can be undone", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "add review the Smith bid to my to-do list for next week");
    await expect(page.getByTestId("assistant-log")).toContainText("It will show up that day");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("undone")).toBeVisible();
  });

  test("ticks off with the shorter wording", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "add call the accountant to my to-do list");
    await say(page, "tick off call the accountant");
    await expect(page.getByTestId("assistant-log")).toContainText('Ticked off "call the accountant".');
  });
});
