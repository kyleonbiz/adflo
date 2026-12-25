import { expect, test } from "./fixtures";

test.describe("people", () => {
  test("adds a person, links a credential to them in Licenses, and sees it on their profile", async ({ page }) => {
    await page.goto("/app/people");
    await expect(page.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
    await expect(page.getByTestId("empty-state")).toBeVisible();

    await page.getByRole("button", { name: "Add person" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Sam Rivera");
    await dialog.getByLabel("Role or trade").fill("Electrician");
    await dialog.getByRole("button", { name: "Add person" }).click();
    await expect(page.getByTestId("person-row").filter({ hasText: "Sam Rivera" })).toContainText("No credentials yet");

    // A credential is a License linked to the person; the form offers the roster.
    await page.goto("/app/licenses?new=1");
    const form = page.getByRole("dialog");
    await form.getByLabel("License name").fill("Journeyman electrician card");
    await form.getByLabel("Team member").click();
    await page.getByRole("option", { name: /Sam Rivera/ }).click();
    await expect(form.getByLabel("Holder")).toHaveValue("Sam Rivera");
    await form.getByLabel("Issued on").fill("2020-01-01");
    await form.getByLabel("Expires on").fill("2020-06-01");
    await form.getByLabel(/I have checked/).check();
    await form.getByRole("button", { name: /Add license|Save/ }).click();
    await expect(form).toHaveCount(0); // saved, before leaving the page

    await page.goto("/app/people");
    const row = page.getByTestId("person-row").filter({ hasText: "Sam Rivera" });
    await expect(row).toContainText("1 expired");
    // The arrow opens the details in the list, with no dialog.
    await row.getByRole("button", { name: "Show details for Sam Rivera" }).click();
    await expect(row.getByRole("button", { name: "Hide details for Sam Rivera" })).toHaveAttribute("aria-expanded", "true");
    await expect(row).toContainText("Journeyman electrician card");
    await row.getByRole("button", { name: "Hide details for Sam Rivera" }).click();
    await expect(row).not.toContainText("Journeyman electrician card");

    await row.getByRole("button", { name: "Sam Rivera", exact: true }).click();
    const profile = page.getByRole("dialog");
    await expect(profile).toContainText("Journeyman electrician card");
    await expect(profile).toContainText("Expired");
  });

  test("the row details work on a phone without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/app/people");
    await page.getByRole("button", { name: "Add person" }).first().click();
    await page.getByRole("dialog").getByLabel("Name").fill("Sam Rivera");
    await page.getByRole("dialog").getByRole("button", { name: "Add person" }).click();
    const row = page.getByTestId("person-row").filter({ hasText: "Sam Rivera" });
    await row.getByRole("button", { name: "Show details" }).click();
    await expect(row.getByRole("button", { name: "Hide details" })).toBeVisible();
    await expect(row).toContainText("Credentials and training");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("keeps a personnel file: add a review with the next one due, see it flagged, and save the file", async ({ page }) => {
    await page.goto("/app/people");
    await page.getByRole("button", { name: "Add person" }).first().click();
    await page.getByRole("dialog").getByLabel("Name").fill("Sam Rivera");
    await page.getByRole("dialog").getByRole("button", { name: "Add person" }).click();
    const row = page.getByTestId("person-row").filter({ hasText: "Sam Rivera" });

    await row.getByRole("button", { name: "Sam Rivera", exact: true }).click();
    const profile = page.getByRole("dialog");
    await expect(profile).toContainText("Nothing in Sam Rivera's file yet");

    await profile.getByRole("button", { name: "Add to file" }).click();
    await expect(profile.getByRole("alert")).toContainText("Say what happened.");

    await profile.getByLabel("Details").fill("Annual review, meets expectations");
    await profile.getByLabel("Next review due (optional)").fill("2020-01-15");
    await profile.getByRole("button", { name: "Add to file" }).click();
    await expect(profile.getByTestId("file-line").first()).toContainText("Annual review, meets expectations");
    await expect(profile.getByTestId("file-next-review")).toContainText("Overdue");

    await profile.getByRole("button", { name: "Save file" }).click();
    await expect(profile.getByRole("status").filter({ hasText: "kept in this browser" })).toBeVisible();

    await profile.getByRole("button", { name: "Close" }).first().click();
    await expect(row).toContainText("Review overdue");
  });
});
