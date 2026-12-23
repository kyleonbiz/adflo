/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script, run by hand */
/**
 * Regenerates the product screenshots on the landing page (public/screenshots) from a running copy of the app.
 *
 *   npm run build && npx next start -p 3113
 *   node scripts/capture-screenshots.js http://localhost:3113 [dashboard|licenses|search|equipment|routines|invoices ...]
 *   PHONE=1 node scripts/capture-screenshots.js http://localhost:3113 [...]   # phone-sized versions, saved as <name>-phone.png
 *   SOCIAL=1 node scripts/capture-screenshots.js http://localhost:3113 [...]   # 1080x1350 portrait shots for Facebook posts, saved in public/screenshots/social/ (phone layout at 540x675, so the text stays readable in the feed)
 *   CHROMIUM_PATH=/path/to/chrome  # when Playwright's own browser is not installed
 *   SET=property node scripts/capture-screenshots.js http://localhost:3113 [...]   # the property manager sample set, saved as pm-<name>.png (the tour's Property managers tab; with the name "hero", hero-pm-<name>.png for the landing carousel's Property managers tab)
 *
 * The app is the real one, in its browser-only preview, filled with the contractor (or, with SET=property, the property manager) sample set and a few equipment records written the
 * way the app writes them. Nothing here is a mock-up: every screen is the product itself.
 */
// Uses whichever Playwright has its browsers installed (set PLAYWRIGHT_MODULE to point at one).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const path = require("node:path");

const base = process.argv[2] || "http://localhost:3113";
const only = new Set(process.argv.slice(3));
const social = Boolean(process.env.SOCIAL);
const phone = Boolean(process.env.PHONE) || social;
const property = process.env.SET === "property";
const prefix = property ? "pm-" : "";
const dir = path.join(__dirname, "..", "public", "screenshots", ...(social ? ["social"] : []));
const suffix = phone && !social ? "-phone" : "";
const heroOut = (name) => path.join(dir, `hero-${prefix}${name}${suffix}.png`);
const out = (name) => path.join(dir, `${prefix}${name}${suffix}.png`);
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

