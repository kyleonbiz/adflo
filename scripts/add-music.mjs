#!/usr/bin/env node
/**
 * Mixes the walkthrough music (scripts/music/walkthrough.m4a) quietly under the narration of finished videos, in place.
 *   node scripts/add-music.mjs public/guide/*.mp4
 * The music fades in over the first 0.6 s and out over the last 1.5 s, and dips further while the voice is speaking.
 * Run it once on a fresh recording: running it again would lay the music on twice. Needs ffmpeg and ffprobe on the PATH.
 */
import { execFileSync } from "node:child_process";
import { renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MUSIC = join(resolve(dirname(fileURLToPath(import.meta.url))), "music", "walkthrough.m4a");
const files = process.argv.slice(2);
if (files.length === 0) { console.error("Give it the .mp4 files to add the music to."); process.exit(1); }

for (const file of files) {
  const duration = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
  const out = `${file}.music.mp4`;
  const filter = [
    `[1:a]volume=0.4,afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, duration - 1.5).toFixed(2)}:d=1.5,aloop=loop=-1:size=2e9,atrim=0:${duration.toFixed(2)}[m]`,
    "[0:a]asplit=2[v][k]",
    "[m][k]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=400[d]",
    "[v][d]amix=inputs=2:duration=first:normalize=0[a]",
  ].join(";");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-i", MUSIC, "-filter_complex", filter, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]);
  renameSync(out, file);
  console.log(`${file}: music added (${duration.toFixed(1)}s)`);
}
