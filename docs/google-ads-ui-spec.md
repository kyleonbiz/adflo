# Google Ads: launch by hand (pre-launch credit test)

Same campaign as `scripts/google-ads/campaign.json` and `docs/advertising-plan.md` ("Exception: Google Ads credit test"). Use this if API access is not ready. If the two ever differ, `campaign.json` wins; update this file.

## Before you start (do not enable the campaign until all are done)

- [ ] Finding 12: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` set in Vercel Production.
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

1. Contractor Admin, One Place
2. Licenses & Insurance Tracked
3. Reminders Before Expiry
4. Track Trucks, Tools & Gear
5. Less Paperwork, More Jobs
6. Join the AdFlo Launch List
7. Free Trial Opens Jan 15
8. Works With Your Accounting

Descriptions (max 90 characters each):

1. Licenses, insurance, equipment and paperwork in one place, with expiry reminders.
2. Works alongside your accounting and project software. Join the list for a free trial.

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
