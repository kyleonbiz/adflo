import { addMonths, todayLocal } from "../../src/lib/dates";
import { expect, test } from "./fixtures";

test.describe("calendar", () => {
  test("opens on this month with today picked and the day's items beside it", async ({ page }) => {
    await page.goto("/app/calendar");
    await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
    await expect(page.getByTestId("calendar-month")).toContainText(String(new Date().getFullYear()));
    await expect(page.getByTestId("calendar-selected")).toHaveText("Today");
    await expect(page.getByTestId("calendar-day").first()).toBeVisible();
  });

  test("saves the agenda", async ({ page }) => {
    await page.goto("/app/calendar");
    await page.getByRole("button", { name: "Share and export" }).click();
    await page.getByRole("menuitem", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("is kept in this browser");
  });

  test("moves between months and back to today", async ({ page }) => {
    await page.goto("/app/calendar");
    const month = page.getByTestId("calendar-month");
    const first = await month.textContent();
    await page.getByRole("button", { name: "Next month" }).click();
    await expect(month).not.toHaveText(first!);
    await page.getByRole("button", { name: "Previous month" }).click();
    await expect(month).toHaveText(first!);
    await page.getByRole("button", { name: "Next month" }).click();
    await page.getByRole("button", { name: "Today" }).click();
    await expect(month).toHaveText(first!);
  });

  test("shows dated items from the services, and clicking an item opens it", async ({ page }) => {
    await page.goto("/app/calendar");
    await page.getByRole("tab", { name: "agenda" }).click();
    const rows = page.getByTestId("agenda-event");
    await expect(rows.first()).toBeVisible();
    await expect(page.getByText("Late", { exact: true }).first()).toBeVisible(); // the sample invoices include overdue ones
    const link = rows.first().getByRole("link");
    const href = await link.getAttribute("href");
    await link.click();
    await expect(page).toHaveURL(new RegExp(href!.split("?")[0]));
  });

  test("can be narrowed to one kind of item", async ({ page }) => {
    await page.goto("/app/calendar");
    await page.getByRole("tab", { name: "agenda" }).click();
    const all = await page.getByTestId("agenda-event").count();
    await page.getByRole("combobox", { name: "Show on the calendar" }).click();
    await page.getByRole("option", { name: "Reminders" }).click();
    await expect(page.getByTestId("agenda-empty")).toContainText("Nothing coming up");
    await page.getByRole("combobox", { name: "Show on the calendar" }).click();
    await page.getByRole("option", { name: "Everything" }).click();
    await expect(page.getByTestId("agenda-event")).toHaveCount(all);
  });

  test("picking a day lists what is due on it", async ({ page }) => {
    await page.goto("/app/calendar");
    const withItems = page.getByTestId("calendar-day").filter({ has: page.getByTestId("calendar-pill") }).first();
    await expect(withItems).toBeVisible();
    const day = await withItems.getAttribute("data-day");
    await withItems.click();
    await expect(page.getByTestId("calendar-day-event").first()).toBeVisible();
    await expect(withItems).toHaveAttribute("aria-pressed", "true");
    expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("fits a phone screen without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/app/calendar");
    await expect(page.getByTestId("calendar-month")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("a reminder added on the calendar can be removed, and removal can be undone", async ({ page }) => {
    await page.goto("/app/calendar");
    await page.getByRole("tab", { name: "Month", exact: true }).click();
    await page.getByLabel("Add a reminder for this day").fill("Renew the van registration");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const row = page.getByTestId("calendar-day-event").filter({ hasText: "Renew the van registration" });
    await expect(row).toHaveCount(1);
    await expect(page.getByRole("status")).toContainText("Reminder added");
    await page.getByRole("button", { name: "Remove reminder Renew the van registration" }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Reminder removed");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(row).toHaveCount(1);
    await page.getByRole("button", { name: "Remove reminder Renew the van registration" }).click();
    await expect(row).toHaveCount(0);
  });

  test("week view shows seven days and a reminder added on the day appears in it", async ({ page }) => {
    await page.goto("/app/calendar");
    await page.getByRole("tab", { name: "Month", exact: true }).click();
    await page.getByLabel("Add a reminder for this day").fill("Call the insurance agent");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("tab", { name: "Week" }).click();
    await expect(page.getByTestId("week-day")).toHaveCount(7);
    await expect(page.getByTestId("week-event").filter({ hasText: "Call the insurance agent" })).toBeVisible();
    await page.getByRole("button", { name: "Next week" }).click();
    await expect(page.getByTestId("week-day")).toHaveCount(7);
  });

  test.describe("next month view", () => {
    const monthName = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    const nextMonthDay = () => { const d = addMonths(`${todayLocal().slice(0, 7)}-01`, 1); return `${d.slice(0, 7)}-15`; };

    test("lists what is due next month by week, narrowed by the kind filter", async ({ page }) => {
      const due = nextMonthDay();
      await page.addInitScript((day) => {
        const w = window as unknown as { __E2E_SEED__: { invoices: Record<string, unknown>[] } };
        w.__E2E_SEED__.invoices = [...w.__E2E_SEED__.invoices, { ...w.__E2E_SEED__.invoices[0], id: "inv-next", number: "INV-NEXT", client: "Next Month Co", status: "sent", dueOn: day }];
      }, due);
      await page.goto("/app/calendar");
      await page.getByRole("tab", { name: "Next month" }).click();
      await expect(page.getByTestId("next-month-summary")).toContainText(monthName(due));
      await expect(page.getByTestId("next-month-week").first()).toBeVisible();
      await expect(page.getByTestId("next-month-event").filter({ hasText: "INV-NEXT due" })).toHaveCount(1);
      await expect(page.getByTestId("next-month-event").filter({ hasText: "Next Month Co" })).toHaveCount(1);

      await page.getByRole("combobox", { name: "Show on the calendar" }).click();
      await page.getByRole("option", { name: "Reminders" }).click();
      await expect(page.getByTestId("next-month-empty")).toContainText(`Nothing due in ${monthName(due)}`);
      await page.getByRole("combobox", { name: "Show on the calendar" }).click();
      await page.getByRole("option", { name: "Invoices" }).click();
      await expect(page.getByTestId("next-month-event").filter({ hasText: "INV-NEXT due" })).toHaveCount(1);

      await page.getByTestId("next-month-event").filter({ hasText: "INV-NEXT due" }).getByRole("link").click();
      await expect(page).toHaveURL(/\/app\/invoices/);
    });

    test("says so when nothing is due next month, and the other views still work", async ({ page }) => {
      await page.addInitScript(() => { (window as unknown as { __E2E_SEED__: Record<string, unknown[]> }).__E2E_SEED__ = { invoices: [], licenses: [], projects: [], vendors: [], contacts: [], submissions: [] }; });
      await page.goto("/app/calendar");
      await page.getByRole("tab", { name: "Next month" }).click();
      await expect(page.getByTestId("next-month-empty")).toBeVisible();
      await page.getByRole("tab", { name: "agenda" }).click();
      await expect(page.getByTestId("agenda-empty")).toBeVisible();
      await page.getByRole("tab", { name: "Month", exact: true }).click();
      await expect(page.getByTestId("calendar-month")).toBeVisible();
    });
  });
});
