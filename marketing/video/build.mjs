// Builds the marketing video for each AdFlo module, in the style of the homepage walkthrough:
// white logo intro, a continuous recording of the real app (visible cursor clicking through the sidebar), pill captions, music, end card.
//   node marketing/video/build.mjs [slug ...]        (no slugs = all modules)
// Needs: the app running in preview mode on BASE (start it WITHOUT Supabase variables and with DMS_ALLOW_DEV_MODE=true),
// Playwright's Chromium (plus an ffmpeg at /opt/pw-browsers/ffmpeg-<n>/ffmpeg-linux for its video recorder), ffmpeg and ffprobe.
// Outputs go to marketing/videos/<folder>/ (video, SRT and VTT captions, thumbnail, script and upload copy).
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, writeFileSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MODULES, PRODUCT_LINE } from "./modules.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const OUT = path.join(ROOT, "marketing", "videos");
const WORK = process.env.WORK || "/tmp/claude-0/s/619029385021/scratchpad/adflo-video";
const BASE = process.env.BASE || "http://localhost:3113";
const CHROME = process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium";
const W = 1920, H = 1080, VW = 1440, VH = 810; // the app is recorded at 1440x810 and shown at 1920x1080
const INTRO = 3.2, SCENE = 6.5, END = 3.6, XF = 0.4;
const MAIN = SCENE * 4;
const TOTAL = INTRO + MAIN + END - 2 * XF;
const MAIN_START = INTRO - XF; // where the recording starts on the final timeline

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).toString();
const ff = (args, cwd) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n, l = 2) => String(n).padStart(l, "0");
const ts = (sec, sep) => { const ms = Math.round(sec * 1000); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor((ms % 3600000) / 60000))}:${pad(Math.floor((ms % 60000) / 1000))}${sep}${pad(ms % 1000, 3)}`; };
const logo = (file) => `data:image/png;base64,${readFileSync(path.join(ROOT, "public", file)).toString("base64")}`;

// ---------- cards (white, like the homepage walkthrough intro) ----------
const cardCss = `html,body{margin:0;width:1920px;height:1080px;background:#fff;font-family:Inter,sans-serif;color:#0b1437;overflow:hidden}
  .wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
  img{width:620px;height:auto}.t{font-size:78px;font-weight:800;letter-spacing:-1.5px;margin-top:54px}
  .s{font-size:36px;color:#5b6786;margin-top:22px;max-width:1300px;line-height:1.35}.e{font-size:26px;letter-spacing:4px;text-transform:uppercase;color:#1363e8;font-weight:600;margin-top:46px}
  .u{font-size:44px;font-weight:700;color:#1363e8;margin-top:50px}`;
const introHtml = (m) => `<!doctype html><html><head><meta charset="utf-8"><style>${cardCss}</style></head><body><div class="wrap">
  <img src="${logo("logo-wordmark.png")}"><div class="t">${m.title.replace(/&/g, "&amp;")}</div><div class="s">${m.subtitle}</div>
  <div class="e">Administrative Operations Platform</div></div></body></html>`;
const endHtml = () => `<!doctype html><html><head><meta charset="utf-8"><style>${cardCss}</style></head><body><div class="wrap">
  <img src="${logo("logo-wordmark.png")}"><div class="t" style="font-size:64px">The Administrative Operations Platform</div>
  <div class="s">For contractors and property managers</div><div class="u">adflo.pro</div></div></body></html>`;

// ---------- caption pill (dark navy, rounded, bold white, as on the homepage) ----------
const pillHtml = (text) => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}
  #w{display:inline-block;padding:34px}
  #p{display:inline-block;background:#1b2340;color:#fff;font:600 44px/1.2 Inter,sans-serif;padding:24px 44px;border-radius:26px;box-shadow:0 12px 34px rgba(5,10,40,.38);white-space:nowrap}
  </style></head><body><div id="w"><div id="p">${text.replace(/&/g, "&amp;")}</div></div></body></html>`;

async function shot(browser, html, file, selector) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (selector) await page.locator(selector).screenshot({ path: file, omitBackground: true }); else await page.screenshot({ path: file });
  await ctx.close();
}

// ---------- music bed: a soft synthesized pad (no licensed audio). Swap in any track by replacing music.wav ----------
function makeMusic(file) {
  if (existsSync(file)) return;
  const chords = [[130.81, 164.81, 196.0, 246.94], [110.0, 164.81, 196.0, 261.63], [87.31, 174.61, 220.0, 261.63], [98.0, 146.83, 196.0, 246.94]];
  const len = 9, args = [], fc = [];
  chords.forEach((notes, c) => notes.forEach((f) => args.push("-f", "lavfi", "-i", `sine=frequency=${f}:duration=${len}:sample_rate=48000`)));
  chords.forEach((_, c) => fc.push(`${[0, 1, 2, 3].map((n) => `[${c * 4 + n}:a]`).join("")}amix=inputs=4:normalize=0,afade=t=in:d=1.5,afade=t=out:st=${len - 1.5}:d=1.5[c${c}]`));
  fc.push(`${chords.map((_, c) => `[c${c}]`).join("")}concat=n=4:v=0:a=1,lowpass=f=1500,aecho=0.8:0.7:450|800:0.35|0.25,aformat=channel_layouts=stereo[out]`);
  ff([...args, "-filter_complex", fc.join(";"), "-map", "[out]", file]);
}

// ---------- recording: one continuous take, cursor visible ----------
const cursorScript = () => {
  const make = () => {
    if (document.getElementById("__cur")) return;
    const c = document.createElement("div");
    c.id = "__cur";
    c.style.cssText = "position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;will-change:transform";
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 9.5-6.6 1.4 4 7.1-2.8 1.6-4-7.2L4 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    const set = (x, y) => { c.style.transform = `translate(${x}px,${y}px)`; try { sessionStorage.setItem("__curpos", JSON.stringify([x, y])); } catch {} };
    const p = JSON.parse(sessionStorage.getItem("__curpos") || "[760,420]");
    set(p[0], p[1]);
    addEventListener("mousemove", (e) => set(e.clientX, e.clientY), true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.style.cssText = `position:fixed;left:${e.clientX - 20}px;top:${e.clientY - 20}px;width:40px;height:40px;border-radius:50%;border:3px solid rgba(19,99,232,.85);pointer-events:none;z-index:2147483646`;
      document.documentElement.appendChild(r);
      r.animate([{ transform: "scale(.4)", opacity: 1 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 520, easing: "ease-out" }).finished.then(() => r.remove());
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", make); else make();
};

async function recordModule(browser, m, webmOut) {
  const ctx = await browser.newContext({
    storageState: path.join(WORK, "state.json"),
    viewport: { width: VW, height: VH },
    recordVideo: { dir: path.dirname(webmOut), size: { width: VW, height: VH } },
  });
  await ctx.addInitScript(cursorScript);
  const page = await ctx.newPage();
  let cx = 760, cy = 420;
  const created = Date.now();
  await page.goto(`${BASE}/app/overview`, { waitUntil: "networkidle" });
  await sleep(700);
  const t0 = Date.now();
  const ss = (t0 - created) / 1000;
  const until = (sec) => sleep(Math.max(0, t0 + sec * 1000 - Date.now()));

  const glide = async (x, y, ms) => {
    const sx = cx, sy = cy, start = Date.now();
    for (;;) {
      const k = Math.min(1, (Date.now() - start) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e);
      if (k >= 1) break;
      await sleep(10);
    }
    cx = x; cy = y;
  };
  const find = async (text) => {
    for (const loc of [
      page.getByRole("button", { name: text, exact: true }), page.getByRole("link", { name: text, exact: true }),
      page.getByText(text, { exact: false }),
    ]) {
      const v = loc.filter({ visible: true }).first();
      if (await v.count().catch(() => 0)) return v;
    }
    return null;
  };
  const centre = async (loc) => {
    await loc.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
    const b = await loc.boundingBox({ timeout: 1500 }).catch(() => null);
    if (!b || b.y < 60 || b.y + b.height > VH - 10 || b.x < 0 || b.x + b.width > VW) return null;
    return { x: b.x + Math.min(b.width / 2, 120), y: b.y + b.height / 2 };
  };
  const click = async () => { await page.mouse.down(); await sleep(70); await page.mouse.up(); };
  const smoothScroll = (to, ms) => page.evaluate(async ({ to, ms }) => {
    const sc = [document.scrollingElement, ...document.querySelectorAll("main, div")].find((el) => el && el.scrollHeight > el.clientHeight + 40 && (el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowY)));
    if (!sc) return;
    const start = sc.scrollTop, t = performance.now();
    await new Promise((res) => { const step = (n) => { const k = Math.min(1, (n - t) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; sc.scrollTop = start + (to - start) * e; k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  }, { to, ms });

  for (let i = 0; i < 4; i++) {
    const sc = m.scenes[i];
    await until(i * SCENE);
    const navLabel = typeof sc.nav === "string" ? sc.nav : sc.nav || i === 0 ? m.sidebar : null;
    if (navLabel) {
      const link = page.locator("aside, nav").getByRole("link", { name: navLabel, exact: true }).first();
      await link.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      const b = await link.boundingBox({ timeout: 2000 }).catch(() => null);
      if (b) { await glide(b.x + b.width / 2, b.y + b.height / 2, 1000); await click(); await page.waitForLoadState("networkidle").catch(() => {}); await sleep(500); }
    }
    for (const h of sc.hover || []) { const loc = await find(h); const p = loc && (await centre(loc)); if (p) { await glide(p.x, p.y, 750); await sleep(550); } }
    for (const c of sc.click || []) {
      const loc = await find(c); const p = loc && (await centre(loc));
      if (!p) continue;
      await glide(p.x, p.y, 800); await click(); await sleep(1300);
      if (await page.getByRole("dialog").count()) { await page.keyboard.press("Escape"); await sleep(300); }
      await page.waitForLoadState("networkidle").catch(() => {});
    }
    if (sc.scroll !== undefined) await smoothScroll(sc.scroll, 2000);
    await until((i + 1) * SCENE);
  }
  const video = page.video();
  await page.close();
  await ctx.close();
  copyFileSync(await video.path(), webmOut);
  return ss;
}

async function seedSampleData(browser) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/app/setup?tab=demo`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /contractor sample/i }).first().click();
  await page.waitForTimeout(1200);
  const replace = page.getByRole("button", { name: "Replace my records" });
  if (await replace.isVisible().catch(() => false)) await replace.click();
  await page.waitForTimeout(800);
  await ctx.storageState({ path: path.join(WORK, "state.json") });
  await ctx.close();
}

