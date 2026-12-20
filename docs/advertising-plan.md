# Advertising plan

**Status: draft.** Numbers marked `[confirm]` are suggestions to check against your actual budget and results. Nothing here is a claim made to customers until the owner approves the wording.

## Goal

Get paying contractor workspaces at a cost that pays back quickly, then open property managers as the second market. Contractors are the go-to-market focus; property managers are the secondary expansion market (see `CLAUDE.md`).

## What we are selling

AdFlo is an **Administrative Operations Platform** for contractors and property managers. It organizes records, documents, compliance deadlines and equipment or assets, and it sits alongside the accounting, payroll and construction or property management software a business already uses. It does not replace them.

Use that boundary in every ad. Do not describe AdFlo as only a compliance tool, an inventory system, a CRM, an accounting platform or a project tool.

## Offer

- Free 14-day trial, then $99 a month per workspace plus $10 a seat (`docs/unit-economics.md`). The trial length is `TRIAL_DAYS` in `src/lib/billing/trial.ts`; if it changes, change it here and check the ad copy.
- The pilot terms in `docs/pilot-terms.md` apply to early customers. Keep any promotional offer to what those terms say. They use the same 14-day trial as above.

## Audiences

| Priority | Who | What they need to hear |
|---|---|---|
| 1 | Owner-operated contractors, 2 to 15 people: trades, remodelers, HVAC, plumbing, electrical, landscaping, roofing | Licenses, insurance and warranties in one place, with reminders before anything expires. Trucks, tools and equipment tracked. Less time on paperwork. |
| 2 | Property managers and small landlords | Permits, certificates, vendor paperwork and equipment per property, with reminders. |
| Later | Other industries | Not in this plan. Industries stay off the sign-up list until switched on in Control center. |

## Channels

Start with the cheapest channels that reach the contractor audience directly, then add paid search once the trial-to-paid rate is known.

| Channel | Cost | Why | Start |
|---|---|---|---|
| Google Business Profile | Free | Local contractors search for compliance and admin help near them. | Week 1 |
| Referrals from accountants and bookkeepers | Free, or a referral fee `[confirm]` | They see the paperwork problem first and are trusted. | Week 1 |
| Trade associations and local chapters (contractor groups, property management associations) | Sponsorship or a talk, `[confirm]` | Reaches owners in person. | Month 2 |
| Trade Facebook and Instagram groups, organic posts | Free | Practical posts such as "how to keep one list of expiring licenses" convert better than ads. | Week 2 |
| Google Search ads | Start at $300 a month `[confirm]` | People who search for licence renewal tracking or equipment records are already looking. | Public launch, once landing-page conversion is measured |
| Social ads (Meta) | Start at $200 a month `[confirm]` | Good for trade audiences, weaker for intent. Test small. | Public launch + 1 month |
| Directory and comparison listings | Free to low cost | Captures people comparing admin tools. | Month 3 |

## Messaging

- Lead with the owner's problem: "Licenses, insurance, trucks and tools, with reminders before anything expires."
- Use the positioning line: "AdFlo organizes business administration. Addy helps eliminate the work involved in managing it."
- Use the boundary: "Works alongside your accounting, payroll and project software."
- Show real screens from the app, with sample data labelled as sample.

Do not use:
- invented customer quotes, reviews or testimonials (only real ones, with permission);
- claims of certification, legal compliance or guaranteed outcomes;
- "administrative management platform" or "Business Administrative Services" (earlier wording, see `CLAUDE.md`).

## Budget and targets

Test budget: **$500 a month** across paid channels, starting at the public launch `[confirm]`. Free channels run from Week 1.

