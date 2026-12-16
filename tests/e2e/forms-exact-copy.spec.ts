import fs from "node:fs";
import path from "node:path";
import { expect, test } from "./fixtures";

// The model call is replaced by a fixed answer, so the test checks the browser side: the photo is scaled and kept,
// the boxes are placed on it, and filling the form writes into those boxes.
test.describe("forms: exact copy from a photo", () => {
  test("a photo becomes a form that is filled in on the original page", async ({ page }) => {
    await page.route("**/api/forms/from-paper", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            name: "Vendor intake", description: "", documentTemplate: "Company: {{Company}}",
            fields: [{ label: "Company", type: "text", required: false, options: [], box: { x: 0.1, y: 0.3, w: 0.5, h: 0.04 } }],
          },
        }),
      }),
    );

    await page.goto("/app/forms");
    await page.getByRole("button", { name: "New form" }).click();
    await page.getByRole("button", { name: "Start a blank form" }).click();
    const builder = page.getByRole("dialog");
    await builder.getByLabel("Start from a paper form").setInputFiles(path.join(__dirname, "../support/license-scan.png"));

    const pageView = builder.getByTestId("builder-page");
    await expect(pageView).toBeVisible();
    await expect(builder.getByTestId("builder-box")).toHaveCount(1);
    await builder.getByRole("button", { name: "Create form" }).click();

    // A new form also opens a "send it" prompt. Reload, so the saved form is shown on its own and filled in from its card.
    await page.goto("/app/forms");
    const card = page.getByTestId("form-card").filter({ hasText: "Vendor intake" });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Fill out" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("fill-page")).toBeVisible();
    await dialog.getByLabel("Company").fill("Acme Roofing");
    await dialog.getByLabel("Your name").fill("Dana");
    await dialog.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByRole("heading", { name: "Your paperwork is ready" })).toBeVisible();

    // The PDF is the original page with the answers on it, so the photo is embedded in the file.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    const bytes = fs.readFileSync((await download.path())!).toString("latin1");
    expect(bytes).toContain("/DCTDecode");
    expect(bytes).toContain("Acme Roofing");
  });

  test("a PDF of a paper form also keeps its first page as the copy", async ({ page }) => {
    await page.route("**/api/forms/from-paper", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { name: "PDF intake", description: "", documentTemplate: "", fields: [{ label: "Company", type: "text", required: false, options: [], box: { x: 0.1, y: 0.3, w: 0.5, h: 0.04 } }] },
        }),
      }),
    );
    await page.goto("/app/forms");
    await page.getByRole("button", { name: "New form" }).click();
    await page.getByRole("button", { name: "Start a blank form" }).click();
    const builder = page.getByRole("dialog");
    await builder.getByLabel("Start from a paper form").setInputFiles(path.join(__dirname, "../support/license-scan.pdf"));
    await expect(builder.getByTestId("builder-page")).toBeVisible();
    await expect(builder.getByTestId("builder-box")).toHaveCount(1);
  });
});
