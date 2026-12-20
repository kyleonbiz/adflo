#!/usr/bin/env node
/**
 * Records the captioned setup-guide videos shown on Help & Training.
 *
 * A scene may carry "nav" (a menu link the pointer clicks to arrive, with "path" as the page it lands on) and "actions": [{"move": target}, {"click": target}, {"scroll": pixels}, {"wait": seconds}], run while its caption is up.
 * GUIDE_SCALE renders a window of GUIDE_W x GUIDE_H at that scale (1760 x 990 at 1.0909 gives 1920 x 1080; the whole menu then clears the footer button).
 * Source: src/lib/help/guide.json (each guide's "scenes": an optional path to open, an optional click, optional fill fields, optional selectors to hide, then a caption held for some seconds).
 * Output, per guide, in public/guide/:
 *   <id>.mp4   H.264 video, 1440 x 900, with the caption burned in at the bottom and a spoken narration of it (AAC)
 *   <id>.vtt   WebVTT captions with the same text and timing (the page loads it as a caption track)
 *   <id>.jpg   poster frame
 *
 * Run it against the app in preview mode (no Supabase variables, so it uses sample records held in the browser):
 *   NEXT_PUBLIC_E2E_SEED=1 NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= NEXT_PUBLIC_SUPABASE_ANON_KEY= npx next dev -p 3101
 *   node scripts/record-guide-videos.mjs                 # every guide
 *   node scripts/record-guide-videos.mjs invoices team   # only these guide ids
 *
 * After recording, node scripts/add-music.mjs public/guide/*.mp4 lays the walkthrough music quietly under the narration.
 * Needs ffmpeg on the PATH and Playwright's Chromium (it is used from /opt/pw-browsers when present).
 * The base URL comes from GUIDE_BASE_URL (default http://localhost:3101).
 * GUIDE_SCENES, GUIDE_OUT, GUIDE_W and GUIDE_H point it at another scenes file, output folder and size (scripts/site-videos.json records the homepage videos into public/videos at 1920 x 1080).
 *
 * Narration is synthesized speech from Piper (https://github.com/OHF-Voice/piper1-gpl), read from the same text as the caption:
 *   python3 -m venv /path/tts && /path/tts/bin/pip install piper-tts
 *   download en_US-lessac-medium.onnx and its .onnx.json from https://huggingface.co/rhasspy/piper-voices (en/en_US/lessac/medium)
 *   GUIDE_TTS_PYTHON=/path/tts/bin/python GUIDE_TTS_VOICE=/path/en_US-lessac-medium.onnx node scripts/record-guide-videos.mjs
 * Each scene is held until its line has been spoken. With neither variable set the videos are silent, as before.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.GUIDE_OUT ? resolve(process.env.GUIDE_OUT) : join(ROOT, "public", "guide");
const BASE = process.env.GUIDE_BASE_URL ?? "http://localhost:3101";
const CHROMIUM = "/opt/pw-browsers/chromium";
const WIDTH = Number(process.env.GUIDE_W ?? 1440);
const HEIGHT = Number(process.env.GUIDE_H ?? 900);
const SCALE = Number(process.env.GUIDE_SCALE ?? 1); // window is WIDTH x HEIGHT; frames are SCALE times larger
const LEAD_IN = 0.4; // seconds of the recording kept before the first caption
const TTS_PYTHON = process.env.GUIDE_TTS_PYTHON;
const TTS_VOICE = process.env.GUIDE_TTS_VOICE;
const NARRATE = Boolean(TTS_PYTHON && TTS_VOICE);
const SPEECH_PAD = 0.8; // seconds a scene stays up after its line has been spoken
const SPEECH_LEAD = 0.15; // seconds after the caption appears before the voice starts

/** The caption as it should be spoken: product words and file types a speech engine would otherwise mangle. */
const spoken = (text) => text
  .replace(/\.ics\b/g, " dot I C S")
  .replace(/\bCSV\b/g, "C S V")
  .replace(/\bHVAC\b/g, "H V A C")
  .replace(/E-Files/g, "E Files")
  .replace(/90\+/g, "90 or more")
  .replace(/&/g, "and");

