import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// The router keeps a page mounted when only the query string changes, so a link to the page you are already on used to change
// the address and nothing else. See src/components/follow-links.tsx.

const searchFor = async (page: Page, text: string, option: RegExp) => {
  await page.getByRole("combobox", { name: "Search AdFlo" }).first().fill(text);
  await page.getByRole("option", { name: option }).first().click();
};

const services = [
  { path: "/app", option: /Search documents for/, box: /search/i },
  { path: "/app/invoices", option: /Search invoices for/, box: /search/i },
  { path: "/app/licenses", option: /Search licenses for/, box: /search/i },
  { path: "/app/vendors", option: /Search vendors for/, box: /search/i },
  { path: "/app/contacts", option: /Search contacts for/, box: /search/i },
  { path: "/app/equipment", option: /Search equipment and assets for/, box: /search/i },
  { path: "/app/people", option: /Search people for/, box: /search/i },
  { path: "/app/projects", option: /Search tasks and projects for/, box: /search/i },
  { path: "/app/forms", option: /Search forms for/, box: /search/i },
];

test.describe("links to the page you are already on", () => {
  for (const s of services) {
    test(`a search result filters ${s.path} while it is open, twice, and the menu clears it`, async ({ page }) => {
      if (["/app/equipment", "/app/people"].includes(s.path)) {
        // These lists only show their search box once they hold something, and the test seeds leave them empty.
        await page.addInitScript(() => { window.localStorage.removeItem("adflo.sample-opt-out.v1"); });
      }
      await page.goto(s.path);
      const box = page.locator("#main-content").getByPlaceholder(s.box).first();
      await expect(box).toBeVisible();
      await searchFor(page, "zzfirst", s.option);
      await expect(box).toHaveValue("zzfirst");
      await searchFor(page, "zzsecond", s.option);
      await expect(box).toHaveValue("zzsecond");
      // Clearing the box by hand and then picking the same result again still works.
      await box.fill("");
      await expect(page).toHaveURL(new RegExp(`${s.path}$`));
      await searchFor(page, "zzsecond", s.option);
      await expect(box).toHaveValue("zzsecond");
      await page.getByRole("navigation", { name: "Services" }).locator(`a[href="${s.path}"]`).first().click();
      await expect(box).toHaveValue("");
    });
  }

  test("typing in a page's own search keeps the page as it is", async ({ page }) => {
    await page.goto("/app/invoices");
    const box = page.locator("#main-content").getByPlaceholder(/search/i).first();
    await box.click();
    await page.keyboard.type("whit field", { delay: 25 });
    await expect(box).toHaveValue("whit field");
    await expect(box).toBeFocused();
    await expect(page).toHaveURL(/q=whit\+field$/);
    // A burst with no pause between keys, as a fast typist or a paste-and-edit makes, loses nothing and settles on the last word.
    await box.fill("");
    await page.keyboard.type("electrical rough-in inspection", { delay: 0 });
    await page.waitForTimeout(1_000);
    await expect(box).toHaveValue("electrical rough-in inspection");
    await expect(box).toBeFocused();
    await expect(page).toHaveURL(/q=electrical\+rough-in\+inspection$/);
  });

  test("a link followed straight after typing in a search box is not lost", async ({ page }) => {
    await page.goto("/app/invoices");
    const box = page.locator("#main-content").getByPlaceholder(/search/i).first();
    const menu = page.getByRole("navigation", { name: "Services" });
    for (const to of ["licenses", "calendar", "equipment"]) {
      await page.goto("/app/invoices");
      await box.click();
      await page.keyboard.type("whit");
      await menu.locator(`a[href="/app/${to}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`/app/${to}$`));
    }
  });

  test("Task List and Projects in the menu switch the screen after its tabs were used", async ({ page }) => {
    await page.goto("/app/projects");
    const tab = (name: string) => page.getByRole("tab", { name, exact: true });
    const menu = page.getByRole("list", { name: "Tasks sections" });
    await tab("Projects").click();
    await expect(menu.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "location");
    await menu.getByRole("link", { name: "Task List" }).click();
    await expect(tab("Tasks")).toHaveAttribute("aria-selected", "true");
    await menu.getByRole("link", { name: "Projects" }).click();
    await expect(tab("Projects")).toHaveAttribute("aria-selected", "true");
    await page.getByRole("region", { name: "Summary" }).getByRole("button", { name: /Open tasks/ }).click();
    await expect(tab("Tasks")).toHaveAttribute("aria-selected", "true");
  });

  test("a project found in search opens in the Projects view", async ({ page }) => {
    await page.goto("/app/projects?view=projects");
    const name = (await page.locator("[id^='project-'] h3").first().innerText()).trim();
    await page.goto("/app/projects");
    await page.getByRole("combobox", { name: "Search AdFlo" }).first().fill(name);
    await page.getByRole("option").filter({ hasText: /Project/ }).filter({ hasText: name }).first().click();
    await expect(page.getByRole("tab", { name: "Projects", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[id^='project-']").filter({ hasText: name }).first()).toBeVisible();
  });

  test("the reporting sections in the menu keep working after the page's own picker was used", async ({ page }) => {
    await page.goto("/app/reporting?section=metrics");
    const menu = page.getByRole("list", { name: "Reporting sections" });
    await menu.getByRole("link", { name: "Materials" }).click();
    await expect(menu.getByRole("link", { name: "Materials" })).toHaveAttribute("aria-current", "location");
    await page.locator("#main-content").getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Metrics" }).click();
    await expect(menu.getByRole("link", { name: "Metrics" })).toHaveAttribute("aria-current", "location");
    await menu.getByRole("link", { name: "Reports", exact: true }).click();
    await expect(menu.getByRole("link", { name: "Reports", exact: true })).toHaveAttribute("aria-current", "location");
  });

  test("a link that opens a blank form is used up, so a refresh does not open it again", async ({ page }) => {
    await page.goto("/app/licenses?new=1&name=Food%20permit");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveURL(/\/app\/licenses$/);
    await page.reload();
    await expect(page.locator("#main-content").getByPlaceholder(/search/i).first()).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
