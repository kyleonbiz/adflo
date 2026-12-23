// Renders the Meta ad images from the real product screenshots in public/screenshots.
// Usage: node scripts/meta-ads/build.mjs   (needs playwright; output: docs/meta-ads/*.png)
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = path.join(root, "docs/meta-ads");
mkdirSync(out, { recursive: true });
const b64 = (p) => `data:image/png;base64,${readFileSync(path.join(root, p)).toString("base64")}`;
const logo = b64("public/logo-wordmark-light.png");

// Copy matches docs/advertising-content.md, section 2. Screens are the sample-data captures.
const ADS = [
  { id: "a-renewal", shot: "public/screenshots/licenses-phone.png", y0: 805, s: 1.03,
    h: "Your license renews in 30 days.",
    p: "AdFlo keeps every renewal in one place and reminds you before anything lapses." },
  { id: "b-office", shot: "public/screenshots/search-phone.png", y0: 100, s: 0.96,
    h: "Where is the certificate of insurance?",
    p: "One record for licenses, warranties, equipment and deadlines. The answer is a search, not a phone call." },
  { id: "c-boundary", shot: "public/screenshots/routines-phone.png", y0: 222, s: 1.03,
    h: "The admin your other software skips.",
    p: "Accounting handles the books. Project software handles the jobs. AdFlo handles the licenses, insurance, equipment and records." },
  { id: "d-equipment", shot: "public/screenshots/equipment-phone.png", y0: 200, s: 1.03,
    h: "Which truck has the ladder rack?",
    p: "Every tool, vehicle and key gets its own record, with its paperwork attached." },
];
const FORMATS = {
  feed: { w: 1080, h: 1350, logoTop: 72, headTop: 160, panelTop: 640, panelBottomGap: 0, round: "26px 26px 0 0" },
  story: { w: 1080, h: 1920, logoTop: 250, headTop: 350, panelTop: 860, panelBottomGap: 340, round: "26px" },
};

const html = (ad, f) => {
  const pw = Math.round(780 * ad.s);
  const ph = f.h - f.panelTop - f.panelBottomGap;
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${f.w}px;height:${f.h}px;background:#060d38;color:#fff;font-family:Inter,'Inter Display',system-ui,sans-serif;position:relative;overflow:hidden}
.logo{position:absolute;left:72px;top:${f.logoTop}px;height:46px}
.t{position:absolute;left:72px;right:72px;top:${f.headTop}px}
.h{font-size:84px;line-height:1.04;font-weight:700;letter-spacing:-0.025em}
.p{margin-top:30px;margin-right:40px;font-size:33px;line-height:1.35;color:#c4cdea;font-weight:400}
.tag{position:absolute;right:72px;top:${f.panelTop - 40}px;font-size:21px;color:#8e9bc9;letter-spacing:0.01em}
.panel{position:absolute;left:${(f.w - pw) / 2}px;top:${f.panelTop}px;width:${pw}px;height:${ph}px;overflow:hidden;border-radius:${f.round};background:#f5f7fb}
.panel img{display:block;width:${pw}px;margin-top:${-ad.y0 * ad.s}px}
</style>
<img class="logo" src="${logo}">
<div class="t"><div class="h">${ad.h}</div><div class="p">${ad.p}</div></div>
<div class="tag">Sample data</div>
<div class="panel"><img src="${b64(ad.shot)}"></div>`;
};

const browser = await chromium.launch();
for (const [fname, f] of Object.entries(FORMATS)) {
  const page = await browser.newPage({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 1 });
  for (const ad of ADS) {
    await page.setContent(html(ad, f));
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(out, `meta-${ad.id}-${fname}-${f.w}x${f.h}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
}
await browser.close();