const guide = JSON.parse(await readFile(process.env.GUIDE_SCENES ? resolve(process.env.GUIDE_SCENES) : join(ROOT, "src", "lib", "help", "guide.json"), "utf8"));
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
      maxWidth: "980px", padding: "14px 24px", borderRadius: "12px", background: "#0b1030",
      color: "#fff", font: "600 22px/1.35 system-ui, -apple-system, Segoe UI, sans-serif", textAlign: "center",
      pointerEvents: "none",
    });
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.display = text ? "block" : "none";
};

/** Drawn into every page: the screencast does not capture the real pointer, so a copy follows the mouse events Playwright sends. Its place survives a full page load. */
const POINTER_SCRIPT = () => {
  const boot = () => {
    if (document.getElementById("guide-cursor")) return;
    const st = document.createElement("style");
    st.textContent = "nextjs-portal, [data-testid=addy-launcher] { display: none !important; }";
    document.documentElement.appendChild(st);
    const el = document.createElement("div");
    el.id = "guide-cursor";
    el.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L9.6 19z" fill="#fff" stroke="#0b1030" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    let at = [innerWidth * 0.92, innerHeight * 0.14];
    try { const saved = sessionStorage.getItem("guide-cursor"); if (saved) at = JSON.parse(saved); } catch { /* no storage */ }
    Object.assign(el.style, { position: "fixed", left: "-5px", top: "-3px", zIndex: "2147483646", pointerEvents: "none", transform: `translate(${at[0]}px, ${at[1]}px)`, filter: "drop-shadow(0 1px 2px rgba(0,0,0,.35))" });
    document.documentElement.appendChild(el);
    addEventListener("mousemove", (e) => {
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      try { sessionStorage.setItem("guide-cursor", JSON.stringify([e.clientX, e.clientY])); } catch { /* no storage */ }
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
};

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Where a target sits in the window. A spec is [x, y] as fractions of the window, "link:Name", "tab:Name", "button:Name" or "text:words". */
async function pointOf(page, spec) {
  if (Array.isArray(spec)) {
    const v = page.viewportSize();
    return { x: spec[0] * v.width, y: spec[1] * v.height };
  }
  const m = /^(tab|button|link|text):(.*)$/.exec(spec);
  const kind = m ? m[1] : "text";
  const name = m ? m[2] : spec;
  const loc = (kind === "text" ? page.getByText(name) : page.getByRole(kind, { name, exact: true })).locator("visible=true").first();
  if (kind === "link") await loc.scrollIntoViewIfNeeded().catch(() => {}); // a menu link below the fold
  const box = await loc.boundingBox();
  if (!box) throw new Error(`"${spec}" is not on the page`);
  return { x: box.x + Math.min(box.width * 0.5, 110), y: box.y + box.height / 2 };
}

/** Moves the real mouse in small steps (so hover states play), easing in and out. */
async function glide(page, ptr, to, ms = 900) {
  const n = Math.max(12, Math.round(ms / 20));
  const from = { ...ptr };
  for (let i = 1; i <= n; i++) {
    const e = ease(i / n);
    await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    await sleep(ms / n);
  }
  ptr.x = to.x;
  ptr.y = to.y;
}

/** One step of a scene's "actions": move, click, scroll or wait. */
async function act(page, ptr, a) {
  try {
    if (a.move) await glide(page, ptr, await pointOf(page, a.move), a.ms ?? 750);
    else if (a.click) {
      await glide(page, ptr, await pointOf(page, a.click), a.ms ?? 750);
      await sleep(250);
      await page.mouse.down();
      await sleep(80);
      await page.mouse.up();
      await sleep(350);
    } else if (a.scroll) {
      const n = 24;
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel(0, a.scroll / n);
        await sleep((a.ms ?? 1400) / n);
      }
    } else if (a.wait) await sleep(a.wait * 1000);
  } catch (e) {
    console.warn(`  could not do ${JSON.stringify(a)}: ${e.message.split("\n")[0]}`);
  }
}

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

/** Speaks one line to a wav file with Piper, and returns its length in seconds. */
async function speak(text, file) {
  await new Promise((ok, fail) => {
    const child = spawn(TTS_PYTHON, ["-W", "ignore", "-m", "piper", "-m", TTS_VOICE, "--length-scale", "0.95", "-f", file], { stdio: ["pipe", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => (code === 0 ? ok() : fail(new Error(`piper exited ${code}: ${err.slice(-400)}`))));
    child.stdin.end(spoken(text) + "\n");
  });
  let out = "";
  await new Promise((ok, fail) => {
    const p = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { stdio: ["ignore", "pipe", "inherit"] });
    p.stdout.on("data", (d) => (out += d));
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error("ffprobe failed"))));
  });
  return parseFloat(out);
}

