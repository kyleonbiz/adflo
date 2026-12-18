# AdFlo module videos

One captioned video per module, each in its own folder, ready for YouTube, Facebook and Google.

| # | Module | Folder | Video size |
|---|---|---|---|
| 01 | Invoices | `invoices/` | 3.0 MB |
| 02 | Expenses | `expenses/` | 2.1 MB |
| 03 | E-Files | `e-files/` | 3.0 MB |
| 04 | Inbox | `inbox/` | 1.6 MB |
| 05 | Licenses & Renewals | `licenses-renewals/` | 3.1 MB |
| 06 | Equipment | `equipment/` | 2.6 MB |
| 07 | People | `people/` | 2.0 MB |
| 08 | Supplies | `supplies/` | 2.0 MB |
| 09 | Contacts | `contacts/` | 2.0 MB |
| 10 | Tasks | `tasks/` | 2.7 MB |
| 11 | Forms & Paperwork | `forms-paperwork/` | 2.4 MB |
| 12 | Calendar | `calendar/` | 2.0 MB |
| 13 | Reporting | `reporting/` | 2.7 MB |
| 14 | Activity | `activity/` | 1.6 MB |

## What is in each folder
- `adflo-<module>-16x9-captioned.mp4`: 1920 x 1080, H.264 + AAC, about 32 seconds, captions burned in, with a music bed. Use this file on all three platforms.
- `adflo-<module>-captions.srt` / `.vtt`: caption files, for platforms that ask for them (YouTube and Facebook take SRT, Google takes VTT or SRT).
- `adflo-<module>-thumbnail.jpg`: 1280 x 720 thumbnail.
- `adflo-<module>-script.md`: scene-by-scene script and timings.
- `upload-copy.md`: title, description, tags and post text for YouTube, Facebook and Google.

## How they are made
Each video follows the homepage walkthrough: a white logo intro, a continuous recording of the real app in preview mode with sample data (no real customer information) where a cursor clicks through the sidebar and points at what matters, dark pill captions, and an end card. Source and build steps: `marketing/video/` (`modules.mjs` holds every script; `build.mjs` builds them).
To rebuild: start the app without Supabase variables (`DMS_ALLOW_DEV_MODE=true npx next start -p 3113`), then `node marketing/video/build.mjs [module ...]` and `node marketing/video/index.mjs`.

The music is a soft synthesized pad, so there is no licensed audio to clear. To use a licensed track instead, replace music.wav (see makeMusic in build.mjs) and rebuild.
