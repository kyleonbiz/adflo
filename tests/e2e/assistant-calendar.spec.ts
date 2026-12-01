import type { Page } from "@playwright/test";
import { addDays, todayLocal } from "../../src/lib/dates";
import { sampleInvoices } from "../support/invoices-sample-data";
import { sampleLicenses } from "../support/licenses-sample-data";
import { expect, test } from "./fixtures";

/** Claude is stubbed to hand back one proposal per message, in order. The page does the rest. */
async function stubClaude(page: Page, proposals: unknown[][]) {
  let i = 0;
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { text: "I prepared this. Check it and press Approve.", links: [], proposals: proposals[Math.min(i++, proposals.length - 1)] } }) }));
}
const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
const today = todayLocal();
const exp = () => Date.now() + 3_600_000;
const card = (id: string, action: string, target: string, fields: Record<string, string> = {}, destructive = false) => ({
  id, service: "calendar", action, target, fields, title: `${action} ${target}`, href: "/app/calendar", destructive, outward: false, expiresAt: exp(),
  lines: [{ label: "Record", value: target }],
});

/** The Assistant page reads records from this browser's saved records (the seed alone only reaches each module's own page), so put them there. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(([inv, lic]) => {
    if (!window.localStorage.getItem("adflo.records.invoices.v1")) window.localStorage.setItem("adflo.records.invoices.v1", inv);
    if (!window.localStorage.getItem("adflo.records.licenses.v1")) window.localStorage.setItem("adflo.records.licenses.v1", lic);
  }, [JSON.stringify(sampleInvoices(today)), JSON.stringify(sampleLicenses(today))]);
});

test.describe("Addy edits the calendar", () => {
  test("adds a reminder that shows on the calendar, and Undo takes it off", async ({ page }) => {
    await stubClaude(page, [[card("p-add", "add_event", "Call the inspector", { on: addDays(today, 2) })]]);
    await page.goto("/app/assistant");
    await say(page, "pop a note on the calendar for the day after tomorrow to ring the inspector");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText("Added to the calendar");
    await page.goto("/app/calendar");
    await expect(page.getByText("Call the inspector").first()).toBeVisible();

    await page.goto("/app/assistant");
    await say(page, "pop a note on the calendar for the day after tomorrow to ring the inspector");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await page.getByTestId("proposal-approved").last().getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("proposal-approved").last()).toContainText("Undone");
  });

  test("moves a reminder, then removes it with a second confirm", async ({ page }) => {
    await stubClaude(page, [
      [card("p-add", "add_event", "Call the inspector", { on: addDays(today, 2) })],
      [card("p-move", "move_event", "Call the inspector", { on: addDays(today, 5) })],
      [card("p-del", "remove_event", "Call the inspector", {}, true)],
    ]);
    await page.goto("/app/assistant");
    await say(page, "pop a note on the calendar for the day after tomorrow to ring the inspector");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await say(page, "actually shift the inspector call out to later in the week");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved").last()).toContainText("moved to");
    await say(page, "forget that inspector note altogether");
    const del = page.getByTestId("proposal-card").last();
    await expect(del.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await del.getByRole("button", { name: "Delete…" }).click();
    await del.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(del.getByTestId("proposal-approved")).toContainText("Removed from the calendar");
    await page.goto("/app/calendar");
    await expect(page.getByText("Call the inspector")).toHaveCount(0);
  });

  test("moves an invoice's due date by changing the invoice, and will not move a license expiry", async ({ page }) => {
    await stubClaude(page, [
      [card("p-inv", "move_event", "INV-0043 due", { on: addDays(today, 20) })],
      [card("p-lic", "move_event", "State Business License expires", { on: addDays(today, 400) })],
    ]);
    await page.goto("/app/assistant");
    await say(page, "push the Fabrikam invoice due date out by a few weeks on the calendar");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText("moved to");
    await say(page, "slide the state business license expiry out a year on the calendar");
    const lic = page.getByTestId("proposal-card").last();
    await lic.getByRole("button", { name: "Approve" }).click();
    await expect(lic.getByRole("alert")).toContainText(/renew/i);
  });
});
