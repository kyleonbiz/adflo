// Writes marketing/videos/README.md, the index of every module video. Run after build.mjs.
import { writeFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MODULES } from "./modules.mjs";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "videos");
const mb = (f) => (statSync(f).size / 1048576).toFixed(1);
const rows = MODULES.map((m, i) => {
  const v = path.join(OUT, m.folder, `adflo-${m.slug}-16x9-captioned.mp4`);
  return `| ${String(i + 1).padStart(2, "0")} | ${m.title} | \`${m.folder}/\` | ${existsSync(v) ? `${mb(v)} MB` : "missing"} |`;
});
writeFileSync(path.join(OUT, "README.md"), `# AdFlo module videos

One captioned video per module, each in its own folder, ready for YouTube, Facebook and Google.

| # | Module | Folder | Video size |
|---|---|---|---|
${rows.join("\n")}

## What is in each folder
- \`adflo-<module>-16x9-captioned.mp4\`: 1920 x 1080, H.264 + AAC, about 32 seconds, captions burned in, with a music bed. Use this file on all three platforms.
- \`adflo-<module>-captions.srt\` / \`.vtt\`: caption files, for platforms that ask for them (YouTube and Facebook take SRT, Google takes VTT or SRT).
- \`adflo-<module>-thumbnail.jpg\`: 1280 x 720 thumbnail.
- \`adflo-<module>-script.md\`: scene-by-scene script and timings.
- \`upload-copy.md\`: title, description, tags and post text for YouTube, Facebook and Google.

## How they are made
Each video follows the homepage walkthrough: a white logo intro, a continuous recording of the real app in preview mode with sample data (no real customer information) where a cursor clicks through the sidebar and points at what matters, dark pill captions, and an end card. Source and build steps: \`marketing/video/\` (\`modules.mjs\` holds every script; \`build.mjs\` builds them).
To rebuild: start the app without Supabase variables (\`DMS_ALLOW_DEV_MODE=true npx next start -p 3113\`), then \`node marketing/video/build.mjs [module ...]\` and \`node marketing/video/index.mjs\`.

The music is a soft synthesized pad, so there is no licensed audio to clear. To use a licensed track instead, replace music.wav (see makeMusic in build.mjs) and rebuild.
`);