async function buildModule(browser, m) {
  const dir = path.join(WORK, m.slug);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const outDir = path.join(OUT, m.folder);
  mkdirSync(outDir, { recursive: true });
  const base = `adflo-${m.slug}`;

  await shot(browser, introHtml(m), path.join(dir, "intro.png"));
  await shot(browser, endHtml(), path.join(dir, "end.png"));
  const caps = m.scenes.map((s, k) => ({ text: s.caption, start: MAIN_START + k * SCENE + 0.5, end: MAIN_START + (k + 1) * SCENE - 0.3, png: path.join(dir, `cap-${k}.png`) }));
  for (const c of caps) await shot(browser, pillHtml(c.text), c.png, "#w");

  const webm = path.join(dir, "take.webm");
  const ss = await recordModule(browser, m, webm);

  const music = path.join(WORK, "music.wav");
  makeMusic(music);

  const inputs = ["-loop", "1", "-framerate", "30", "-t", INTRO.toFixed(2), "-i", path.join(dir, "intro.png"),
    "-ss", ss.toFixed(3), "-t", MAIN.toFixed(2), "-i", webm,
    "-loop", "1", "-framerate", "30", "-t", END.toFixed(2), "-i", path.join(dir, "end.png"),
    ...caps.flatMap((c) => ["-loop", "1", "-framerate", "30", "-t", (c.end - c.start).toFixed(2), "-i", c.png]),
    "-i", music];
  const norm = "fps=30,format=yuv420p,setsar=1";
  const fc = [
    `[0:v]scale=${W}:${H},${norm}[i]`,
    `[1:v]scale=${W}:${H}:flags=lanczos,${norm},setpts=PTS-STARTPTS[m]`,
    `[2:v]scale=${W}:${H},${norm}[e]`,
    `[i][m]xfade=transition=fade:duration=${XF}:offset=${(INTRO - XF).toFixed(2)}[x1]`,
    `[x1][e]xfade=transition=fade:duration=${XF}:offset=${(INTRO + MAIN - 2 * XF).toFixed(2)}[v0]`,
  ];
  caps.forEach((c, k) => {
    const len = c.end - c.start;
    fc.push(`[${3 + k}:v]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,fade=t=out:st=${(len - 0.3).toFixed(2)}:d=0.3:alpha=1,setpts=PTS+${c.start.toFixed(2)}/TB[c${k}]`);
    fc.push(`[v${k}][c${k}]overlay=x=(W-w)/2:y=H-h-26:enable='between(t,${c.start.toFixed(2)},${c.end.toFixed(2)})':format=auto[v${k + 1}]`);
  });
  fc.push(`[${3 + caps.length}:a]atrim=0:${TOTAL.toFixed(2)},afade=t=in:d=1.5,afade=t=out:st=${(TOTAL - 2.5).toFixed(2)}:d=2.5,loudnorm=I=-20:TP=-2[aout]`);
  const video = path.join(outDir, `${base}-16x9-captioned.mp4`);
  ff([...inputs, "-filter_complex", fc.join(";"), "-map", `[v${caps.length}]`, "-map", "[aout]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-t", TOTAL.toFixed(2), "-movflags", "+faststart", video]);

  // captions as SRT and VTT, with the title and end card lines included
  const cues = [
    { start: 0.4, end: INTRO - 0.2, text: `AdFlo ${m.title}: ${m.subtitle}` },
    ...caps.map((c) => ({ start: c.start, end: c.end, text: c.text })),
    { start: INTRO + MAIN - XF + 0.3, end: TOTAL - 0.1, text: "AdFlo, the Administrative Operations Platform. adflo.pro" },
  ];
  writeFileSync(path.join(outDir, `${base}-captions.srt`), cues.map((c, i) => `${i + 1}\n${ts(c.start, ",")} --> ${ts(c.end, ",")}\n${c.text}\n`).join("\n"));
  writeFileSync(path.join(outDir, `${base}-captions.vtt`), `WEBVTT\n\n` + cues.map((c, i) => `${i + 1}\n${ts(c.start, ".")} --> ${ts(c.end, ".")}\n${c.text}\n`).join("\n"));
  ff(["-i", path.join(dir, "intro.png"), "-vf", "scale=1280:720", "-q:v", "2", path.join(outDir, `${base}-thumbnail.jpg`)]);
  writeFileSync(path.join(outDir, `${base}-script.md`), scriptMd(m));
  writeFileSync(path.join(outDir, "upload-copy.md"), uploadCopy(m, base));
  return { video };
}

