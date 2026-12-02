import { addDays, todayLocal } from "../../src/lib/dates";
import { expect, test } from "./fixtures";

const reply = (data: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data }) });
const due = addDays(todayLocal(), 10);

test.describe("Addy creates a task straight away", () => {
  test("creates it in the Tasks module on command, and will not add the same one twice", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill(reply({ text: "Done, I created the task Call Chris.", links: [], proposals: [], actions: [], tasks: [{ title: "Call Chris", due }] })));
    await page.goto("/app/assistant");
    await page.getByLabel("Message Addy").fill("make a task to call Chris");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByTestId("assistant-log")).toContainText("Done, I created the task Call Chris.");
    await page.goto("/app/projects");
    await expect(page.getByText("Call Chris").first()).toBeVisible();

    await page.goto("/app/assistant");
    await page.getByLabel("Message Addy").fill("make a task to call Chris");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByTestId("assistant-log")).toContainText("already on");
  });

  test("Undo removes the task from the Tasks module", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill(reply({ text: "Created.", links: [], proposals: [], actions: [], tasks: [{ title: "Order permits", due }] })));
    await page.goto("/app/assistant");
    await page.getByLabel("Message Addy").fill("task: order permits");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByTestId("assistant-log").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("undone")).toBeVisible();
    await page.goto("/app/projects");
    await expect(page.getByText("Order permits")).toHaveCount(0);
  });

  test("a task for a project that does not exist is not created, and the reply says why", async ({ page }) => {
    await page.route("**/api/assistant", (route) => route.fulfill(reply({ text: "I added it.", links: [], proposals: [], actions: [], tasks: [{ title: "Pour slab", project: "Boat House" }] })));
    await page.goto("/app/assistant");
    await page.getByLabel("Message Addy").fill("task: pour the slab on the boat house");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByTestId("assistant-log")).toContainText("could not find");
    await page.goto("/app/projects");
    await expect(page.getByText("Pour slab")).toHaveCount(0);
  });
});