async function recordGuide(browser, g, tmp) {
  const dir = join(tmp, g.id);
  await mkdir(dir, { recursive: true });
  // Speak every line first, so each scene can be held for as long as its line takes.
  const voice = [];
  if (NARRATE) {
    for (const [i, scene] of g.scenes.entries()) {
      const file = join(dir, `voice${i}.wav`);
      voice.push({ file, seconds: await speak(scene.caption, file) });
    }
  }
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE, reducedMotion: "reduce" });
  await context.addInitScript(POINTER_SCRIPT);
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
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: Math.round(WIDTH * SCALE), maxHeight: Math.round(HEIGHT * SCALE), everyNthFrame: 1 });

  const cues = [];
  let poster = null;
  const ptr = { x: WIDTH * 0.92, y: HEIGHT * 0.14 }; // where the mouse rests between scenes
  for (const [index, scene] of g.scenes.entries()) {
    // A scene with no path carries on from the page the last scene left open (for example to save a form it filled in).
    if (scene.nav) {
      // The pointer glides to a link in the menu and clicks it, as a person would, instead of the page being opened for them.
      await page.evaluate(SET_CAPTION, "");
      await act(page, ptr, { click: scene.nav, ms: 850 });
      await page.waitForURL(`**${scene.path}`, { timeout: 60_000 });
      await waitForPage(page);
      await page.mouse.wheel(0, -4000); // the new page opens at its top, not where the last one was scrolled to
      await sleep(300);
    } else if (scene.path) {
      await page.goto(BASE + scene.path, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await waitForPage(page);
      await page.mouse.move(ptr.x, ptr.y);
    }
    // "hide" removes page furniture that only shows in preview mode (for example the demo-mode note on the sign-in form).
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }); // the dev-server badge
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
    const hold = NARRATE ? Math.max(scene.seconds, voice[index].seconds + SPEECH_LEAD + SPEECH_PAD) : scene.seconds;
    // "actions" run while the caption is up: the pointer moves over what it talks about, scrolls, or clicks.
    const began = Date.now();
    for (const a of scene.actions ?? []) await act(page, ptr, a);
    await sleep(Math.max(0, hold * 1000 - (Date.now() - began)));
    const end = Date.now() / 1000;
    await page.evaluate(SET_CAPTION, "");
    cues.push({ start, end, text: scene.caption, voice: voice[index]?.file });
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
  const narrated = cues.filter((c) => c.voice);
  const video = ["-c:v", "libx264", "-preset", "medium", "-crf", "27", "-movflags", "+faststart", "-t", duration.toFixed(3), mp4];
  if (narrated.length === 0) {
    await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-vf", "fps=25,format=yuv420p", "-an", ...video]);
  } else {
    // Each spoken line starts just after its caption appears; the lines are mixed onto one audio track.
    const delays = narrated.map((c, k) => `[${k + 1}:a]adelay=${Math.round((c.start - offset + SPEECH_LEAD) * 1000)}:all=1[a${k}]`);
    const mix = `${narrated.map((_, k) => `[a${k}]`).join("")}amix=inputs=${narrated.length}:normalize=0:dropout_transition=0,loudnorm=I=-18:TP=-2[aud]`;
    await run("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, ...narrated.flatMap((c) => ["-i", c.voice]),
      "-filter_complex", `[0:v]fps=25,format=yuv420p[vid];${delays.join(";")};${mix}`,
      "-map", "[vid]", "-map", "[aud]", "-c:a", "aac", "-b:a", "96k", ...video,
    ]);
  }

  const vtt = ["WEBVTT", "", ...cues.flatMap((c, i) => [
    String(i + 1),
    `${vttTime(c.start - offset)} --> ${vttTime(c.end - offset)}`,
    c.text,
    "",
  ])].join("\n");
  await writeFile(join(OUT, `${g.id}.vtt`), vtt);
  await writeFile(join(OUT, `${g.id}.jpg`), poster);
  console.log(`  ${g.id}: ${duration.toFixed(1)}s, ${cues.length} captions, ${narrated.length ? "narrated" : "silent"}`);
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