function scriptMd(m) {
  const rows = m.scenes.map((s, k) => {
    const acts = [(k === 0 || s.nav) ? `clicks "${typeof s.nav === "string" ? s.nav : m.sidebar}" in the sidebar` : "", s.hover ? `points at ${s.hover.map((h) => `"${h}"`).join(", ")}` : "", s.click ? `clicks ${s.click.map((h) => `"${h}"`).join(", ")}` : "", s.scroll !== undefined ? (s.scroll ? `scrolls down` : "scrolls back to the top") : ""].filter(Boolean).join("; ");
    return `| ${(MAIN_START + k * SCENE).toFixed(1)}s | ${acts} | ${s.caption} |`;
  });
  return `# ${m.title}: video script

Length: ${TOTAL.toFixed(0)} seconds. Format: 16:9, 1920 x 1080, captions burned in (dark pill, as on the homepage walkthrough), music bed, SRT and VTT files alongside.

| Start | Cursor on the real screen | Caption |
|---|---|---|
| 0.0s | White logo intro: "${m.title}" | ${m.subtitle} |
${rows.join("\n")}
| ${(INTRO + MAIN - 2 * XF).toFixed(1)}s | End card | AdFlo, the Administrative Operations Platform. adflo.pro |

Every screen is the real app in preview mode with sample data. No real customer, license number or address appears.

## Positioning
${PRODUCT_LINE}
`;
}

