# 90-day roadmap: December 21, 2026 to March 19, 2027

**Status: draft for Kyle's approval.** Built from `docs/go-live-checklist.md`, `docs/advertising-plan.md`, `docs/unit-economics.md`, `docs/pilot-plan.md` and `docs/launch-list.md`. Anything marked `[confirm]` is an assumption or a figure the source docs also mark unconfirmed. Dates are proposals: they hold only if Kyle's available hours match (open question 1).

## The goal this roadmap serves

Open AdFlo to contractors on **January 15, 2027** (the date promised on `/launch`), learn from the first weeks whether they activate and pay, and by **March 19, 2027** decide with evidence whether to spend on a public launch. Revenue target of record: **$10,000 MRR** (`DEFAULT_GOAL_CENTS` in `src/lib/control/sales.ts`). Break-even on fixed costs is one paying workspace (`docs/unit-economics.md`, assumes ~$87 a month of fixed costs `[confirm]`).

## What decides each phase

| Phase | Dates | Ends when |
|---|---|---|
| 1. Gates | Dec 21 to Jan 14 | Every item in the gates list is done and signed off by Kyle. If one is not, January 15 moves: it does not open with a gate missing. |
| 2. Soft launch | Jan 15 to Feb 12 | The week-4 review is written (sign-ups, activation, trial-to-paid, cancellations, costs). |
| 3. Decide and prepare | Feb 15 to Mar 19 | Kyle chooses: go public, extend the soft launch, or change course. |

## Phase 1: gates before strangers sign up (Dec 21 to Jan 14)

Owners: **K** Kyle, **Ops** Operations Assistant, **Mkt** Google Ads & Growth Lead, **PM** SaaS Product Manager, **CFO**, **Con** Consultant. The AI seats prepare and draft; Kyle does anything that spends, sends or changes an account.

| # | Item | Owner | Due | Done when | Depends on |
|---|---|---|---|---|---|
| 1 | Upgrade the Supabase project to Pro | K | Wed Dec 23 | Plan shows Pro; backups on and a restore tried once | none; decided first on 2026-11-29 |
| 2 | Set a monthly spend limit on the Anthropic account; rotate the key pasted into chat | K | Wed Dec 23 | Limit set; new key in Vercel, old one revoked, Monitoring green | none |
| 3 | Turn on leaked-password protection, minimum password length 10 or more, confirm email; test with a breached password on `/signup` and reset | K | Thu Dec 24 | Both forms refuse it in plain words; advisor warning gone | 1 |
| 4 | Rate limiting: set the Upstash variables in Vercel; check a forged `X-Forwarded-For` does not change the counted address | K, PM specifies the check | Mon Dec 28 | Check passes on production | none |
| 5 | Replace every `[confirm]` line in `docs/unit-economics.md` with the real bill | CFO drafts the list of bills needed; K supplies them | Thu Dec 31 | No `[confirm]` left; break-even restated | K's invoices |
| 6 | Confirm the accountant's answer on sales tax and Stripe Tax; rename the Stripe product to "AdFlo" | K | Fri Jan 8 | Written answer from the accountant; product renamed | accountant's availability |
| 7 | Counsel review of Terms of Service and Privacy Policy | K | Fri Jan 8 | Review back; any changes shipped | counsel's availability; not controlled by us |
| 8 | Review `[csp-report]` logs; enforce the CSP `script-src` policy | PM scopes, K approves | Fri Jan 8 | Policy enforced; the app's main flows still load | log volume; see open question 4 |
| 9 | Staging environment set up per `docs/staging-setup.md` | K | Fri Jan 8 | A change goes to staging and is tried there | `CLAUDE.md` requires it before the first paying customer |
| 10 | Conversion tracking in place for sign-up and trial start; Google Business Profile live | Mkt writes the spec, K sets up | Fri Jan 8 | A test sign-up shows in analytics as a conversion | `docs/analytics.md` |
| 11 | Dry-run every cron job; send yourself each email type; confirm Monitoring is all green | K, Ops tracks | Tue Jan 12 | Counts read and sensible; emails land in the inbox, not spam | 2, 3 |
| 12 | Verify on the live site: section C of the checklist (including phone) | K | Tue Jan 12 | Every box ticked | 1 to 11 |
| 13 | Go / no-go for January 15 | K, with Ops's summary of gates | Thu Jan 14 | Written decision; if no-go, a new date and the blocking item | all above |

