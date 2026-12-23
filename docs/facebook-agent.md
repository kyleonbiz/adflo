# Facebook posting agent

Drafts, schedules and publishes posts for AdFlo's own Facebook Page, following the 90-day plan in `docs/facebook-content-strategy.pdf`. Nothing is published without an approval (unless `FACEBOOK_AUTO_APPROVE=on`).

## How it works

1. **The calendar** (`src/lib/facebook/calendar.ts`) holds the plan's 48 posts: four a week, Monday, Tuesday, Thursday and Friday, from `CAMPAIGN_START` (Mon Jan 4, 2027). Each has an assigned subject, objective and visual direction. After week 12 it does not restart: it keeps the same rhythm and rotates through `AFTER_TOPICS` (plan section 10).
2. **The daily job** `/api/maintenance/facebook-agent` (14:41 UTC) does two things:
   - If a post is approved for today, it hands it to Facebook to publish at that weekday's planned time in Pacific time (Mon 9:00, Tue 11:30, Thu 9:30, Fri 12:00), moved by up to 40 minutes so it is never on the dot.
   - If fewer than 3 posts are waiting, it drafts one for the next calendar day that has none.
3. **Drafting** (`draft.ts`) sends Claude the assigned subject, the week's theme and objective, the post's job (problem, demo, tips, brand, conversion), the approved product facts (`adfloGuide()` plus the trial offer), the ending to use, and the openings already used. It never invents features, integrations, testimonials or statistics.
4. **Hashtags** are three from the approved list (`hashtags.ts`), chosen by the code, with the audience tag on contractor and property manager weeks and `#AdFlo` on product, brand and conversion posts.
5. **Pictures**: every post goes out with a real AdFlo screenshot (the sample-data screens in `/screenshots`, listed in `card-spec.ts`), exactly as the file is, with nothing drawn on it. Claude picks the screen that fits the post; a screenshot is not reused within 8 posts (the closest other one of the same edition is used instead). A post whose picture cannot be loaded fails rather than going out as text. Staff can remove the picture from a post (Remove picture, and Add picture back); only then does it go out as a text post. Photos, Addy art and video are not generated.
6. **Never repeating**: every draft is compared with every earlier post (wording and opening line) and rejected if too close; wording rules reject machine-written phrasing, long dashes, stock marketing words and unverifiable claims.
7. **Review**: staff approve, edit or reject drafts in **Control center > Social posts**, each shown with its screenshot. A post flagged for a person's check (the free-trial offer) is never auto-approved. The "Draft a post now" and "Post now" buttons run the agent by hand.

## Setup

- Apply `supabase/migrations/20261226100000_facebook_posts.sql` and `20261227100000_facebook_calendar.sql`.
- `ANTHROPIC_API_KEY` drafts the posts (`FACEBOOK_AGENT_MODEL` overrides the model).
- `FACEBOOK_PAGE_ID` (the Graph API Page ID, not the profile ID) and `FACEBOOK_PAGE_TOKEN` (a Page access token with `pages_manage_posts`). The token expires: renew it before then.
- The Monitoring page shows the job's last run.

## Not built yet

Multi-image carousels, short videos and Stories, and the monthly performance report (reach, engagement, clicks, trial registrations). Stock photography and Addy illustrations need files supplied.
