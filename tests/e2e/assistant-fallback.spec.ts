import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
const reply = (data: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data }) });

test.describe("Addy talks to the AI model first", () => {
  test("every message goes to the model, which can add a to-do straight away with an Undo", async ({ page }) => {
    const asked: string[] = [];
    await page.route("**/api/assistant", (route) => { asked.push((route.request().postDataJSON() as { messages: { content: string }[] }).messages.at(-1)!.content); return route.fulfill(reply({ text: "Done, I added Call Chris to your list.", links: [], proposals: [], actions: [{ kind: "todo", title: "Call Chris" }] })); });
    await page.goto("/app/assistant");
    // Wording the old fixed rules would never have understood.
    await say(page, "hey could you jot down that I need to ring chris sometime");
    const log = page.getByTestId("assistant-log");
    await expect(log).toContainText("Done, I added Call Chris to your list.");
    expect(asked).toEqual(["hey could you jot down that I need to ring chris sometime"]);
    await page.goto("/app/overview");
    await expect(page.getByText("Call Chris").first()).toBeVisible();
  });

  test("the to-do the model added can be undone from the chat", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill(reply({ text: "Added.", links: [], proposals: [], actions: [{ kind: "todo", title: "Order toner" }] })));
    await page.goto("/app/assistant");
    await say(page, "put order toner on my list");
    await page.getByTestId("assistant-log").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("undone")).toBeVisible();
    await page.goto("/app/overview");
    await expect(page.getByText("Order toner")).toHaveCount(0);
  });

  test("with the AI model switched off for the plan, the built-in rules still read it, even with the month misspelled", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill({ status: 501, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "not_in_plan", message: "x" } }) }));
    await page.goto("/app/assistant");
    await say(page, 'Add "Call Chris" as a task on decemeber 12th');
    await expect(page.getByTestId("assistant-log")).toContainText("Call Chris");
    await expect(page.getByTestId("assistant-log")).not.toContainText("could not answer");
    await expect(page.getByTestId("assistant-mode")).toContainText("built-in rules");
  });

  test("when the model is unavailable the page says so and answers with its rules instead of a dead end, then tries the model again next time", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/assistant", (route) => { calls++; return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "ai_unavailable", message: "The AI model could not answer right now." } }) }); });
    await page.goto("/app/assistant");
    await say(page, 'Add "Call Chris" as a task on decemeber 12th');
    const log = page.getByTestId("assistant-log");
    await expect(log).toContainText("I could not reach the AI model just now");
    await expect(log).toContainText("Call Chris");
    await expect(log).not.toContainText("could not answer right now");
    await say(page, "remind me to call the bank tomorrow");
    await expect(log).toContainText("bank");
    expect(calls).toBe(2);
  });

  test("something only the AI would take gets the notice and keeps the owner's message, and simple requests still work", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "ai_unavailable", message: "The AI model could not answer right now." } }) }));
    await page.goto("/app/assistant");
    const log = page.getByTestId("assistant-log");
    await say(page, "which of my vendors has been the most reliable over the last year");
    await expect(log).toContainText("I could not reach the AI model just now, so I am using my built-in answers");
    await expect(log.getByText("which of my vendors has been the most reliable")).toHaveCount(1);
    await expect(log).not.toContainText("Something went wrong");
    await expect(page.getByTestId("assistant-mode")).toContainText("unavailable right now");
    await say(page, "invoice Rivera Plumbing $400 for the gutter repair");
    await expect(page.getByTestId("proposal-card")).toContainText("Rivera Plumbing");
    // The notice is said once, not after every reply, and it comes before the answer.
    await expect(log.getByText("I could not reach the AI model just now")).toHaveCount(1);
  });

  test("when today's actions are used up the page shows the server's message once, answers with its rules, and keeps trying", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/assistant", (route) => { calls++; return route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "daily_limit_reached", message: "You have used today's 60 Claude actions. They come back at midnight UTC, and the built-in quick actions still work." } }) }); });
    await page.goto("/app/assistant");
    const log = page.getByTestId("assistant-log");
    await say(page, 'Add "Call Chris" as a task on decemeber 12th');
    await expect(log).toContainText("You have used today's 60 Claude actions");
    await expect(log).toContainText("Call Chris");
    await say(page, "remind me to call the bank tomorrow");
    await expect(log.getByText("You have used today's 60 Claude actions")).toHaveCount(1);
    expect(calls).toBe(2);
  });
});
