import { expect, test } from "@playwright/test";

test.describe("supplies", () => {
  test("adds a supply, counts it down to low and out, and gets a reorder list", async ({ page }) => {
    await page.goto("/app/supplies");
    await expect(page.getByRole("heading", { name: "Supplies", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Add supply" }).first().click();
    const dialog = page.getByRole("dialog");

    await dialog.getByRole("button", { name: "Add supply" }).click(); // nothing filled in
    await expect(dialog.getByRole("alert").first()).toBeVisible();

    await dialog.getByLabel("Item").fill("Wire nuts");
    await dialog.getByLabel("Quantity").fill("3");
    await dialog.getByLabel("Reorder at").fill("2");
    await dialog.getByLabel("Supplier").fill("Grainger");
    await dialog.getByRole("button", { name: "Add supply" }).click();

    const row = page.getByTestId("supply-row").filter({ hasText: "Wire nuts" });
    await expect(row.getByTestId("supply-count")).toHaveValue("3");
    await expect(row.getByText("Running low")).toHaveCount(0);

    await row.getByRole("button", { name: "Use one Wire nuts" }).click();
    await expect(row.getByTestId("supply-count")).toHaveValue("2");
    await expect(row).toContainText("Running low");
    await expect(row).toContainText("buy 2");
    await expect(page.getByRole("status")).toContainText("running low");

    await row.getByRole("button", { name: "Use one Wire nuts" }).click();
    await row.getByRole("button", { name: "Use one Wire nuts" }).click();
    await expect(row.getByTestId("supply-count")).toHaveValue("0");
    await expect(row).toContainText("Out");
    await expect(row.getByRole("button", { name: "Use one Wire nuts" })).toBeDisabled();

    // The reorder list: saved, and offered to send (the preview cannot send).
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Save reorder list" }).click();
    await expect(page.getByRole("status")).toContainText("kept in this browser");
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Send reorder list" }).click();
    await expect(page.getByTestId("send-dialog")).toContainText("Supplies to reorder");
    await page.getByTestId("send-dialog").getByRole("button", { name: "Close" }).first().click();

    await row.getByRole("button", { name: "Add one Wire nuts" }).click();
    await row.getByTestId("supply-count").fill("12");
    await row.getByTestId("supply-count").press("Enter");
    await expect(row.getByTestId("supply-count")).toHaveValue("12");
    await row.getByTestId("supply-count").fill("1");
    await row.getByTestId("supply-count").press("Enter");
    await expect(row.getByText("Running low")).toBeVisible();
    await page.getByRole("button", { name: "Running low", exact: false }).first().click(); // the Running low folder
    await expect(page.getByTestId("to-buy")).toContainText("Wire nuts");
    await expect(page.getByTestId("supply-row")).toHaveCount(1);

    await row.getByRole("button", { name: "Delete Wire nuts" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("supply-row")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(row).toBeVisible();
  });

  test("is in the menu", async ({ page }) => {
    await page.goto("/app/overview");
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Supplies" }).click();
    await expect(page).toHaveURL(/\/app\/supplies$/);
  });

  test("opens a new supply with the details from a link filled in", async ({ page }) => {
    await page.goto("/app/supplies?new=1&name=Wire%20nuts&onHand=40&reorderAt=10&location=Truck%202");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Item")).toHaveValue("Wire nuts");
    await expect(dialog.getByLabel("Quantity")).toHaveValue("40");
    await expect(dialog.getByLabel("Reorder at")).toHaveValue("10");
    await expect(dialog.getByLabel("Location")).toHaveValue("Truck 2");
  });
});
