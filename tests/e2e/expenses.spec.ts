import { expect, test } from "@playwright/test";

test.describe("expenses", () => {
  test("logs an expense, flags the missing receipt, tracks repayment, and exports", async ({ page }) => {
    await page.goto("/app/expenses");
    await expect(page.getByRole("heading", { name: "Expenses", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Add expense" }).first().click();
    const dialog = page.getByRole("dialog");

    // A form with problems says what to fix.
    await dialog.getByRole("button", { name: "Add expense" }).click();
    await expect(dialog.getByRole("alert").first()).toBeVisible();

    await dialog.getByLabel("Paid to").fill("Home Depot");
    await dialog.getByLabel("Amount").fill("42.50");
    await dialog.getByLabel("Job or project").fill("Smith kitchen");
    await dialog.getByRole("button", { name: "Add expense" }).click();
    const row = page.getByTestId("expense-row").filter({ hasText: "Home Depot" });
    await expect(row).toContainText("$42.50");
    await expect(row).toContainText("No receipt");
    await expect(page.getByTestId("expense-total")).toContainText("$42.50");

    // Personal money is owed until it is repaid.
    await page.getByRole("button", { name: "Add expense" }).click();
    await dialog.getByLabel("Paid to").fill("Shell");
    await dialog.getByLabel("Amount").fill("60");
    await dialog.getByRole("combobox", { name: "Paid with" }).click();
    await page.getByRole("option", { name: /Personal money/ }).click();
    await dialog.getByRole("button", { name: "Add expense" }).click();
    const shell = page.getByTestId("expense-row").filter({ hasText: "Shell" });
    await expect(shell).toContainText("To repay");
    await shell.getByRole("button", { name: "Mark Shell repaid" }).click();
    await expect(shell).toContainText("Repaid");
    await expect(shell.getByRole("button", { name: "Mark Shell repaid" })).toHaveCount(0);

    // Missing-receipt filter, then a CSV for the accountant, then the Send dialog (the preview cannot send).
    await page.getByRole("combobox", { name: "Filter by receipt or repayment" }).click();
    await page.getByRole("option", { name: "Missing a receipt" }).click();
    await expect(page.getByTestId("expense-row")).toHaveCount(2);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Export CSV" }).click();
    expect((await download).suggestedFilename()).toMatch(/^expenses-.*\.csv$/);
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Send to accountant" }).click();
    await expect(page.getByTestId("send-dialog")).toContainText("Expenses summary");
    await page.getByTestId("send-dialog").getByRole("button", { name: "Close" }).first().click();
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Save summary" }).click();
    await expect(page.getByRole("status")).toContainText("kept in this browser");

    // Delete, with undo.
    await row.getByRole("button", { name: "Delete Home Depot" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(row).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(row).toBeVisible();
  });

  test("is in the menu", async ({ page }) => {
    await page.goto("/app/overview");
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Expenses" }).click();
    await expect(page).toHaveURL(/\/app\/expenses$/);
  });

  test("opens a new expense with the details from a link filled in, saving nothing until you do", async ({ page }) => {
    await page.goto("/app/expenses?new=1&vendor=Shell&amount=62.40&job=Elm%20St");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Paid to")).toHaveValue("Shell");
    await expect(dialog.getByLabel("Amount")).toHaveValue("62.40");
    await expect(dialog.getByLabel("Job or project")).toHaveValue("Elm St");
  });
});