Payback target: a paid workspace contributes about $93.50 a month (`docs/unit-economics.md`). Aim for a customer acquisition cost under **$280** (three months' contribution) before scaling paid spend `[confirm]`.

| Measure | Where it comes from | Keep going when |
|---|---|---|
| Sign-ups by channel | Analytics (`docs/analytics.md`) and the sign-up form | At least 10 sign-ups a month from one channel |
| Trial starts to paid | Stripe and the workspace record | Above 15% `[confirm]` |
| Cost per paid workspace | Spend by channel divided by paid workspaces | Under $280 `[confirm]` |
| Week-1 records added | Product data, as in the pilot plan | Matches the pilot targets |

Review monthly. Cut any channel with no paid workspace after $600 of spend.

## Compliance and conduct

**Launch and marketing emails: what each one must do.**
- Put `unsubscribeUrl(email, secret, origin)` (`src/lib/marketing/unsubscribe.ts`) in the footer, with the postal address of the business.
- Before sending to an address, check `isUnsubscribed(email)` (`src/lib/marketing/unsubscribe-store.ts`) and skip it if the answer is true. That check also says true when it cannot read the table, so a database fault means nothing is sent.
- Needs `MARKETING_UNSUBSCRIBE_SECRET` (32+ characters) on Vercel, and the migration `supabase/migrations/20261207100000_marketing_unsubscribes.sql` applied to the database.


- Email marketing: only to people who asked to hear from us, with an unsubscribe link and the sender address (see `docs/email-authentication.md`).
- Ads and posts go through the owner before they go live. Keep a copy of each one.
- Protect visitors' data: analytics and any tracking pixel must follow `docs/analytics.md`, and cookie or consent wording must be checked before any paid social campaign.

## Gate: no paid ads yet

`docs/go-live-checklist.md` sets the order: the soft launch (section F) runs with open sign-up and quiet promotion, **no paid ads or broad announcement**. Paid channels start only at the public launch (section G), after the security fixes in section F have shipped, the production checks in sections A to C pass, and the soft-launch feedback is in. Free channels and referrals can run during the soft launch.

## Exception: Google Ads credit test (momentum)

The owner has a free $500 Google Ads credit and wants to use it during the soft launch to build momentum. This is a deliberate exception to section F of `docs/go-live-checklist.md`, which keeps paid ads out until the public launch. It is capped by the credit, so it costs nothing beyond it, but it is still traffic, so the pre-flight checks below must pass first.

**Pre-flight (before the first click):**
- The soft-launch findings in section F of the checklist are shipped: at least Finding 14, and Finding 12 either set up (Upstash) or accepted for this test. Decision 2026-12-20: Upstash is **not** set up for the credit test. The launch list, demo and partner forms instead have a hidden-field trap, a minimum fill time, a per-address limit, and (launch list only) an hourly cap read from the database: past 60 sign-ups in an hour nothing is emailed, past 300 new sign-ups are refused (`src/lib/marketing/spam-guard.ts`). Set up Upstash before the public launch.
- Section C of the checklist passes on the live site: sign up, create a workspace, add a license, submit the demo form, and the `/partners` form arrives in the sales inbox.
- Analytics is set up (`docs/analytics.md`) so each click, sign-up and trial start is counted.
- Google Ads billing has a hard monthly cap, and the account is set to stop when the credit is used up. Check the credit's expiry date in the Google Ads billing page and spend it inside that window.

**Campaign shape:**
- One Search campaign, English, limited to the United States and the states or metro areas where you can reach customers in person (`[confirm]`).
- Daily budget $25, running for about 20 days, so the total stays under $500.
- Keywords (phrase or exact match): "contractor license renewal reminder", "track business licenses and insurance", "keep track of contractor insurance certificates", "track equipment warranties for business", "small business compliance tracking".
- Negative keywords: free, template, jobs, salary, course, exam, download, and any term about accounting, payroll or project software, since those are the boundary AdFlo does not claim.
- Ad copy uses the positioning in this doc: "Licenses, insurance, equipment and paperwork in one place, with reminders before anything expires. Works alongside your accounting and project software. Join the list for a free trial." The ad does not state a trial length: the launch list promises a free trial at launch (January 15, 2027), and the length is set when the trial opens. The wording in `scripts/google-ads/campaign.json` is the live copy.
- Ad destination (final URL): the main page `/`. The visitor reads what AdFlo does first. The launch list comes second: the sign-up buttons on the main page lead to `/launch` (the button reads "Get my free trial at launch"), so the ask follows interest rather than opening the ad. Visitors give an email and consent, and no account is created, so the ad does not depend on the sign-up flow.
- Track the click-through from `/` to `/launch` separately, so a weak step is visible (clicks, then launch-list visits, then sign-ups).

**Stop rules (any one pauses the campaign):**
- $150 spent with no launch-list sign-up.
- More than 10 errors in the Monitoring page or error log in a day.
- A sign-up that fails at any step, until it is fixed.

**What to measure:** clicks, cost per click, launch-list sign-ups, and cost per sign-up. When the trial opens, also track trial starts and whether those people add a second record in week 1 (the pilot target is 15 or more). A workspace that adds nothing after the trial is a bad signal to optimise for, not a win.

**Decision at the end of the credit:** if cost per launch-list sign-up is under $5 `[confirm]` and the list converts to trial starts at the launch, keep a paid test of about $150 a month. If not, stop paid search and put the money into direct outreach.

## Timeline

| When | What |
|---|---|
| Week 1 | Claim the Google Business Profile. Brief the accountants and bookkeepers who will refer. Post the first three practical posts in trade groups. |
| Week 2 | Start the referral follow-up. Measure sign-ups from each source. |
| Public launch (go-live section G) | Start Google Search ads at the test budget. Book the first trade-association talk. |
| Public launch + 1 month | Test Meta ads with a small budget. Start the property-manager track. |
| Monthly | Review the table above and move money to the channels that pay back. |

## Open questions for the owner

1. Total monthly marketing budget, and whether it is per month or a one-off launch fund.
2. Which trade associations or property-management groups you already belong to.
3. Whether a referral fee to accountants and bookkeepers is acceptable.
4. Whether you want Meta ads at all in Month 3.
