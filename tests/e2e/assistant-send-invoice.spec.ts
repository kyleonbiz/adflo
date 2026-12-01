import type { Page } from "@playwright/test";
import { todayLocal } from "../../src/lib/dates";
import { sampleInvoices } from "../support/invoices-sample-data";
import { expect, test } from "./fixtures";

/** Claude is stubbed to hand back one proposal per message, in order. The invoice email route is stubbed per test. */
async function stubClaude(page: Page, proposals: unknown[][]) {
  let i = 0;
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { text: "I prepared this. Check it and press the button.", links: [], proposals: proposals[Math.min(i++, proposals.length - 1)] } }) }));
}
const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};
const exp = () => Date.now() + 3_600_000;
const change = (id: string, action: string, fields: Record<string, string> = {}, outward = false) => ({
  id, service: "invoices", action, target: "INV-0045", fields, title: outward ? "Email INV-0045 to the client" : "Change INV-0045", href: "/app/invoices", destructive: false, outward, expiresAt: exp(),
  lines: [{ label: "Record", value: "INV-0045" }],
});

/** The Assistant page reads invoices from this browser's saved records (the seed alone only reaches the Invoices page), so put them there. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(([key, raw]) => { if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, raw); }, ["adflo.records.invoices.v1", JSON.stringify(sampleInvoices(todayLocal()))]);
});

test.describe("Addy emails an invoice", () => {
  test("shows who it goes to, sends only after the second confirm, and cannot be undone", async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/invoices/send", (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { sentTo: "ap@tailspin.example", number: "INV-0045" } }) }); });
    await stubClaude(page, [[change("p-set", "set", { clientEmail: "ap@tailspin.example" })], [change("p-send", "send", {}, true)]]);
    await page.goto("/app/assistant");
    await say(page, "please put ap@tailspin.example down as the contact address on the Tailspin invoice");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("proposal-approved")).toContainText(/INV-0045.*updated/);

    await say(page, "go ahead and get the Tailspin invoice out to them");
    const card = page.getByTestId("proposal-card").last();
    await expect(card.getByRole("button", { name: "Approve" })).toHaveCount(0);
    expect(sent).toHaveLength(0);
    await card.getByRole("button", { name: "Send email…" }).click();
    await expect(card.getByTestId("send-confirm")).toContainText("ap@tailspin.example");
    await expect(card.getByTestId("send-confirm")).toContainText("cannot be unsent");
    expect(sent).toHaveLength(0); // still nothing sent after the first click
    await card.getByRole("button", { name: "Yes, send it" }).click();
    await expect(card.getByTestId("proposal-approved")).toContainText("emailed to ap@tailspin.example");
    await expect(card.getByRole("button", { name: "Undo" })).toHaveCount(0);
    expect(sent).toEqual([{ invoiceId: "inv-5" }]); // only which invoice: never an address or wording

    await page.goto("/app/activity");
    await expect(page.getByText(/emailed.*INV-0045/i).first()).toBeVisible();
  });

  test("an invoice with no client email is not sent, and the card says why", async ({ page }) => {
    let called = false;
    await page.route("**/api/invoices/send", (route) => { called = true; return route.abort(); });
    await stubClaude(page, [[change("p-send", "send", {}, true)]]);
    await page.goto("/app/assistant");
    await say(page, "go ahead and get the Tailspin invoice out to them");
    const card = page.getByTestId("proposal-card").last();
    await card.getByRole("button", { name: "Send email…" }).click();
    await expect(card.getByRole("alert")).toContainText(/no client email/i);
    await expect(card.getByRole("button", { name: "Yes, send it" })).toHaveCount(0);
    expect(called).toBe(false);
  });

  test("a failed send keeps the invoice as it was and says nothing went out", async ({ page }) => {
    await page.route("**/api/invoices/send", (route) => route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "storage_failed", message: "The email could not be sent, so nothing was sent. Try again in a moment." } }) }));
    await stubClaude(page, [[change("p-set", "set", { clientEmail: "ap@tailspin.example" })], [change("p-send", "send", {}, true)]]);
    await page.goto("/app/assistant");
    await say(page, "please put ap@tailspin.example down as the contact address on the Tailspin invoice");
    await page.getByTestId("proposal-card").last().getByRole("button", { name: "Approve" }).click();
    await say(page, "go ahead and get the Tailspin invoice out to them");
    const card = page.getByTestId("proposal-card").last();
    await card.getByRole("button", { name: "Send email…" }).click();
    await card.getByRole("button", { name: "Yes, send it" }).click();
    await expect(card.getByRole("alert")).toContainText("nothing was sent");
    await page.goto("/app/invoices");
    await expect(page.getByText("INV-0045").first()).toBeVisible();
    await expect(page.getByText(/INV-0045/).first().locator("xpath=ancestor::*[self::tr or self::li][1]")).toContainText(/draft/i);
  });
});
