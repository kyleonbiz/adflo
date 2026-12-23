import { PDFDocument, StandardFonts } from "pdf-lib";
import { expect, test } from "./fixtures";

async function paperForm(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("Work Order", { x: 72, y: 720, size: 20, font });
  for (const [label, y] of [["Customer name:", 640], ["Date:", 600], ["Customer signature:", 520]] as const) {
    page.drawText(label, { x: 72, y, size: 12, font });
    page.drawLine({ start: { x: 210, y: y - 2 }, end: { x: 480, y: y - 2 }, thickness: 1 });
  }
  return Buffer.from(await pdf.save());
}

test("scan a paper form, approve its fields, fill it, sign it and download it", async ({ page }) => {
  // No Claude in the test server: the built-in reader places the fields.
  await page.route("**/api/paperwork/detect", (r) => r.fulfill({ json: { ok: true, data: { fields: null } } }));
  await page.goto("/app/forms");
  const section = page.getByTestId("paperwork");
  await section.getByRole("button", { name: "Scan a document" }).click();
  await page.getByTestId("scan-file").setInputFiles({ name: "work-order.pdf", mimeType: "application/pdf", buffer: await paperForm() });

  await expect(page.getByTestId("scan-field")).toHaveCount(3);
  const save = page.getByRole("button", { name: "Save template" });
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: /approve this template/ }).check();
  await save.click();
  await expect(section.getByTestId("scan-template")).toContainText("3 fields");

  await section.getByRole("button", { name: "Fill out work order" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer name").fill("Dana Reyes");
  await dialog.getByRole("button", { name: "Complete" }).click();
  await expect(section.getByTestId("paperwork-doc")).toContainText("Needs signature");

  await section.getByRole("button", { name: "Continue work order" }).click();
  await dialog.getByLabel(/Full name of the person signing/).fill("Dana Reyes");
  await dialog.getByRole("checkbox", { name: /agree to sign/ }).check();
  await dialog.getByRole("button", { name: "Sign", exact: true }).click();
  await dialog.getByRole("button", { name: "Complete" }).click();
  await expect(section.getByTestId("paperwork-doc")).toContainText("Completed");

  // Everything is still there, files included, after a reload.
  await page.reload();
  const download = page.waitForEvent("download");
  await section.getByRole("button", { name: "Download work order" }).click();
  expect((await download).suggestedFilename()).toMatch(/^work-order-.*\.pdf$/);
});

test("scan a photo: straighten, then add a field by hand", async ({ page }) => {
  await page.route("**/api/paperwork/detect", (r) => r.fulfill({ json: { ok: true, data: { fields: null } } }));
  await page.goto("/app/forms?scan=1");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600; c.height = 800;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 800);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  await page.getByTestId("scan-file").setInputFiles({ name: "timesheet.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.getByRole("button", { name: "Rotate" }).click();
  await page.getByRole("button", { name: /Top left corner/ }).press("ArrowRight");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/cleaned scan of your photo/)).toBeVisible();
  await page.getByRole("button", { name: "Add field" }).click();
  await expect(page.getByTestId("scan-field")).toHaveCount(1);
  await page.getByLabel("Label").fill("Hours worked");
  await page.getByRole("checkbox", { name: /approve this template/ }).check();
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByTestId("scan-template")).toContainText("cleaned scan");
});
