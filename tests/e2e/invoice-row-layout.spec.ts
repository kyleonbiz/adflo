import { expect, test } from "./fixtures";

/** The invoice's own text (number, client, due date, amount) and its action buttons must never sit on top of each other. */
const SIZES = [{ width: 1700, height: 900 }, { width: 1280, height: 800 }, { width: 1024, height: 800 }, { width: 820, height: 1000 }, { width: 390, height: 844 }];

for (const size of SIZES) {
  test(`invoice rows: amounts are not covered by the action buttons at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/app/invoices");
    const cards = page.getByTestId("invoice-card");
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      const all = await card.getByRole("button").evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        return { label: el.getAttribute("aria-label") ?? el.textContent ?? "", x: r.x, y: r.y, w: r.width, h: r.height };
      }));
      const info = all.find((b) => /^View /.test(b.label));
      expect(info, `card ${i} has its View area`).toBeTruthy();
      const li = await card.boundingBox();
      for (const b of all.filter((x) => x !== info && x.w > 0)) {
        const overlapX = Math.min(info!.x + info!.w, b.x + b.w) - Math.max(info!.x, b.x);
        const overlapY = Math.min(info!.y + info!.h, b.y + b.h) - Math.max(info!.y, b.y);
        expect(overlapX > 1 && overlapY > 1, `"${b.label.trim()}" overlaps the invoice text in card ${i} at ${size.width}px`).toBe(false);
        expect(b.x, `"${b.label.trim()}" pokes out the left of card ${i} at ${size.width}px`).toBeGreaterThanOrEqual(li!.x - 1);
        expect(b.x + b.w, `"${b.label.trim()}" pokes out the right of card ${i} at ${size.width}px`).toBeLessThanOrEqual(li!.x + li!.width + 1);
      }
    }
  });
}
