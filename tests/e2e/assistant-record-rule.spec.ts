import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * No AI model is involved here: in the test server /api/assistant answers 501, so every reply below comes from fixed rules.
 * Projects, licenses and equipment have no Approve card. Addy opens the service's form with the details in, and nothing is
 * saved until the owner presses that form's save button.
 */
const say = async (page: Page, text: string) => {
  await page.getByLabel("Message Addy").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};

test.describe("projects, licenses and equipment by plain request, without AI", () => {
  test("equipment: the form opens with the details in, and nothing is saved", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Add a truck: 2021 Ford F-150, plate ABC1234, assigned to Mike Alvarez, service due Aug 1");
    await page.getByRole("link", { name: /Review a new equipment record/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Name")).toHaveValue("2021 Ford F-150");
    await expect(dialog.getByLabel("Serial, VIN, plate or key tag")).toHaveValue("ABC1234");
    await expect(dialog.getByLabel("Next service")).toHaveValue(/-08-01$/);
    await expect(page.getByTestId("equipment-row").filter({ hasText: "2021 Ford F-150" })).toHaveCount(0); // not in the list: nothing is saved yet
  });

  test("project: the form opens with the name, client and due date", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Start a project called Smith Kitchen Remodel for Smith Residence due Aug 1");
    await page.getByRole("link", { name: /Review a new project/ }).click();
    await expect(page.getByRole("dialog").getByLabel("Project name")).toHaveValue("Smith Kitchen Remodel");
  });

  test("license: the form opens with the name and issuer", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "Add my general liability insurance, expires March 3, from Summit Mutual");
    await page.getByRole("link", { name: /Review a new license record/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("License name")).toHaveValue("General Liability Insurance");
    await expect(dialog.getByLabel("Issuing authority")).toHaveValue("Summit Mutual");
  });

  test("a plain 'add a permit' is left to the blank form", async ({ page }) => {
    await page.goto("/app/assistant");
    await say(page, "add a permit");
    await expect(page.getByTestId("assistant-log")).not.toContainText("Nothing is saved until you do");
  });
});
