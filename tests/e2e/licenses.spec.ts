import { expect, test } from "./fixtures";

test.describe("platform modules", () => {
  test("the dashboard links through to the licenses module", async ({ page }) => {
    await page.goto("/app/overview");
    await expect(page.getByTestId("dashboard")).toBeVisible();
    await page.waitForLoadState("networkidle"); // a click before the page is ready can be lost on a slow machine
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Licenses & Renewals" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Licenses & Renewals" })).toBeVisible({ timeout: 15_000 });
  });

  test("licenses: summary, tasks, filtering, documents checklist and renewal", async ({ page }) => {
    await page.goto("/app/licenses");
    await expect(page.getByRole("note")).toContainText("saved in this browser only");
    await expect(page.getByTestId("license-card")).toHaveCount(5);

    const summary = page.getByRole("region", { name: "Summary" });
    await expect(summary).toContainText("Expired");
    await expect(page.getByRole("region", { name: "Licenses" })).toBeVisible();
    await expect(page.getByText("Renew City Operating Permit")).toBeVisible();
    await expect(page.getByText("Renew State Business License")).toBeVisible();

    await page.getByRole("textbox", { name: "Search licenses" }).fill("insurance");
    await expect(page.getByTestId("license-card")).toHaveCount(1);
    await page.getByRole("textbox", { name: "Search licenses" }).fill("");

    const permit = page.getByTestId("license-card").filter({ hasText: "City Operating Permit" });
    await expect(permit.getByText("Expired", { exact: true })).toBeVisible();
    // Documents open by themselves when some are missing and the renewal is close.
    await permit.getByRole("checkbox", { name: "Signed application" }).check();

    await permit.getByRole("button", { name: "Mark renewed" }).click();
    const renew = page.getByRole("dialog");
    await expect(renew.getByLabel("New expiry date")).not.toHaveValue("");
    await renew.getByRole("button", { name: "Confirm renewal" }).click();
    await expect(page.getByRole("status")).toContainText("City Operating Permit renewed");
    await expect(permit.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText("Renew City Operating Permit")).toHaveCount(0);

    // The confirmation offers Undo.
    await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
    await expect(permit.getByText("Expired", { exact: true })).toBeVisible();
    await expect(page.getByText("Renew City Operating Permit")).toBeVisible();
  });

  test("licenses: the summary can be saved", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Save summary" }).click();
    await expect(page.getByText("Licenses and renewals summary is kept in this browser")).toBeVisible();
  });

  test("licenses: summary tiles filter the list and tasks start a renewal", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("region", { name: "Summary" }).getByRole("button", { name: /Expired/ }).click();
    await expect(page.getByTestId("license-card")).toHaveCount(1);
    await page.getByRole("region", { name: "Summary" }).getByRole("button", { name: /Expired/ }).click();
    await expect(page.getByTestId("license-card")).toHaveCount(5);

    await page.getByRole("button", { name: "Start renewal: Renew City Operating Permit" }).click();
    const card = page.getByTestId("license-card").filter({ hasText: "City Operating Permit" });
    await expect(page.getByRole("status")).toContainText("renewal in progress");
    await expect(card.getByRole("combobox", { name: /Renewal stage/ })).toContainText("In progress");
    await expect(card.getByRole("checkbox", { name: "Signed application" })).toBeVisible();
  });

  test("licenses: the add form suggests documents and the expiry date", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Required documents (one per line)")).toHaveValue(/Annual report/);
    await dialog.getByLabel("Renewal term (months)").fill("6");
    await expect(dialog.getByLabel("Expires on")).not.toHaveValue("");
    await dialog.getByRole("button", { name: "90 days" }).click();
    await expect(dialog.getByLabel("Remind me (days before expiry)")).toHaveValue("90, 60, 30, 7");
    await dialog.getByLabel("License name").fill("Test permit");
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Add license" }).click();
    const card = page.getByTestId("license-card").filter({ hasText: "Test permit" });
    await card.getByRole("button", { name: /Required documents/ }).click();
    await expect(card.getByRole("checkbox", { name: "Renewal fee receipt" })).toBeVisible();
  });

  test("licenses: a warranty end date is saved, shown on the card and flagged when close", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("License name").fill("Roof warranty permit");
    const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    await dialog.getByLabel("Warranty ends on (optional)").fill(soon);
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Add license" }).click();
    const card = page.getByTestId("license-card").filter({ hasText: "Roof warranty permit" });
    await expect(card.getByTestId("license-warranty")).toContainText("Warranty ends");
    await expect(card.getByRole("list", { name: "Alerts" })).toContainText(/Warranty ends in \d+ days/);
  });

  test("licenses: start from a business template (vehicle registration) and see compliance", async ({ page }) => {
    await page.goto("/app/licenses");
    await expect(page.getByTestId("compliance")).toContainText("Compliance");
    await page.getByRole("button", { name: "More ways to add a license" }).click();
    await page.getByRole("menuitem", { name: "From a template" }).click();
    const picker = page.getByRole("dialog");
    await picker.getByRole("combobox", { name: "Your business" }).click();
    await page.getByRole("option", { name: "Vehicles and fleet" }).click();
    await expect(picker.getByText("License plate tags / sticker")).toBeVisible();
    await expect(picker.getByText("Commercial auto insurance")).toBeVisible();
    await picker.getByRole("button", { name: "Use template: Vehicle registration" }).click();
    const form = page.getByRole("dialog");
    await expect(form.getByLabel("License name")).toHaveValue("Vehicle registration");
    await expect(form.getByLabel("Required documents (one per line)")).toHaveValue(/Registration card/);
    await form.getByLabel("License number").fill("ABC-1234");
    await form.getByLabel("I have checked these details against the license document.").check();
    await form.getByRole("button", { name: "Add license" }).click();
    await expect(page.getByTestId("license-card").filter({ hasText: "Vehicle registration" })).toBeVisible();
  });

  test("licenses: upload a file to pre-fill a new license", async ({ page }) => {
    await page.goto("/app/licenses");
    const text = [
      "FOOD HANDLER PERMIT", "Permit No: FH-4471", "Issued to: Aurum Ventura Enterprise LLC",
      "Issued by: County Health Department", "Date Issued: 2026-06-01", "Expiration Date: 2027-06-01",
    ].join("\n");
    await page.getByLabel("Upload a license file to add").setInputFiles({ name: "permit.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Filled from permit\.txt/)).toBeVisible();
    await expect(dialog.getByLabel("License name")).toHaveValue("FOOD HANDLER PERMIT");
    await expect(dialog.getByLabel("License number")).toHaveValue("FH-4471");
    await expect(dialog.getByLabel("Issuing authority")).toHaveValue("County Health Department");
    await expect(dialog.getByLabel("Expires on")).toHaveValue("2027-06-01");
    // The form refuses to save until the details are confirmed as checked.
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(dialog.getByRole("alert").filter({ hasText: "checked these details" })).toBeVisible();
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(page.getByTestId("license-card").filter({ hasText: "FOOD HANDLER PERMIT" })).toBeVisible();
  });

  test("licenses: every license starts as needing review until it is checked", async ({ page }) => {
    await page.goto("/app/licenses");
    await expect(page.getByTestId("review-banner")).toContainText("5 licenses still need review");
    const card = page.getByTestId("license-card").filter({ hasText: "Sales Tax Registration" });
    await expect(card.getByText("Needs review", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Review Sales Tax Registration" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Review license" })).toBeVisible();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog.getByRole("alert")).toContainText("checked these details");
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(card.getByText("Needs review", { exact: true })).toHaveCount(0);
    await expect(card.getByText(/Details reviewed/)).toBeVisible();
    await expect(page.getByTestId("review-banner")).toContainText("4 licenses still need review");
  });

  test("licenses: a file that only claims to be a photo can't be read and says so", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    await page.getByLabel("Upload a license file", { exact: true }).setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: Buffer.from("not really a png") });
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("could not be read");
  });

  test("licenses: a photo of a license is read and fills the form", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    await page.getByLabel("Upload a license file", { exact: true }).setInputFiles("tests/support/license-scan.png");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Filled from license-scan\.png/)).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByLabel("License number")).toHaveValue("BL-20931");
    await expect(dialog.getByLabel("Expires on")).toHaveValue("2027-01-15");
  });

  test("licenses: add, validate, edit and delete", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(dialog.getByRole("alert").first()).toContainText("Enter a name");

    await dialog.getByLabel("License name").fill("Food Handler Permit");
    await dialog.getByLabel("Issuing authority").fill("Health Department");
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(dialog).toBeHidden();
    const card = page.getByTestId("license-card").filter({ hasText: "Food Handler Permit" });
    await expect(card).toBeVisible();
    await expect(page.getByTestId("license-card")).toHaveCount(6);

    await card.getByRole("button", { name: "Edit Food Handler Permit" }).click();
    await page.getByRole("dialog").getByLabel("License name").fill("Food Handler Card");
    await page.getByRole("dialog").getByLabel("I have checked these details against the license document.").check();
    await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByTestId("license-card").filter({ hasText: "Food Handler Card" })).toBeVisible();

    await page.getByRole("button", { name: "Delete Food Handler Card" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("license-card")).toHaveCount(5);
  });

  test("licenses fit a phone screen without horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app/licenses");
    await expect(page.getByTestId("license-card").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the signed-in app shows the module tabs in development mode", async ({ page }) => {
    await page.goto("/app/licenses");
    await expect(page.getByRole("navigation", { name: "Services" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Licenses & Renewals" })).toBeVisible();
    await page.getByRole("link", { name: "E-Files", exact: true }).click();
    await expect(page.getByRole("heading", { name: "E-Files", exact: true })).toBeVisible();
  });

  test("licenses: the renewals can be added to a calendar", async ({ page }) => {
    await page.goto("/app/licenses");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Add to calendar" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^renewals-.*\.ics$/);
    let text = "";
    for await (const chunk of await file.createReadStream()) text += chunk;
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("City Operating Permit expires");
  });

  test("licenses: a renewal fee shows on the card and in what is coming up", async ({ page }) => {
    await page.goto("/app/licenses");
    await page.getByRole("button", { name: "Add license" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("License name").fill("Parking permit");
    await dialog.getByLabel("Renewal fee in dollars (optional)").fill("12.50");
    await dialog.getByLabel("I have checked these details against the license document.").check();
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Whole dollars only");
    await dialog.getByLabel("Renewal fee in dollars (optional)").fill("125");
    await dialog.getByLabel("Expires on").fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10));
    await dialog.getByRole("button", { name: "Add license" }).click();
    await expect(page.getByTestId("license-card").filter({ hasText: "Parking permit" })).toContainText("Renewal fee about $125.");
    await expect(page.getByTestId("renewal-spend")).toContainText("about $125");
  });
});