function uploadCopy(m, base) {
  const title = `AdFlo ${m.title}: Administrative Operations Platform`;
  const desc = `${m.desc}\n\n${PRODUCT_LINE}\n\nLearn more at https://adflo.pro`;
  const tags = ["AdFlo", "Administrative Operations Platform", "contractor software", "property management software", "business administration", m.title].join(", ");
  return `# ${m.title}: upload copy

Files in this folder:
- \`${base}-16x9-captioned.mp4\`: the video, captions burned in. Use this file for all three platforms.
- \`${base}-captions.srt\` and \`${base}-captions.vtt\`: caption files, for platforms that ask for them.
- \`${base}-thumbnail.jpg\`: 1280 x 720 thumbnail.
- \`${base}-script.md\`: what happens on screen, scene by scene.

## YouTube
- **Title** (${title.length} characters): ${title}
- **Description**:

${desc}

- **Tags**: ${tags}
- **Captions**: upload \`${base}-captions.srt\` under Subtitles. The burned-in captions also show for everyone.
- **Thumbnail**: \`${base}-thumbnail.jpg\`.

## Facebook
- **Post text**: ${m.title} in AdFlo. ${m.subtitle} ${m.desc} Learn more at https://adflo.pro #AdFlo #ContractorLife #PropertyManagement
- **Video**: upload \`${base}-16x9-captioned.mp4\`, then add \`${base}-captions.srt\` as captions in the video settings.
- **Link**: https://adflo.pro

## Google (YouTube-hosted video, for Google Ads and Display)
- **Headline** (30 characters max): ${`AdFlo ${m.title}`.slice(0, 30)}
- **Long headline** (90 characters max): ${`${m.subtitle} AdFlo keeps your admin in order.`.slice(0, 90)}
- **Description**: ${m.desc}
- **Captions**: \`${base}-captions.vtt\`.
- **Setup**: upload the video to YouTube (unlisted is fine), then use its link in Google Ads.
- **Destination**: https://adflo.pro
`;
}

async function main() {
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const only = new Set(process.argv.slice(2));
  const browser = await chromium.launch({ executablePath: CHROME });
  if (!existsSync(path.join(WORK, "state.json"))) await seedSampleData(browser);
  for (const m of MODULES) {
    if (only.size && !only.has(m.slug)) continue;
    console.log(`building ${m.slug} ...`);
    const r = await buildModule(browser, m);
    console.log(`  done: ${path.basename(r.video)}`);
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
