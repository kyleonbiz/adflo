import { strFromU8, unzipSync } from "fflate";
import { SAMPLE_CSV, SAMPLE_NAME } from "../support/datasets-sample-data";
import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

async function readDownload(download: import("@playwright/test").Download): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Imports a deliberately messy expense export through the import wizard, with Vendor required. */
async function importExpenses(page: Page) {
  await page.goto("/app/reporting?view=custom");
  await page.getByRole("button", { name: "Import CSV" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Choose a CSV file").setInputFiles({ name: `${SAMPLE_NAME}.csv`, mimeType: "text/csv", buffer: Buffer.from(SAMPLE_CSV) });
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByLabel("Vendor is required").check();
  await dialog.getByRole("button", { name: "Review" }).click();
  await dialog.getByRole("button", { name: /^Load \d+ rows?$/ }).click();
}

test.describe("reporting module", () => {
  test("overview: headline numbers, what needs attention, and a row for every service", async ({ page }) => {
    await page.goto("/app/reporting");
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("overview-summary")).toContainText("Records tracked");
    await expect(page.getByTestId("overview-summary")).toContainText("of 10"); // services in use
    await expect(page.getByTestId("attention-count")).toContainText("item");
    expect(await page.getByTestId("attention-item").count()).toBeGreaterThan(0);
    await expect(page.getByRole("region", { name: "Records by service" }).getByTestId("breakdown-row").first()).toBeVisible();
    const rows = page.getByTestId("service-row");
    const row = (name: string) => rows.filter({ has: page.getByRole("rowheader", { name, exact: true }) });
    await expect(rows).toHaveCount(10);
    await expect(row("Expenses")).toBeVisible();
    await expect(row("Inventory")).toBeVisible();
    await expect(row("Invoices")).toContainText("Outstanding");
    await expect(row("Contacts")).toContainText("Contacts");
    await expect(row("E-Files")).toContainText("No records yet"); // documents are not seeded
  });

  test("every service has a report, opened from the card or the tab, with a shareable address", async ({ page }) => {
    await page.goto("/app/reporting");
    await page.getByRole("button", { name: "View report: Invoices" }).click();
    await expect(page.getByRole("tab", { name: "Invoices" })).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\?view=invoices$/);
    const report = page.getByTestId("module-report");
    await expect(report).toContainText("Outstanding");
    await expect(report).toContainText("Invoices by status");
    await expect(report).toContainText("Billed by client");
    expect(await page.getByTestId("report-record").count()).toBeGreaterThan(0);

    for (const name of ["Licenses & Renewals", "Vendors", "Contacts", "Tasks", "Forms & Paperwork"]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByTestId("module-report")).toContainText(name);
      expect(await page.getByTestId("report-metric").count()).toBe(4);
    }
    await page.goto("/app/reporting?view=projects");
    await expect(page.getByRole("tab", { name: "Tasks" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Overview" }).click();
    await expect(page).not.toHaveURL(/view=/);
  });

  test("a service report exports its records as CSV and Excel, and a service with no records says so", async ({ page }) => {
    await page.goto("/app/reporting?view=vendors");
    let download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download" }).click();
    await page.getByRole("menuitem", { name: "CSV" }).click();
    let file = await download;
    expect(file.suggestedFilename()).toMatch(/^vendors-report-\d{4}-\d{2}-\d{2}\.csv$/);
    const lines = (await readDownload(file)).toString("utf8").replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    expect(lines[0]).toBe("Name,Category,Status,Contact,Email,Required documents received,Required documents");
    expect(lines.length).toBeGreaterThan(1);
    download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download" }).click();
    await page.getByRole("menuitem", { name: "Excel" }).click();
    file = await download;
    expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
    expect((await readDownload(file)).subarray(0, 2).toString()).toBe("PK");

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Vendors report is kept in this browser" })).toBeVisible();

    await page.getByRole("tab", { name: "E-Files" }).click();
    const empty = page.getByTestId("report-empty");
    await expect(empty).toContainText("No documents to report on yet");
    await expect(empty.getByRole("link", { name: "Open E-Files" })).toHaveAttribute("href", "/app");
  });

  test("an unknown view falls back to the overview", async ({ page }) => {
    await page.goto("/app/reporting?view=nonsense");
    await expect(page.getByTestId("overview")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
  });

  test("tabs and cards fit a phone screen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    for (const view of ["", "?view=invoices", "?view=custom"]) {
      await page.goto(`/app/reporting${view}`);
      await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), view).toBeLessThanOrEqual(0);
    }
  });

  test("starts empty and imports an export, setting aside bad and repeated rows", async ({ page }) => {
    await page.goto("/app/reporting?view=custom");
    await expect(page.getByRole("note")).toContainText("never uploaded");
    await expect(page.getByRole("heading", { name: "No data loaded" })).toBeVisible();
    await importExpenses(page);

    await expect(page.getByRole("status")).toContainText('Loaded 8 rows into "Q3 expenses". 2 need fixing, 1 repeated.');
    await expect(page.getByTestId("record-row")).toHaveCount(8);
    const aside = page.getByTestId("set-aside-list");
    await expect(aside).toContainText("Line 6: Vendor is required");
    await expect(aside).toContainText('Line 9: Amount: "n/a" is not a number');
    const summary = page.getByRole("region", { name: "Summary", exact: true });
    await expect(summary).toContainText("Total Amount");
    await expect(summary).toContainText("6,907.64");
  });

  test("cleans values: dates become readable and money becomes numbers", async ({ page }) => {
    await importExpenses(page);
    const first = page.getByTestId("record-row").first();
    await expect(first).toContainText("Jul 3, 2026");
    await expect(first).toContainText("1,240.50");
    await expect(page.getByTestId("record-row").nth(2)).toContainText("-150.25");
    await expect(page.getByTestId("record-row").nth(1)).toContainText("899.00"); // whole amounts line up with the cents
    const stats = page.getByTestId("column-stat");
    await expect(stats.filter({ hasText: "Amount" })).toContainText("Total 6,907.64 · average 863.46");
    await expect(stats.filter({ hasText: "Vendor" })).toContainText("4 distinct");
  });

  test("report builder: group, measure and calculate", async ({ page }) => {
    await importExpenses(page);
    // Defaults: group by the first text column (Vendor), total of Amount.
    await page.getByLabel("Group by").click();
    await page.getByRole("option", { name: "Category" }).click();
    const rows = page.getByTestId("report-row");
    await expect(rows).toHaveCount(4);
    await expect(rows.first()).toContainText("Services");
    await expect(rows.first()).toContainText("4,300");
    await expect(rows.first()).toContainText("2 rows");

    await page.getByLabel("Calculate").click();
    await page.getByRole("option", { name: "Average" }).click();
    await expect(rows.first()).toContainText("2,150");

    await page.getByLabel("Group by").click();
    await page.getByRole("option", { name: "Date (by month)" }).click();
    await page.getByLabel("Calculate").click();
    await page.getByRole("option", { name: "Total" }).click();
    await expect(rows.first()).toContainText("July 2026"); // months run oldest to newest
    await expect(rows.first()).toContainText("1,989.25");
    await expect(rows.nth(1)).toContainText("August 2026");
    await expect(rows.nth(1)).toContainText("2,810");

    await page.getByLabel("Measure").click();
    await page.getByRole("option", { name: "Count of rows" }).click();
    await expect(page.getByLabel("Calculate")).toBeDisabled();
    await expect(rows.first()).toContainText("3 rows");
  });

  test("records: search, sort and the rows-to-fix download", async ({ page }) => {
    await importExpenses(page);
    const rows = page.getByTestId("record-row");
    await page.getByLabel("Search records").fill("globex");
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId("records-count")).toContainText("1 of 8 rows match");
    await page.getByLabel("Search records").fill("zzz");
    await expect(rows).toHaveCount(0);
    await expect(page.getByTestId("records-count")).toContainText("No rows match");
    await page.getByLabel("Search records").fill("");

    await page.getByRole("button", { name: "Sort by Amount" }).click();
    await expect(rows.first()).toContainText("-150.25");
    await page.getByRole("button", { name: "Sort by Amount" }).click();
    await expect(rows.first()).toContainText("2,500.00");

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download rows to fix" }).click();
    const lines = (await readDownload(await download)).toString("utf8").replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    expect(lines[0]).toBe("Line,Problems,Date,Vendor,Category,Amount,Notes");
    expect(lines).toHaveLength(3);
  });

  test("exports CSV, a real Excel workbook, and the report", async ({ page }) => {
    await importExpenses(page);

    let download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    let file = await download;
    expect(file.suggestedFilename()).toMatch(/^q3-expenses-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = (await readDownload(file)).toString("utf8").replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    expect(csv[0]).toBe("Date,Vendor,Category,Amount,Notes");
    expect(csv).toHaveLength(9);
    expect(csv[1]).toBe("2026-07-03,Acme Office Supply,Supplies,1240.5,Printer paper");

    download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Excel" }).click();
    file = await download;
    expect(file.suggestedFilename()).toMatch(/^q3-expenses-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const bytes = await readDownload(file);
    expect(bytes.subarray(0, 2).toString()).toBe("PK"); // a zip container
    const parts = unzipSync(new Uint8Array(bytes));
    expect(Object.keys(parts)).toContain("xl/worksheets/sheet1.xml");
    const sheet = strFromU8(parts["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="D2"><v>1240.5</v></c>');
    expect(sheet.match(/<row /g)).toHaveLength(9);

    download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download report" }).click();
    file = await download;
    expect((await readDownload(file)).toString("utf8").replace(/^\uFEFF/, "").split("\r\n")[0]).toBe("Vendor,Rows,Total Amount");
  });

  test("scheduled summary: next date, recipient validation and preview", async ({ page }) => {
    await importExpenses(page);
    const next = page.getByTestId("next-summary");
    await expect(next).toContainText("Next summary:");
    const weekly = await next.textContent();
    await page.getByLabel("How often").click();
    await page.getByRole("option", { name: "1st of the month" }).click();
    await expect(next).not.toHaveText(weekly!);

    await page.getByLabel("Send to").fill("nope");
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await page.getByLabel("Send to").fill("boss@company.com");
    await expect(next).toContainText("to boss@company.com");

    await page.getByRole("button", { name: "Preview summary" }).click();
    const text = page.getByTestId("summary-preview");
    await expect(text).toContainText("DATA SUMMARY: Q3 expenses");
    await expect(text).toContainText("8 rows, 5 columns");
    await expect(text).toContainText("Amount (number): 8 filled, total 6,907.64");
    await page.getByRole("button", { name: "Hide summary" }).click();
    await expect(text).toHaveCount(0);
  });

  test("import wizard: guessed types can be changed and required columns reject blanks", async ({ page }) => {
    await page.goto("/app/reporting?view=custom");
    await page.getByRole("button", { name: "Import CSV" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Or paste CSV text").fill("When,Who,Score\n3/4/2026,Ann,10\n3/5/2026,,20\n3/6/2026,Bo,oops\n3/7/2026,Cy,30");
    await dialog.getByRole("button", { name: "Next" }).click();

    await expect(dialog.getByTestId("column-row")).toHaveCount(3);
    await expect(dialog.getByRole("combobox", { name: "Type of When" })).toContainText("Date");
    await expect(dialog.getByRole("combobox", { name: "Type of Who" })).toContainText("Text");
    await expect(dialog.getByRole("combobox", { name: "Type of Score" })).toContainText("Text"); // 1 of 4 is not a number
    await dialog.getByRole("combobox", { name: "Type of Score" }).click();
    await page.getByRole("option", { name: "Number" }).click();
    await dialog.getByLabel("Who is required").check();
    await dialog.getByLabel("Name for this data").fill("Scores");
    await dialog.getByRole("button", { name: "Review" }).click();

    await expect(dialog.getByTestId("count-accepted")).toHaveText("2");
    await expect(dialog.getByTestId("count-rejected")).toHaveText("2");
    const rejected = dialog.getByTestId("rejected-list");
    await expect(rejected).toContainText("Line 3: Who is required");
    await expect(rejected).toContainText('Line 4: Score: "oops" is not a number');
    await dialog.getByRole("button", { name: "Load 2 rows" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Scores: columns" })).toBeVisible();
    await expect(page.getByTestId("record-row")).toHaveCount(2);
  });

  test("import wizard: the repeated-row option and an unreadable file", async ({ page }) => {
    await page.goto("/app/reporting?view=custom");
    await page.getByRole("button", { name: "Import CSV" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Choose a CSV file").setInputFiles({ name: "sales data.csv", mimeType: "text/csv", buffer: Buffer.from("Item,Qty\nPen,3\nPen,3\nCap,1\n") });
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByLabel("Name for this data")).toHaveValue("sales data");
    await dialog.getByRole("button", { name: "Review" }).click();
    await expect(dialog.getByTestId("count-accepted")).toHaveText("2");
    await expect(dialog.getByTestId("count-duplicates")).toHaveText("1");
    await dialog.getByLabel("Remove rows that exactly repeat an earlier row").uncheck();
    await expect(dialog.getByTestId("count-accepted")).toHaveText("3");
    await dialog.getByRole("button", { name: "Back" }).click();
    await dialog.getByRole("button", { name: "Back" }).click();
    await dialog.getByLabel("Or paste CSV text").fill('A,B\n"broken,1');
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByRole("alert")).toContainText("never closed");
  });

  test("long values are cut short instead of stretching the table, and paging returns to the top", async ({ page }) => {
    const lines = ["Id,Notes"];
    for (let i = 0; i < 250; i++) lines.push(`${1000 + i},${"word ".repeat(40).trim()} ${i}`);
    await page.goto("/app/reporting?view=custom");
    await page.getByRole("button", { name: "Import CSV" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Or paste CSV text").fill(lines.join("\n"));
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByRole("combobox", { name: "Type of Id" })).toContainText("Text"); // identifiers are not amounts
    await dialog.getByRole("button", { name: "Review" }).click();
    await dialog.getByRole("button", { name: "Load 250 rows" }).click();
    await expect(page.getByTestId("record-row").first()).toContainText("1000"); // no thousands separator
    const height = await page.getByTestId("record-row").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBeLessThan(60);
    await expect(page.getByRole("region", { name: "Summary", exact: true })).not.toContainText("Number columns");

    const box = page.locator(".max-h-96");
    await box.evaluate((el) => { el.scrollTop = 500; });
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByText("Page 2 of 3")).toBeVisible();
    await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBe(0);
  });

  test("has a skip link that moves focus to the page", async ({ page }) => {
    await page.goto("/app/reporting?view=custom");
    await page.waitForLoadState("networkidle"); // a Tab pressed while the page is still loading can land nowhere
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("fits a phone screen without horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await importExpenses(page);
    await expect(page.getByTestId("record-row").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("is available in the signed-in app too", async ({ page }) => {
    await page.goto("/app/reporting");
    await expect(page.getByRole("heading", { level: 1, name: "Reporting" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Reporting", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("the section dropdown opens scheduled reports and materials", async ({ page }) => {
    await page.goto("/app/reporting");
    const section = page.getByRole("combobox", { name: "Reporting section" });
    await section.click();
    await page.getByRole("option", { name: "Materials" }).click();
    await expect(page.getByTestId("materials")).toContainText("Business summary");
    await expect(page.getByTestId("material-row")).toHaveCount(10);
    // Save sits beside PDF. In the no-database preview it says where the record stays.
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("materials").getByRole("status")).toContainText("kept in this browser");
    await page.getByRole("button", { name: "Save Invoices report" }).click();
    await expect(page.getByTestId("materials").getByRole("status")).toContainText("Invoices report is kept in this browser");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Invoices spreadsheet" }).click();
    expect((await download).suggestedFilename()).toMatch(/^invoices-.*\.csv$/);

    await section.click();
    await page.getByRole("option", { name: "Scheduled reports" }).click();
    await expect(page.getByText("No reports scheduled")).toBeVisible();
    await page.getByLabel("Send to (optional)").fill("nope");
    await page.getByRole("button", { name: "Schedule report" }).click();
    await expect(page.getByText("These are not email addresses: nope")).toBeVisible();
    await page.getByLabel("Send to (optional)").fill("owner@example.com");
    await page.getByRole("button", { name: "Schedule report" }).click();
    const row = page.getByTestId("scheduled-report");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Business summary");
    await expect(row).toContainText("owner@example.com");
    await expect(page.getByTestId("due-banner")).toContainText("1 report is due");
    await row.getByRole("button", { name: /^Save:/ }).click();
    await expect(page.getByTestId("scheduled-reports").getByRole("status").filter({ hasText: "kept in this browser" })).toBeVisible();
    await expect(page.getByTestId("due-banner")).toHaveCount(0); // saved counts as taken: moved to its next date
    const pdf = page.waitForEvent("download");
    await row.getByRole("button", { name: /^Download PDF/ }).click();
    expect((await pdf).suggestedFilename()).toMatch(/\.pdf$/);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Reporting section" })).toBeVisible();
  });
});
