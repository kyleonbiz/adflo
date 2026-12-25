# Google Ads: launch by hand (pre-launch credit test)

Same campaign as `scripts/google-ads/campaign.json` and `docs/advertising-plan.md` ("Exception: Google Ads credit test"). Use this if API access is not ready. If the two ever differ, `campaign.json` wins; update this file.

## Before you start (do not enable the campaign until all are done)

- [x] Finding 12: accepted for this test. The forms have spam protection built in (hidden field, minimum fill time, hourly cap on the launch list). Upstash is for the public launch.
- [ ] Go-live checklist section C passes on the live site (sign up, demo form, `/partners` form).
- [ ] Plausible switched on and the privacy page updated (`docs/analytics.md`).
- [ ] Google Ads > Billing: the $500 promo credit is applied. Write down its **expiry date**; the campaign must finish before it.

## 1. Create the campaign

Google Ads > Campaigns > **+ New campaign**.

1. Objective: **Website traffic** (not Leads; no conversion tracking yet). Campaign type: **Search**. Results: **Website visits**. Enter `https://www.adflo.pro/`.
2. Name: `AdFlo | Pre-launch | Search | Contractors`.
3. Bidding: **Clicks**, tick **Set a maximum cost per click bid limit** = **$2.50**.
4. Networks: tick **Google search** only. **Untick** Search Partners and Display Network.
5. Locations: **United States**. Under Location options choose **Presence: people in or regularly in your targeted locations**.
6. Language: **English**.
7. Turn off automatically created assets and "broader reach" options if offered.
8. Budget: **$25 per day**.
9. Start date: tomorrow. End date: **20 days after the start** (and before the credit expires).

## 2. Ad group and keywords

Ad group name: `Licenses, insurance and equipment`. Keywords, **phrase match** (enter with quotes):

```
"contractor license renewal reminder"
"track business licenses and insurance"
"keep track of contractor insurance certificates"
"track equipment warranties for business"
"small business compliance tracking"
```

## 3. Ad (Responsive search ad)

Final URL: `https://www.adflo.pro/?utm_source=google&utm_medium=cpc&utm_campaign=prelaunch_search`
Leave display path blank.

Headlines (max 30 characters each):

1. Administrative Operations
2. Back-Office Admin, Simplified
3. Paperwork, Records, Deadlines

Descriptions (max 64 characters each, the limit in the Smart campaign wizard; 90 in a standard search ad):

1. Records, paperwork, deadlines and equipment in one place.
2. Less admin for your office. Join the list for a free trial.

Do not pin headlines. Do not accept suggested assets that add claims (certified, guaranteed, legally compliant).

## 4. Negative keywords

Campaign > Keywords > Negative keywords > add at campaign level, **broad match**:

`free`, `template`, `jobs`, `salary`, `course`, `exam`, `download`, `accounting`, `payroll`, `quickbooks`, `project management`, `estimating`

## 5. Review, then enable

- Preview shows $25/day, US, Search only, ends before the credit expires.
- Owner approves the ad wording (plan rule: ads go through the owner and a copy is kept; save a screenshot).
- Billing has a hard monthly cap and the account stops when the credit is used.
- Publish. Google reviews ads first; approval usually takes about a day.

## 6. Run it

Check daily for the first week, then every few days.

| Measure | Where |
|---|---|
| Clicks, cost per click, spend | Google Ads campaign table |
| Visits to `/` and clicks to `/launch` | Plausible |
| Launch-list sign-ups | The launch list |

Weekly: Insights > **Search terms**. Add irrelevant queries as negatives.

**Pause immediately if any of these happen:**
- $150 spent with no launch-list sign-up.
- More than 10 errors in a day on the Monitoring page or error log.
- A sign-up fails at any step, until it is fixed.

**At the end:** cost per launch-list sign-up under $5 and the list converting at launch means keep a ~$150/month test. Otherwise stop paid search and use the money for direct outreach.

## 7. Conversion tracking (optional, adds cookies; decide first)

Without this, the campaign runs on **Website traffic** and you count sign-ups by hand (Plausible plus the launch list). That is enough for the $500 test. Add Google conversion tracking only if you want Google to optimise for sign-ups, and only after the points below.

**Decide before building**
- The Google tag sets cookies and shares visit data with Google. The landing page today is cookie-free (`docs/analytics.md`). Needs: privacy page updated, and a consent banner or Google Consent Mode for visitors in regions that require it. Limiting the campaign to the US reduces, but does not remove, this. Confirm the wording with the owner.
- At about $25 a day expect roughly 10 to 25 clicks a day. Google's smart bidding needs far more conversions than this test will produce, so tracking mainly gives cleaner reporting, not better bidding. Keep manual CPC.

