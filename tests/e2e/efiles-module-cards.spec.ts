import type { Page } from "@playwright/test";
import { todayLocal } from "../../src/lib/dates";
import { sampleLicenses } from "../support/licenses-sample-data";
import { expect, test } from "./fixtures";

/**
 * A document in E-Files that belongs to a module offers to add it there, with what it states filled in; when the record already exists
 * it links to it instead. The files are small CSV text files, which the reader can take dates and totals from.
 */
async function upload(page: Page, name: string, text: string) {
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByTestId("file-input").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  await expect(dialog.getByTestId("upload-row").first()).toHaveAttribute("data-status", "success", { timeout: 20_000 });
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: `Open ${name}` }).click();
}

test.describe("E-Files cards that lead into a module", () => {
  test.beforeEach(async ({ page }) => { await page.goto("/app"); });

  test("a license offers Add to Licenses & Renewals with the expiry read from it", async ({ page }) => {
    await upload(page, "Roofing Contractor License.csv", "Contractor license\nLicense number: 55120\nExpires: 2031-06-30\n");
    const card = page.getByTestId("license-card");
    await expect(card).toContainText("Not tracked for renewal yet");
    await expect(card).toContainText("Jun 30, 2031");
    await card.getByRole("link", { name: "Add to Licenses & Renewals" }).click();
    await expect(page).toHaveURL(/\/app\/licenses\?.*name=Roofing\+Contractor\+License/);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Name")).toHaveValue("Roofing Contractor License");
    await expect(dialog.getByLabel(/^Expires/)).toHaveValue("2031-06-30");
  });

  test("a license that is already tracked links to it instead", async ({ page }) => {
    // Saved records are read from the browser's storage, so put the sample licenses there as if they had been added.
    const saved = JSON.stringify(sampleLicenses(todayLocal()));
    await page.addInitScript((json) => { window.localStorage.setItem("adflo.records.licenses.v1", json); }, saved);
    await page.goto("/app");
    await upload(page, "State Business License.csv", "State business license\nExpires: 2031-06-30\n");
    const card = page.getByTestId("license-card");
    await expect(card).toContainText("Tracked for renewal");
    await expect(card.getByRole("link", { name: "Add to Licenses & Renewals" })).toHaveCount(0);
    await card.getByRole("link", { name: "Open in Licenses & Renewals" }).click();
    await expect(page).toHaveURL(/\/app\/licenses\?q=State/);
  });

  test("a receipt offers Add to Expenses with the total read from it", async ({ page }) => {
    await upload(page, "Receipt Acme Supply.csv", "Acme Supply\nReceipt\nDate: 2026-11-04\nTotal: $48.20\n");
    const card = page.getByTestId("receipt-expense-card");
    await expect(card).toContainText("Not logged as an expense yet");
    await expect(card).toContainText("$48.20");
    await card.getByRole("link", { name: "Add to Expenses" }).click();
    await expect(page).toHaveURL(/\/app\/expenses\?.*amount=48\.20/);
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("a warranty offers Add to Equipment with the end date read from it", async ({ page }) => {
    await upload(page, "Warranty Carrier AC Unit.csv", "Limited warranty\nWarranty expires: 2030-05-01\n");
    const card = page.getByTestId("warranty-equipment-card");
    await expect(card).toContainText("Not tracked as equipment yet");
    await expect(card).toContainText("May 1, 2030");
    await card.getByRole("link", { name: "Add to Equipment" }).click();
    await expect(page).toHaveURL(/\/app\/equipment\?.*warrantyEndsOn=2030-05-01/);
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("an HR document offers Add to People with the name and start date", async ({ page }) => {
    await upload(page, "Resume Jane Doe.csv", "Jane Doe\nHire date: 2025-09-14\n");
    const card = page.getByTestId("hr-person-card");
    await expect(card).toContainText("Not on your team list yet");
    await expect(card).toContainText("Sep 14, 2025");
    await card.getByRole("link", { name: "Add to People" }).click();
    await expect(page).toHaveURL(/\/app\/people\?.*name=Jane\+Doe.*startedOn=2025-09-14/);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Name")).toHaveValue("Jane Doe");
    await expect(dialog.getByLabel("Started")).toHaveValue("2025-09-14");
  });

  test("a contract offers Add to Projects with the name and end date", async ({ page }) => {
    await upload(page, "Service Contract Harbor.csv", "Service contract\nTerm ends: 2027-01-31\n");
    const card = page.getByTestId("contract-project-card");
    await expect(card).toContainText("Not tracked as a project yet");
    await expect(card).toContainText("Jan 31, 2027");
    await card.getByRole("link", { name: "Add to Projects" }).click();
    await expect(page).toHaveURL(/\/app\/projects\?.*name=Service\+Harbor.*dueOn=2027-01-31/);
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("a document of another kind shows none of these cards", async ({ page }) => {
    await upload(page, "Quarterly Report.csv", "Quarterly report\n");
    for (const id of ["license-card", "receipt-expense-card", "warranty-equipment-card", "hr-person-card", "contract-project-card"]) {
      await expect(page.getByTestId(id)).toHaveCount(0);
    }
  });
});
