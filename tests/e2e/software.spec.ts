import { expect, renderOptions, softenWebkit, test } from "./fixtures";

test.describe("Landing page and the app", () => {
  test("the site address shows the landing page, and /login Log in enters the demo app", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "The Administrative Operations Platform" })).toBeVisible();
    await page.goto("/login");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/app\/overview$/);
  });

  test("the landing page at / shows the hero, and Log in goes to the log in screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "The Administrative Operations Platform" })).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the landing page explains admin in three steps: the work tree, the bottleneck, and AdFlo", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // no autoplay, so the steps change only when clicked
    await page.goto("/");
    const section = page.locator("#how-admin-flows");
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole("tabpanel")).toContainText("Admin grows like a tree.");
    await section.getByRole("tab", { name: /The Bottleneck/ }).click();
    await expect(section.getByRole("tabpanel")).toContainText("Then it all lands on one desk.");
    await section.getByRole("tab", { name: /With AdFlo/ }).click();
    await expect(section.getByRole("tabpanel")).toContainText("AdFlo is the administrative layer.");
    await expect(section.getByTestId("admin-flow-diagram")).toContainText("Alongside");
  });

  test("the landing page has one h1, and the FAQ rows are comfortable to tap on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const heights = await page.locator("#faq summary").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(0);
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
  });

  test("the landing page keeps its hero and demo, and adds the story and demo request form below", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "The Administrative Operations Platform" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "From sign-up to organized: what to expect" })).toBeVisible();
    await page.getByRole("link", { name: "Talk to us about a larger team" }).first().click();
    const form = page.getByRole("form", { name: "Request a demo" });
    await expect(form).toBeVisible();
    for (const label of ["Full name", "Business email", "Company name", "Company size", "Message"]) {
      await expect(form.getByLabel(label)).toBeVisible();
    }
  });

  test("the product tour steps through the workflows and ends on the trial link", async ({ page }) => {
    await page.goto("/");
    const tour = page.getByRole("group", { name: "Product tour" });
    await tour.scrollIntoViewIfNeeded();
    await expect(tour.getByRole("button", { name: /Stay ahead of renewals/ })).toHaveAttribute("aria-current", "step");
    await tour.getByRole("button", { name: "Next" }).click();
    await expect(tour.getByRole("button", { name: /Find anything in one search/ })).toHaveAttribute("aria-current", "step");
    await tour.getByRole("button", { name: /Keep invoices in view/ }).click();
    await expect(tour.getByRole("button", { name: /Keep invoices in view/ })).toHaveAttribute("aria-current", "step");
    await expect(tour.getByRole("link", { name: "Reserve your free trial" })).toHaveAttribute("href", "/launch");
  });

  test("the office professionals notice links to its section, then leaves on its own", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    const notice = page.getByRole("link", { name: "Try AdFlo for Office Professionals" });
    await page.clock.runFor(2000);
    await expect(notice).toHaveAttribute("href", "#office-professionals");
    await page.clock.runFor(6000);
    await expect(notice).toHaveCount(0);
  });

  test("the landing page shows both editions and their prices", async ({ page }) => {
    await page.goto("/");
    const pricing = page.locator("#pricing");
    await expect(pricing.getByRole("heading", { name: "Two editions. One platform." })).toBeVisible();
    await expect(pricing).toContainText("$69");
    await expect(pricing).toContainText("$99");
    await expect(pricing).toContainText("$10 a month each");
    await expect(pricing).toContainText("$990 a year");
    await expect(pricing).toContainText("$690 a year");
    await expect(pricing).toContainText("$139 a month");
    await expect(pricing).toContainText("$109 a month");
    await expect(pricing).not.toContainText("one-time fee");
    await expect(pricing.getByRole("heading", { name: "Custom package" })).toBeVisible();
    await expect(pricing.getByRole("link", { name: "Request a custom quote" })).toBeVisible();
    for (const link of await pricing.getByRole("link", { name: "Reserve your free trial" }).all()) await expect(link).toHaveAttribute("href", "/launch");
    await expect(pricing.getByRole("link", { name: "Reserve your free trial" })).toHaveCount(2);
  });

  test("the demo request form sends to the server and confirms on the page", async ({ page }) => {
    let posted: Record<string, string> | null = null;
    await page.route("**/api/demo-request", async (route) => {
      posted = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    await page.goto("/");
    const form = page.getByRole("form", { name: "Request a demo" });
    await form.getByLabel("Full name").fill("Pat Lee");
    await form.getByLabel("Business email").fill("pat@example.com");
    await form.getByLabel("Company name").fill("Lee Co");
    await form.getByLabel("Company size").selectOption("1–10");
    await form.getByRole("button", { name: "Send message" }).click();
    await expect(form.getByRole("status")).toContainText("We received your request");
    expect(posted).toMatchObject({ name: "Pat Lee", email: "pat@example.com", company: "Lee Co" });
  });

  test("the hero rotates through real product screenshots with arrows, and the live demo opens on request", async ({ page }) => {
    await page.goto("/");
    const hero = page.getByRole("region", { name: "Product screenshots" });
    await expect(hero.getByRole("img", { name: /The AdFlo Dashboard, with sample data/ }).first()).toBeAttached();
    await expect(hero.getByText("See what needs attention first")).toBeVisible();
    await expect(page.getByText("No documents yet")).toHaveCount(0);
    await hero.getByRole("button", { name: "Next slide" }).click();
    await expect(hero.getByRole("img", { name: /Addy, the AdFlo assistant, preparing a draft invoice/ }).first()).toBeAttached();
    await expect(hero.getByText("Ask Addy to prepare it. You approve.")).toBeVisible();
    await hero.getByRole("button", { name: "Previous slide" }).click();
    await hero.getByRole("button", { name: "Previous slide" }).click();
    await expect(hero.getByRole("img", { name: /Invoices in AdFlo/ }).first()).toBeAttached(); // wraps round to the last one
    await page.locator("#live-demo").getByRole("button", { name: "Open the live demo" }).click();
    await expect(page.locator("#live-demo").getByRole("heading", { name: "E-Files" })).toBeVisible();
  });

  test("the tour shows six real screens, and on a phone they are phone-sized without sideways scrolling", async ({ page }) => {
    await page.goto("/");
    const tour = page.getByRole("group", { name: "Product tour" });
    await expect(tour.getByRole("listitem")).toHaveCount(6);
    await expect(tour.getByRole("img")).toHaveCount(1);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(tour.getByRole("img")).toHaveAttribute("alt", /on a phone/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the website buttons count anonymously", async ({ page }) => {
    const sent: string[] = [];
    await page.route("**/api/funnel", async (route) => { sent.push(String(route.request().postData())); await route.fulfill({ status: 204 }); });
    await page.goto("/");
    await page.getByRole("link", { name: "Talk to sales" }).first().click();
    await expect.poll(() => sent.some((b) => b.includes("cta_sales"))).toBe(true);
  });

  test("without a database it says so plainly and still works", async ({ page }) => {
    await page.goto("/app/overview");
    await expect(page.getByText("Preview", { exact: true })).toBeVisible();
    await expect(page.getByText("Not configured")).toHaveCount(0);
    await page.getByRole("navigation", { name: "Services" }).getByRole("link", { name: "Invoices", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("saved in this browser only");
  });

  test("Documents is the app's front page and starts empty, in the browser", async ({ page }) => {
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "E-Files", exact: true })).toBeVisible();
    await expect(page.getByText("No documents yet")).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: "not saved or uploaded anywhere" })).toBeVisible();
  });

  test("the landing page offers the 30-second walkthrough, click to play with nothing loaded up front", async ({ page }) => {
    await page.goto("/");
    const video = page.locator("#live-demo video");
    await video.scrollIntoViewIfNeeded();
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("src", "/videos/adflo-walkthrough-30s.mp4");
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video).not.toHaveAttribute("autoplay", /.*/);
    expect((await page.request.get("/videos/adflo-walkthrough-30s.mp4")).status()).toBe(200);
  });

  test("a first-time visitor's preview opens with the contractor sample, and clearing it sticks", async ({ browser, browserName }) => {
    // A fresh browser profile: the shared fixture opts out of the sample, a real first visitor has not.
    const context = await browser.newContext(renderOptions(browserName));
    const page = await context.newPage();
    await softenWebkit(page, browserName);
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "E-Files", exact: true })).toBeVisible();
    await expect(page.getByText("No documents yet")).toHaveCount(0);
    await expect(page.getByTestId("document-card").first()).toBeVisible();
    await page.getByRole("link", { name: "Invoices", exact: true }).first().click();
    await expect(page.getByText("INV-0201").first()).toBeVisible();
    await page.getByRole("link", { name: "Dashboard", exact: true }).first().click();
    await expect(page.getByTestId("sample-loaded")).toContainText("sample data (contractor)");
    await page.getByRole("button", { name: "Clear sample data" }).click();
    await expect(page.getByTestId("sample-loaded")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(page.getByTestId("sample-loaded")).toHaveCount(0);
    await context.close();
  });

  test("old /demo links still work by redirecting into the app", async ({ request }) => {
    const cases: [string, string][] = [
      ["/demo", "/app/overview"], ["/demo/overview", "/app/overview"], ["/demo/invoices", "/app/invoices"],
      ["/demo/file-reset", "/app/file-reset"], ["/demo/documents", "/app"],
    ];
    for (const [from, to] of cases) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(308);
      expect(new URL(res.headers().location, "http://x").pathname, from).toBe(to);
    }
  });

  test("the old demo pages are really gone, and a redirect lands on a working page", async ({ page }) => {
    await page.goto("/demo/vendors");
    await expect(page).toHaveURL(/\/app\/vendors$/);
    await expect(page.getByRole("heading", { level: 1, name: "Vendors" })).toBeVisible();
  });

  test("the sign-in page is still there for when a database is connected", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in to your account" })).toBeVisible();
    await expect(page.getByText("Welcome back. Log in to continue.")).toBeVisible();
  });
});
