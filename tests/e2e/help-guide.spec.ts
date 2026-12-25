import { expect, test } from "./fixtures";

test.describe("setup guide on Help", () => {
  test("the guide sits on the Help page with a video, captions, steps and a tip for each module", async ({ page }) => {
    test.setTimeout(150_000); // a cold dev server compiles the help page on first visit
    await page.goto("/app/help");
    await expect(page.getByRole("heading", { level: 2, name: "Setup guide" })).toBeVisible();

    // The Invoices guide: what it is and why it helps, a captioned video, its numbered steps, a tip and a link to the module.
    const invoices = page.locator("#guide-invoices");
    await expect(invoices.getByRole("heading", { name: "Invoices" })).toBeVisible();
    await expect(invoices.getByText("What is it?")).toBeVisible();
    await expect(invoices.getByText("Why does it help?")).toBeVisible();
    await expect(invoices.getByRole("complementary", { name: "Tip" })).toContainText("Export CSV");
    const video = invoices.getByLabel("Invoices video");
    await expect(video).toHaveAttribute("poster", "/guide/invoices.jpg");
    await expect(video.locator('track[kind="captions"]')).toHaveAttribute("src", "/guide/invoices.vtt");
    await expect(invoices.locator("ol li")).toHaveCount(4);
    await expect(invoices.locator("ol li strong").first()).toHaveText("Invoices");
    await expect(invoices.getByRole("link", { name: "Try it: open Invoices" })).toHaveAttribute("href", "/app/invoices");

    // The captions are also written out in the guide, so they can be read without playing the video.
    await invoices.getByText("Read what the video says").click();
    await expect(invoices.getByText("Invoices are sorted into groups: overdue, drafts, sent, and paid.")).toBeVisible();
  });

  test("the account setup guide comes before the modules, and the jump links reach each guide", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("/app/help");
    const nav = page.getByRole("navigation", { name: "Guides on this page" });
    await expect(nav.getByRole("link", { name: "Make your account and sign in" })).toBeVisible();
    await nav.getByRole("link", { name: "Addy, your assistant" }).click();
    await expect(page).toHaveURL(/#guide-addy$/);
    await expect(page.locator("#guide-addy")).toBeInViewport();
  });
});
