import { expect, test } from "./fixtures";

test.describe("dialogs and lists", () => {
  test("the Upload documents dialog is centered on a wide screen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1, name: "E-Files" })).toBeVisible();
    await page.getByRole("button", { name: "Upload", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(400); // entrance animation
    const box = (await dialog.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(8);
    expect(Math.abs(box.y + box.height / 2 - vp.height / 2)).toBeLessThan(8);
  });

  test("each task row has one box, and Select swaps it for a selection box", async ({ page }) => {
    await page.goto("/app/projects");
    const rows = page.getByTestId("task-row");
    await expect(rows.first()).toBeVisible();
    for (let i = 0; i < Math.min(3, await rows.count()); i++) await expect(rows.nth(i).getByRole("checkbox")).toHaveCount(1);

    await page.getByRole("button", { name: "Select", exact: true }).click();
    await expect(rows.first().getByRole("checkbox")).toHaveCount(1);
    await expect(rows.first().getByRole("checkbox")).toHaveAccessibleName(/^Select task /);
    await rows.nth(0).getByRole("checkbox").check();
    await rows.nth(1).getByRole("checkbox").check();
    await expect(page.getByTestId("bulk-bar")).toContainText("2 tasks selected");
    await page.getByRole("button", { name: "Done selecting" }).click();
    await expect(page.getByTestId("bulk-bar")).toHaveCount(0);
    await expect(rows.first().getByRole("checkbox")).toHaveAccessibleName(/./);
    await expect(rows.first().getByRole("checkbox")).not.toHaveAccessibleName(/^Select task /);
  });

  test("Invoices and Licenses show a Select all row, and ticking it opens the bulk actions", async ({ page }) => {
    await page.goto("/app/invoices");
    const bar = page.getByTestId("bulk-bar");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("0 Selected");
    await bar.getByRole("checkbox").check();
    await expect(bar).toContainText("Selected");
    await bar.getByRole("button", { name: "Bulk actions" }).click();
    for (const name of ["Mark sent", "Mark paid today", "Void", "Export", "Delete"]) await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();
    await bar.getByRole("checkbox").uncheck();
    await expect(bar).toContainText("0 Selected");

    await page.goto("/app/licenses");
    await expect(page.getByTestId("bulk-bar")).toBeVisible();
    await page.getByTestId("bulk-bar").getByRole("checkbox").check();
    const lbar = page.getByTestId("bulk-bar");
    await lbar.getByRole("button", { name: "Bulk actions" }).click();
    await expect(lbar.getByRole("button", { name: "Set reminders" })).toBeDisabled();
    await lbar.getByLabel("Reminder days to set on selected").fill("90, 30");
    await lbar.getByRole("button", { name: "Set reminders" }).click();
    await expect(page.getByText(/Reminders set to 90, 30 days for/)).toBeVisible();
  });
});
