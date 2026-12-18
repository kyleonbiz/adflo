#!/usr/bin/env node
/**
 * Records the captioned setup-guide videos shown on Help & Training.
 *
 * Source: src/lib/help/guide.json (each guide's "scenes": an optional path to open, an optional click, optional fill fields, optional selectors to hide, then a caption held for some seconds).
 * Output, per guide, in public/guide/:
 *   <id>.mp4   silent H.264 video, 1440 x 900, with the caption burned in at the bottom
 *   <id>.vtt   WebVTT captions with the same text and timing (the page loads it as a caption track)
 *   <id>.jpg   poster frame
 *
 * Run it against the app in preview mode (no Supabase variables, so it uses sample records held in the browser):
 *   NEXT_PUBLIC_E2E_SEED=1 NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= NEXT_PUBLIC_SUPABASE_ANON_KEY= npx next dev -p 3101
 *   node scripts/record-guide-videos.mjs                 # every guide
 *   node scripts/record-guide-videos.mjs invoices team   # only these guide ids
 *
 * Needs ffmpeg on the PATH and Playwright's Chromium (it is used from /opt/pw-browsers when present).
 * The base URL comes from GUIDE_BASE_URL (default http://localhost:3101).
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "guide");
const BASE = process.env.GUIDE_BASE_URL ?? "http://localhost:3101";
const CHROMIUM = "/opt/pw-browsers/chromium";
const WIDTH = 1440;
const HEIGHT = 900;
const LEAD_IN = 0.4; // seconds of the recording kept before the first caption

const guide = JSON.parse(await readFile(join(ROOT, "src", "lib", "help", "guide.json"), "utf8"));
const only = new Set(process.argv.slice(2));
const guides = guide.guides.filter((g) => only.size === 0 || only.has(g.id));
if (guides.length === 0) {
  console.error("No guide matches:", [...only].join(", "));
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Caption overlay drawn into the page, so the recording carries the same text as the VTT track. */
const SET_CAPTION = (text) => {
  let el = document.getElementById("guide-caption");
  if (!el) {
    el = document.createElement("div");
    el.id = "guide-caption";
    Object.assign(el.style, {
      position: "fixed", left: "50%", bottom: "40px", transform: "translateX(-50%)", zIndex: "2147483647",
      maxWidth: "980px", padding: "14px 24px", borderRadius: "12px", background: "rgba(11,16,48,0.9)",
      color: "#fff", font: "600 22px/1.35 system-ui, -apple-system, Segoe UI, sans-serif", textAlign: "center",
      pointerEvents: "none", boxShadow: "0 8px 30px rgba(0,0,0,0.25)",
    });
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = text ? "block" : "none";
};

async function waitForPage(page) {
  // Development compiles a route the first time it is visited, so allow a long wait for the first heading.
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 180_000 });
  await sleep(700);
}

/**
 * Clicks the button, link or tab with this name. Start the name with "tab:", "button:" or "link:" to say which, when the
 * same words are also in the menu ("tab:Invoices" is the Reporting tab, not the Invoices link). A name may be only its
 * start ("Export CSV" also matches "Export CSV (6)").
 */
async function clickByName(page, spec) {
  const m = /^(tab|button|link):(.*)$/.exec(spec);
  const roles = m ? [m[1]] : ["button", "link", "tab"];
  const name = m ? m[2] : spec;
  const exact = roles.map((r) => page.getByRole(r, { name, exact: true }));
  const prefix = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  const loose = roles.map((r) => page.getByRole(r, { name: prefix }));
  const target = exact.reduce((a, b) => a.or(b)).first();
  if (await target.isVisible().catch(() => false)) {
    await target.click({ timeout: 8_000 });
  } else {
    await loose.reduce((a, b) => a.or(b)).first().click({ timeout: 8_000 });
  }
  await sleep(900);
}

