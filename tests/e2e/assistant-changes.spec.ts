import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Claude is stubbed to hand back one proposal per message, in order, the way the real route would. The page does the rest. */
async function stubClaude(page: Page, proposals: unknown[][]) {
  let i = 0;
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { text: "I prepared this. Check it and press Approve.", links: [], proposals: proposals[Math.min(i++, proposals.length - 1)] } }) }));
}
const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
/** Worded so the built-in rules do not catch it first: only the AI route (stubbed here) answers it. */
const ADD = "could you put Jane Roe from the roofing job in my address book as a lead";
const exp = () => Date.now() + 3_600_000;
const add = {
  id: "p-add", service: "contacts", title: "Add the contact Jane Roe", href: "/app/contacts?add=1", expiresAt: exp(),
  fields: { name: "Jane Roe", email: "jane@roe.example", category: "Lead" }, lines: [{ label: "Name", value: "Jane Roe" }],
};
const change = (id: string, action: string, fields: Record<string, string> = {}, destructive = false) => ({
  id, service: "contacts", action, target: "Jane Roe", fields, title: `${destructive ? "Delete" : "Change"} Jane Roe`, href: "/app/contacts", destructive, expiresAt: exp(),
  lines: [{ label: "Record", value: "Jane Roe" }],
});
const janeRows = (page: Page) => page.getByTestId("contact-row").filter({ hasText: "Jane Roe" });

test.describe("assistant changes to existing records", () => {
  test("a change is found by name, applied on Approve, and logged", async ({ page }) => {
    await stubClaude(page, [[add], [change("p-set", "set", { email: "jane@new.example" })]]);
    await page.goto("/app/assistant");
    await say(page, ADD);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText("Jane Roe added");

    await say(page, "please switch Jane Roe over to her new email address, jane@new.example");
    const card = page.getByTestId("proposal-card").last();
    await expect(card).toContainText("Change Jane Roe");
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(card.getByTestId("proposal-approved")).toContainText("Jane Roe updated");
    await page.goto("/app/contacts");
    await expect(janeRows(page)).toContainText("jane@new.example");
    await page.goto("/app/activity");
    await expect(page.getByText(/approved Addy's proposal/i).first()).toBeVisible();
  });

  test("a delete asks twice, and Undo brings the record back", async ({ page }) => {
    await stubClaude(page, [[add], [change("p-del", "delete", {}, true)]]);
    await page.goto("/app/assistant");
    await say(page, ADD);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toBeVisible();

    await say(page, "please remove Jane Roe from my address book entirely");
    const card = page.getByTestId("proposal-card").last();
    await expect(card.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await card.getByRole("button", { name: "Delete…" }).click();
    await card.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(card.getByTestId("proposal-approved")).toContainText("Jane Roe deleted");
    await page.getByTestId("proposal-approved").last().getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("proposal-approved").last()).toContainText("Undone");
  });

  test("a name that matches nothing changes nothing and says so", async ({ page }) => {
    await stubClaude(page, [[{ ...change("p-none", "set", { email: "x@y.example" }), target: "Nobody Atall" }]]);
    await page.goto("/app/assistant");
    await say(page, "please update the email on Nobody Atall in my address book");
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-card").getByRole("alert")).toContainText(/could not find/i);
  });
});