Not on the critical path, so not scheduled: Gmail/Outlook inbox connection (Google's verification takes weeks: start only if Kyle wants it), the document inbox, `RESEND_API_KEY`.

## Phase 2: soft launch (Jan 15 to Feb 12)

Sign-up opens at the standard price: 14-day trial, $99 a month plus $10 per extra seat. No paid ads or broad announcement.

| Date | Item | Owner | Done when |
|---|---|---|---|
| Fri Jan 15 | Open sign-up; email the launch list the opening notice | K | Sign-up works for a stranger; the list has been emailed once |
| Jan 15 to Fri Jan 29 | Daily check of Monitoring and the error log | K, Ops reminds | Each day logged; every error either fixed or explained |
| From Mon Jan 18 | Ask each new workspace about its first week | K, PM drafts the questions | A running list of what they tried and what confused them |
| Jan 18 to Feb 12 | Free channels: referrals from accountants and bookkeepers, trade groups, organic posts with practical content | Mkt drafts, K posts and talks to people | Each referral and post logged with its source |
| Fri Jan 22 | First check: sign-ups, trial starts, what stopped people | PM, CFO | Two-page note with the numbers; missing numbers named |
| Fri Feb 5 | Fix the top three issues found | PM specifies, K decides | Three shipped, or a stated reason for each that is not |
| Fri Feb 12 | Week-4 review: sign-ups, activation, trial-to-paid, cancellations, cost per workspace | PM, CFO, Con reviews | Review written; each measure shown against its target, or marked "no data yet" |

Targets to judge against (from the pilot and advertising plans; all `[confirm]`): 15 or more records added in a workspace's first week; 3 or more visits a week; one or more teammates invited; trial-to-paid above 15%.

## Phase 3: decide and prepare (Feb 15 to Mar 19)

| Date | Item | Owner | Done when |
|---|---|---|---|
| Fri Feb 19 | Decision: go public, extend the soft launch, or change course | K, advised by Con | Decision written with the numbers behind it |
| Feb 22 to Mar 5 | If going public: a demo video per workflow, closing card reads www.adflo.pro, partner referral terms settled | Mkt, PM; K approves | Videos readable on mobile; terms written |
| Fri Mar 5 | If going public: first Google Search campaign, starting at $300 a month `[confirm]`, only if the landing page's conversion has been measured | Mkt plans, K launches | Campaign structure, budget and stop rule approved; no spend before tracking is checked |
| Fri Mar 19 | 90-day review and the next 90-day roadmap | Ops | Written; revised against what actually happened |

Stop rules from the advertising plan: cut any channel with no paid workspace after $600 of spend; scale paid spend only when cost per paid workspace is under $280 `[confirm]`.

## Open questions for Kyle

1. How many hours a week can you give this? Phase 1 has 13 items and 9 are yours. If it is under about 10 hours a week, either January 15 moves or items 6, 7 and 8 become the first candidates to move.
2. Is January 15 fixed because of the launch-list promise, or can it slip a week for a missing gate? This roadmap assumes it moves rather than skipping a gate.
3. Who is your counsel and accountant, and when are they available? Items 6 and 7 are the only ones this plan cannot speed up.
4. The CSP (item 8) depends on enough report logs to review. If there is too little traffic to judge, say whether to enforce on a smaller review or after opening.
5. Is $500 a month the real paid-media ceiling, or a placeholder? The CFO needs the true number before Phase 3.

## Risks

1. Counsel or accountant not available by Jan 8: blocks opening, because payments are already live. Mitigation: ask this week.
2. Too few sign-ups in four weeks to judge anything. A small sample cannot show a conversion rate: the review states the count and does not draw conclusions from a handful. Mitigation: item 10's referral outreach starts at launch.
3. A fault shows up with real customers. Daily monitoring for two weeks, and staging (item 9) is ready before the first paying customer.
4. Kyle is the bottleneck on every outward-facing step, by design. Mitigation: Ops sequences his tasks so no week has more than he has said he can do.

## What this plan does not contain

No revenue forecast beyond the $10,000 goal already in the product: there is no churn history, conversion history or spend history yet to base one on. The CFO builds the first forecast after the January 22 check.
