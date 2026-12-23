# Meta ads: ready-to-launch assets

**Status: ready for owner approval.** Per `docs/advertising-plan.md`, ads go through the owner before they run and a copy of each approved ad is kept (this folder is that copy). Meta ads start at public launch plus one month, and only after the consent wording is reviewed (`docs/analytics.md`).

Images are rendered from the real app screenshots in `public/screenshots/` (sample data, labelled "Sample data" in each image). Rebuild with `node scripts/meta-ads/build.mjs`.

## Files

| Ad | Feed (4:5, 1080x1350) | Stories and Reels (9:16, 1080x1920) |
|---|---|---|
| A. The renewal scramble | `meta-a-renewal-feed-1080x1350.png` | `meta-a-renewal-story-1080x1920.png` |
| B. The office manager | `meta-b-office-feed-1080x1350.png` | `meta-b-office-story-1080x1920.png` |
| C. The boundary | `meta-c-boundary-feed-1080x1350.png` | `meta-c-boundary-story-1080x1920.png` |
| D. Equipment | `meta-d-equipment-feed-1080x1350.png` | `meta-d-equipment-story-1080x1920.png` |

Stories and Reels files keep text and the screen clear of the top 250 and bottom 340 pixels, where Meta draws its own interface.

## Copy to paste into Ads Manager

Button for all four: **Learn more**. Website URL: `https://www.adflo.pro/?utm_source=meta&utm_medium=paid_social&utm_campaign=<campaign>&utm_content=<ad id, e.g. a-renewal>`.

**A. The renewal scramble** (image: `a-renewal`)
- Primary text: Your contractor license renews in 30 days. Your insurance certificate expired in March. The truck registration is in a glovebox somewhere. AdFlo keeps all of it in one place and reminds you before anything lapses.
- Headline: One place for the paperwork
- Description: Join the list for a free trial

**B. The office manager** (image: `b-office`)
- Primary text: You are the person who knows where the certificate of insurance is. AdFlo gives you one record for licenses, warranties, equipment and deadlines, so the answer is a search, not a phone call.
- Headline: Admin that stays organized
- Description: For the office behind the trade

**C. The boundary** (image: `c-boundary`)
- Primary text: Your accounting software handles the books. Your project software handles the jobs. Nothing handles the licenses, insurance, equipment and records in between. AdFlo does, and it works alongside the tools you already use.
- Headline: The admin layer your software skips
- Description: Join the list for a free trial

**D. Equipment** (image: `d-equipment`)
- Primary text: Which truck has the ladder rack? Who has the key to the Henderson job? Where is the warranty for the water heater you installed in 2024? Track each tool, vehicle and key by itself, with its paperwork attached.
- Headline: Know where everything is
- Description: Equipment and asset records

## Campaign setup (suggested, `[confirm]` against budget)

- Objective: Traffic (landing page views). Switch to Leads once launch-list conversion is tracked.
- Placements: Facebook Feed, Instagram Feed, Instagram Stories and Reels. Turn off Audience Network.
- Audience: United States, ages 28 to 64. Interests and job titles: construction, contractors, HVAC, plumbing, electrical, roofing, landscaping, remodeling, office manager. Exclude existing launch-list visitors once a pixel audience exists.
- Budget: start at $200 a month across the four ads, as in the advertising plan. One ad set, four ads, review after 7 days and pause the weakest.
- Do not use Advantage+ creative enhancements or auto-generated text; they can add claims.

## Before launch

- [ ] Owner has approved each image and its copy.
- [ ] Consent and pixel wording reviewed.
- [ ] Final URL loads the main page and the launch-list button works.
- [ ] The trial and launch-date wording on the page matches the live site.
- [ ] "Sample data" label is visible on every image (it is, in the corner above the screen).