const equipment = [
  { id: "eq-1", name: "Ford F-250 service truck", type: "vehicle", identifier: "VIN-4471", location: "Yard", assignedTo: "Sam Ortiz", status: "in_service", purchasedOn: "2023-04-18", warrantyEndsOn: null, nextServiceOn: day(10), serviceEveryDays: 90, lastServiceOn: day(-80), nextInspectionOn: day(34), serviceVendor: "Ridge Fleet Service", notes: "", createdOn: "2024-01-10",
    history: [
      { id: "h1", on: day(-210), kind: "service", text: "Oil and filter change", cost: 180 },
      { id: "h2", on: day(-150), kind: "repair", text: "Replaced brake pads and rotors", cost: 640 },
      { id: "h3", on: day(-120), kind: "moved", text: "Moved from Shop to Yard", auto: true },
      { id: "h4", on: day(-95), kind: "assigned", text: "Passed from Pat Lee to Sam Ortiz", auto: true },
      { id: "h5", on: day(-80), kind: "service", text: "Service done", cost: 210, auto: true },
    ] },
  { id: "eq-2", name: "Laser level kit", type: "tool", identifier: "LL-1190", location: "Shop", assignedTo: "", status: "in_service", purchasedOn: "2025-02-02", warrantyEndsOn: day(95), nextServiceOn: day(120), nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2025-02-03" },
  { id: "eq-3", name: "Scaffold set, 40 ft", type: "tool", identifier: "SC-0002", location: "Yard", assignedTo: "", status: "in_service", purchasedOn: "2022-06-01", warrantyEndsOn: null, nextServiceOn: day(18), nextInspectionOn: day(55), serviceVendor: "Cool Air Co", notes: "", createdOn: "2024-01-10" },
  { id: "eq-4", name: "Shop and truck keys", type: "key", identifier: "KEY-A", location: "Office safe", assignedTo: "Pat Lee", status: "in_service", purchasedOn: null, warrantyEndsOn: null, nextServiceOn: null, nextInspectionOn: null, serviceVendor: "", notes: "", createdOn: "2024-01-10" },
];

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage(phone ? { viewport: social ? { width: 540, height: 675 } : { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => { const hide = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.documentElement.appendChild(st); }; document.addEventListener("DOMContentLoaded", hide); });
  // The cookie question would sit over the screen, so answer it first.
  await page.addInitScript(() => localStorage.setItem("adflo.ads-consent", "denied"));
  const want = (n) => only.size === 0 ? n !== "hero" : only.has(n);
  const settle = () => page.waitForTimeout(700);

  await page.goto(`${base}/app/setup?tab=demo`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: property ? /Load property manager sample/i : /Load contractor sample/i }).first().click();
  // The preview opens with the contractor sample already loaded, so choosing a set asks before replacing it.
  const replace = page.getByRole("button", { name: "Replace my records" });
  if (await replace.isVisible().catch(() => false)) await replace.click();
  await settle();
  // The contractor shots use hand-written equipment with a full history; the property set uses the sample's own building equipment.
  if (!property) await page.evaluate((eq) => localStorage.setItem("adflo.records.equipment.v1", JSON.stringify(eq)), equipment);
  await page.goto(`${base}/app/overview`, { waitUntil: "networkidle" });
  await settle();

  if (want("dashboard")) {
    await page.getByRole("heading", { name: "Administrative health" }).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -140));
    await settle();
    await page.screenshot({ path: out("dashboard") });
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  if (want("licenses")) {
    await page.goto(`${base}/app/licenses`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: out("licenses") });
  }
  if (want("invoices")) {
    await page.goto(`${base}/app/invoices`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: out("invoices") });
  }
  if (want("search")) {
    await page.goto(`${base}/app/overview`, { waitUntil: "networkidle" }); // a clean page behind the results
    await settle();
    const box = page.getByRole("combobox", { name: "Search AdFlo" }).first();
    await box.click();
    await box.fill("expiring");
    await settle();
    await page.screenshot({ path: out("search") });
    await box.fill("");
    await page.keyboard.press("Escape");
  }
  if (want("equipment")) {
    await page.goto(`${base}/app/equipment`, { waitUntil: "networkidle" });
    // The list itself is the shot, on every screen size: a dialog would cover it.
    if (phone) {
      await page.getByTestId("equipment-row").first().evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.evaluate(() => window.scrollBy(0, -80));
    } else {
      await page.getByTestId("equipment-row").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    }
    await settle();
    await page.screenshot({ path: out("equipment") });
  }
  if (want("routines")) {
    await page.goto(`${base}/app/projects?view=tasks`, { waitUntil: "networkidle" }); // the Recurring Routines button lives on the tasks view
    // Add the routines (the dialog closes each time), then show the repeating tasks they put on the list.
    for (const n of ["Monthly document review", "Annual license check", "Quarterly equipment check"]) {
      await page.getByRole("button", { name: /Recurring routines/i }).click();
      await page.getByRole("button", { name: `Add ${n}` }).click();
      await page.waitForTimeout(500);
    }
    await page.getByRole("heading", { name: /^Tasks \(\d+\)/ }).evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollBy(0, -80));
    await settle();
    await page.screenshot({ path: out("routines") });
  }
  // The rotating hero on the landing page: the app's strongest screens. Run with the name "hero".
  if (only.has("hero")) {
    await page.goto(`${base}/app/overview`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: heroOut("dashboard") });

    await page.goto(`${base}/app/assistant`, { waitUntil: "networkidle" });
    const box = page.getByPlaceholder("Type a message");
    await box.fill(property ? "Invoice Maple Court Owners $1,200 due Friday" : "Invoice Acme $1,200 due Friday"); // rules-based Addy turns this into a draft invoice to approve
    await page.getByRole("button", { name: "Send" }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: heroOut("addy") });

    await page.goto(`${base}/app/licenses`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: heroOut("licenses") });

    await page.goto(`${base}/app/reporting`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: heroOut("reporting") });

    await page.goto(`${base}/app/equipment`, { waitUntil: "networkidle" });
    if (phone) {
      await page.getByTestId("equipment-row").first().evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.evaluate(() => window.scrollBy(0, -80));
    } else {
      await page.getByTestId("equipment-row").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    }
    await settle();
    await page.screenshot({ path: heroOut("equipment") });

    await page.goto(`${base}/app/invoices`, { waitUntil: "networkidle" });
    await settle();
    await page.screenshot({ path: heroOut("invoices") });
  }
  await browser.close();
})();
