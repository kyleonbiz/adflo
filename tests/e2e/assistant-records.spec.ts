import { expect, test } from "./fixtures";

/**
 * Claude is stubbed. This checks what the browser hands the server for Addy to look things up with: the owner's records,
 * trimmed to names, dates, statuses and amounts. No email addresses, phone numbers, ID numbers or notes.
 */
test.describe("assistant record lookup", () => {
  test("sends a trimmed copy of the records with each message, with no contact details", async ({ page }) => {
    let body: { snapshot?: { rows: Record<string, unknown>[]; totals: Record<string, number> } } | null = null;
    await page.route("**/api/assistant", async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { text: "Here is what I found.", links: [], proposals: [] } }) });
    });
    await page.goto("/app/assistant");
    await page.getByLabel("Message Addy").fill("which of my licenses expire in the next two months and who do I owe money to");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Here is what I found.")).toBeVisible();

    const snap = body!.snapshot!;
    expect(snap.rows.length).toBeGreaterThan(0);
    for (const kind of ["license", "invoice"]) expect(snap.rows.some((r) => r.kind === kind)).toBe(true);
    const keys = new Set(snap.rows.flatMap((r) => Object.keys(r)));
    expect([...keys].sort()).toEqual(["amount", "date", "extra", "kind", "name", "status", "who"]);
    const text = JSON.stringify(snap);
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i); // no email addresses
    expect(text).not.toMatch(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/); // no phone numbers
  });
});