**In Google Ads (steps)**
1. Goals > Conversions > **+ New conversion action** > **Website**. Scan `https://www.adflo.pro/launch`, or choose **Add manually**.
2. Create an event conversion: name `Launch list sign-up`, category **Submit lead form**, value **Don't use a value**, count **One**, attribution window 30 days.
3. Choose **Use Google tag** / **Install the tag yourself** and copy two values: the Google tag ID (`AW-XXXXXXXXXX`) and the conversion label (`AW-XXXXXXXXXX/abcDEF`).
4. Goals > Summary: confirm "Launch list sign-up" is set as a **Primary** action for the account.
5. Switch the campaign's objective data to use it: Campaign > Settings > **Goals** > use the account-default goals.

**In the code: built, switched off**
- `src/lib/marketing/google-ads.ts`, `src/components/marketing/ads-tag.tsx`, and a one-line call in `launch-list-form.tsx`. Tests: `tests/unit/google-ads.test.ts`.
- It is **inert until both variables are set in Vercel (Production only), then redeploy**:
  - `NEXT_PUBLIC_GOOGLE_ADS_ID` = `AW-XXXXXXXXXX`
  - `NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL` = the label after the `/` in the conversion's `send_to` value
  A malformed value also leaves it off.
- A small banner on `/` and `/launch` asks once. Nothing is loaded from Google and no cookie is set until the visitor clicks yes. No answer or "No thanks" loads nothing. Browsers that send Do Not Track or Global Privacy Control are never asked and never loaded. The choice is stored in the browser (`adflo.ads-consent`).
- **Public pages only.** Google's scripts never run in the app, the Control center, a private link (agreement, form, invoice, invite, trial) or any address carrying an email or a return page, because those can name a client. Links from a public page into the app do a full page load so a running tag is left behind (`mayTrack` in `google-ads.ts`). A new signed-in or private route must be added to `WORKING` there; a unit test fails until every top-level route is classed.
- The tag is on `/` as well as `/launch` on purpose: the ad's final URL is `/`, where Google's click id arrives, and it has to be kept until the sign-up on `/launch`. Ad personalisation signals are off. The conversion fires only after the server accepts the sign-up, once, and sends no email, name or other personal data.
- **No CSP change is needed today.** `/` and `/launch` are static pages that carry only the basic enforced directives (framing, base, forms, objects), with no `script-src` or `connect-src`. If either page is later given the nonce-based policy (`src/lib/security/csp-paths.ts`), add `https://www.googletagmanager.com`, `https://www.google-analytics.com`, `https://googleads.g.doubleclick.net` and `https://www.google.com` to `script-src`, `connect-src` and `img-src` in `src/lib/security/csp.ts` in the same change.
- **Change of mind:** an "Ad cookie choices" link in the footer of `/` and `/launch` (shown only when the tag is configured) reopens the question. Choosing no removes Google's cookies (`_gcl_*`, `_gac_*`, `_ga*`) and stops any conversion on that page.
- **Privacy page:** the built-in policy (`src/app/privacy/page.tsx`) switches by itself. With the variables set it adds an "Advertising measurement" paragraph and narrows "What we don't use" to "Apart from that"; without them it reads as before. **If a Privacy Policy is published in Control center > Agreements, that text is shown instead and the built-in change does not apply.** In that case add this paragraph to the published policy, next to the cookies section, before setting the variables:

  > **Advertising measurement.** Our ads run on Google. On our home page and launch-list page, and only if you say yes to the question shown there, Google's tag sets a cookie that lets us see whether a click on one of our ads led to a launch-list sign-up. We send Google the fact that a sign-up happened, not your email address or name, and we turn off ad personalization for it. If you say no, or your browser sends Do Not Track or Global Privacy Control, nothing is loaded from Google. You can change your answer at any time with "Ad cookie choices" in the footer of those pages.

  Also change "AdFlo does not use advertising cookies" elsewhere in the published text to "Apart from the advertising measurement above, AdFlo does not use advertising cookies". Publishing a new version needs the owner's approval and an effective date.
- **Still to do before setting the variables:** the owner approves the banner and privacy wording.

**Verify**
- Google Ads > Goals > Conversions shows the action as **Recording conversions** after a test sign-up (can take up to a few hours). Use the Tag Assistant extension to check the event fires once, on success only.
- With no variables set, `/` and `/launch` show no banner or footer link and make no request to Google (check the Network tab).
- Answer no, then sign up: no request to Google. Answer yes, then sign up: one conversion request.
- A failed sign-up (bad email) must not count. A repeat email is accepted by the form, so it may count twice; Google's "count: one" setting de-duplicates repeat conversions from the same click.