const vttTime = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), sec = Math.floor((ms % 60_000) / 1000), r = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(sec)}.${p(r, 3)}`;
};

function run(cmd, args) {
  return new Promise((ok, fail) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => (code === 0 ? ok() : fail(new Error(`${cmd} exited ${code}: ${err.slice(-400)}`))));
  });
}

async function recordGuide(browser, g, tmp) {
  const dir = join(tmp, g.id);
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  // Screencast: Chrome sends a frame whenever the page changes. Each frame is kept with the time it arrived, so the
  // video plays at the real pace and the captions (timed against the same clock) line up with it.
  const frames = [];
  let writes = Promise.resolve();
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    const i = frames.length;
    const file = join(dir, `f${String(i).padStart(6, "0")}.jpg`);
    frames.push({ t: Date.now() / 1000, file });
    writes = writes.then(() => writeFile(file, Buffer.from(data, "base64")));
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });

  const cues = [];
  let poster = null;
  for (const scene of g.scenes) {
    // A scene with no path carries on from the page the last scene left open (for example to save a form it filled in).
    if (scene.path) {
      await page.goto(BASE + scene.path, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await waitForPage(page);
    }
    // "hide" removes page furniture that only shows in preview mode (for example the demo-mode note on the sign-in form).
    for (const selector of scene.hide ?? []) await page.addStyleTag({ content: `${selector} { display: none !important; }` });
    if (scene.click) {
      try {
        await clickByName(page, scene.click);
      } catch (e) {
        console.warn(`  [${g.id}] could not click "${scene.click}": ${e.message.split("\n")[0]}`);
      }
    }
    // "fill" types into the open form, one field at a time, so the viewer sees what to enter.
    for (const f of scene.fill ?? []) {
      try {
        await page.getByLabel(f.label, { exact: true }).first().pressSequentially(f.value, { delay: 45 });
      } catch (e) {
        console.warn(`  [${g.id}] could not fill "${f.label}": ${e.message.split("\n")[0]}`);
      }
    }
    const start = Date.now() / 1000;
    await page.evaluate(SET_CAPTION, scene.caption);
    if (!poster) poster = await page.screenshot({ type: "jpeg", quality: 82 });
    await sleep(scene.seconds * 1000);
    const end = Date.now() / 1000;
    await page.evaluate(SET_CAPTION, "");
    cues.push({ start, end, text: scene.caption });
  }
  await cdp.send("Page.stopScreencast").catch(() => {});
  await sleep(300);
  await writes;
  await page.close();
  await context.close();

  // Cut the lead-in (page loads before the first caption) and stop a second after the last caption.
  const offset = Math.max(0, cues[0].start - LEAD_IN);
  const duration = cues[cues.length - 1].end + 1 - offset;
  // Each frame holds until the next one arrives; the last frame holds to the end of the video.
  const lines = [];
  frames.forEach((f, i) => {
    const s = Math.max(0, f.t - offset);
    const e = Math.min(duration, i + 1 < frames.length ? frames[i + 1].t - offset : duration);
    if (e <= s) return;
    lines.push(`file '${f.file}'`, `duration ${(e - s).toFixed(3)}`);
  });
  lines.push(`file '${frames[frames.length - 1].file}'`); // the concat demuxer repeats the final file with no duration
  const list = join(dir, "frames.txt");
  await writeFile(list, lines.join("\n") + "\n");

  const mp4 = join(OUT, `${g.id}.mp4`);
  await run("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
    "-vf", `fps=25,format=yuv420p`, "-an",
    "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-movflags", "+faststart", "-t", duration.toFixed(3), mp4,
  ]);

  const vtt = ["WEBVTT", "", ...cues.flatMap((c, i) => [
    String(i + 1),
    `${vttTime(c.start - offset)} --> ${vttTime(c.end - offset)}`,
    c.text,
    "",
  ])].join("\n");
  await writeFile(join(OUT, `${g.id}.vtt`), vtt);
  await writeFile(join(OUT, `${g.id}.jpg`), poster);
  console.log(`  ${g.id}: ${duration.toFixed(1)}s, ${cues.length} captions, ${frames.length} frames`);
}

await mkdir(OUT, { recursive: true });
const tmp = await mkdtemp(join(tmpdir(), "adflo-guide-"));
const browser = await chromium.launch({
  executablePath: existsSync(CHROMIUM) ? CHROMIUM : undefined,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
try {
  // Visit each route once first so the development server compiles it before anything is recorded.
  const paths = [...new Set(guides.flatMap((g) => g.scenes.map((s) => s.path).filter(Boolean)))];
  const warm = await (await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT } })).newPage();
  for (const p of paths) {
    await warm.goto(BASE + p, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await waitForPage(warm);
  }
  console.log(`Warmed ${paths.length} routes. Recording ${guides.length} guide(s) to ${OUT}`);
  for (const g of guides) {
    await recordGuide(browser, g, tmp);
  }
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
