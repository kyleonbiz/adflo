# AdFlo go-live checklist

Tick items as you finish them. The technical setup is detailed in the README ([Go live checklist](../README.md#go-live-checklist) and [Environment variables](../README.md#environment-variables)); this list covers it and everything around it: payments, email, legal, marketing and the pilot.

**Two launches.** Do A and B first, then run the soft launch (F): open sign-up at adflo.pro with the free 14-day trial and quiet promotion, no paid ads or broad announcement. Do G (public launch) after soft-launch feedback.

## A. Production setup (technical)

**Database (Supabase)**
- [ ] Create the project and apply every file in `supabase/migrations`, in filename order.
- [x] Turn on TOTP under Authentication > Multi-Factor (staff in the Control center need an authenticator app). (Done 2026-12-03.)
- [ ] Set the auth Site URL to `https://www.adflo.pro` and allow the redirect URLs `/reset-password` and `/auth/callback`.
- [ ] Sign up at `/signup`, then make yourself the first Owner (SQL is in the README under Control center).
- [ ] Review `docs/security/accepted-advisor-warnings.md` and run the Supabase security and performance advisors.
- [ ] Turn on database backups and confirm you know how to restore one.
- [x] **Upgrade the Supabase project to the Pro plan** (done 2026-12-23) (leaked password protection below needs it; backups are better on it too). *Decided 2026-11-29: do this first.*
- [x] Authentication > Sign In / Providers > Email: switch on (done 2026-12-23) **Prevent use of leaked passwords** (checks new passwords against HaveIBeenPwned; it does not force existing users to change theirs).
- [x] Same screen: confirm **Confirm email** is on, and set a minimum password length of 10 or more. (Done 2026-12-23.)
- [ ] After turning on leaked-password protection, try a known-breached password (for example `Password123!`) on `/signup` and on the password-reset form. Both should say the password is not allowed, in words a customer can follow. If the form shows a generic error, fix the wording (see `src/components/auth/auth-form.tsx` and `src/components/control/reset-password-form.tsx`).
- [x] Re-run the security advisor: the "Leaked Password Protection Disabled" warning is gone (checked 2026-12-23).

**Staging:** a separate copy for trying changes first is described in `docs/staging-setup.md`.

**Hosting (Vercel)**
- [x] Set the Supabase URL, publishable key, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`. (Checked in Vercel: all four are set for Production.)
- [x] Leave `DMS_ALLOW_DEV_MODE` unset (it must never be on with real client data). (Checked in Vercel: not set.)
- [ ] Set `NEXT_PUBLIC_SITE_URL` only if the live address is not `https://www.adflo.pro`.
- [ ] Confirm `adflo.pro` redirects to `www.adflo.pro` and HTTPS works on both.
- [x] **Upgrade Vercel to the Pro plan** (done 2026-12-23; the Hobby plan is for non-commercial use, and Pro gives cron jobs that fire on the minute, not within an hour).
- [ ] Set a spend limit under Vercel Billing > Spend Management.
- [ ] Check the function region: `vercel.json` says `pdx1` (next to the database in us-west-2) but the project setting shows `iad1`. Make sure functions run in Portland.
- [x] All 22 crons in `vercel.json` are registered and Active in Vercel (Settings > Cron Jobs, checked 2026-12-23), and 20 had run successfully by then (`job_runs`).
- [x] Day after the upgrade (2026-12-24): all 19 jobs due that day ran within about a minute of their scheduled time (on 12-23 they ran up to an hour late), and `facebook-agent` ran at 14:41 UTC ("no post planned today, queue full"). Checked 2026-12-25 in `job_runs`.
- [ ] Confirm the crons in `vercel.json` run. Every job records its last run, and Control center > Monitoring lists each one with when it last ran (the list in `src/lib/control/jobs.ts`).
- [x] Production build passes: `npm run build`. (Passes locally, and Vercel builds and deploys `main` cleanly.)

**Addy (assistant)**
- [x] Set `ANTHROPIC_API_KEY` on the host (Sensitive, Production). Control center > Monitoring's "Assistant (Addy)" line now tests the key with Anthropic and is green. Haiku is the default model; `ASSISTANT_MODEL` is not needed.
- [ ] Set a monthly spending limit on the Anthropic account.
- [ ] Rotate the key that was pasted into a chat during setup: create a new one in the Anthropic Console, replace it in Vercel, redeploy, then revoke the old one. Monitoring turns green again when the new key works.
- [ ] Try Addy as a customer on a workspace with the AdFlo plan: a record question ("Which licenses expire in the next 60 days?"), a request ("Invoice Acme $500 due Friday"), and a first invoice from a workspace with no invoices yet.

**Automations (first live run)**

Every automation is off until a workspace switches it on (Settings > Automations, Notifications), so none of these emails anyone until you decide. Each job can be tried safely first: call it with `?dry=1` and the cron secret (`curl -H "Authorization: Bearer $CRON_SECRET" "https://www.adflo.pro/api/maintenance/<job>?dry=1"`); a dry run counts what it would do and changes nothing.
- [ ] `CRON_SECRET` is set (16 or more characters) and the email settings in section B are done. Monitoring shows "Reminder email" and "Onboarding email" green.
- [ ] Dry-run each job once and read the counts: `renewal-reminders`, `invoice-automation`, `vendor-chase`, `packet-reminders`, `vendor-packets`, `auto-tasks`, `scheduled-reports`, `week-ahead`, `trial-nudges`, `monthly-billing`. `week-ahead` only runs on Mondays and `monthly-billing` only on the 1st to 3rd unless called with `&force=1`.
- [ ] In a test workspace of your own, switch on one automation at a time and confirm the first email arrives, reads well, and its reply goes to the address you expect. Check the Activity log shows a line from "AdFlo" for each thing it did.
- [ ] Before the 1st of the next month: if anyone created billing invoices in their browser, have them press "Move to the database" on Control center > Billing, so `monthly-billing` does not duplicate them. After the 1st, check Billing for the new drafts and the notice email.
- [ ] After the first scheduled day of each job, Monitoring shows it green with its counts. A job that shows "has not run yet" a day after its time means the cron is not set up in Vercel.
- [ ] Decide when to switch each automation on for real customers. Recommended order: renewal emails and week-ahead first (they only email the owner), then invoice reminders, vendor chase, and packets last (they email people outside the business).

## B. Money and email

**Billing (Stripe)**
- [x] Create the products and prices: $99/month, $990/year, $10/month per extra seat, plus the annual seat price.
- [x] Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` and `STRIPE_PRICE_EXTRA_SEAT` (Vercel, production, live keys).
- [x] Point a Stripe webhook at `https://www.adflo.pro/api/stripe/webhook`, sending `checkout.session.completed` and `customer.subscription.created`, `.updated` and `.deleted`.
- [x] Add a seat and use the billing portal on a live test subscription (adding an extra-seat line raised the seat limit from 1 to 2; the portal opens). Seats must be a line on the AdFlo subscription, not a separate subscription.
- [ ] Rename the Stripe product "AdFlo Core +" to "AdFlo" (customers see it on invoices and the portal).
- [ ] Tax: Stripe added sales tax to a test invoice while tax location is "Not registered". Confirm with your accountant whether to collect tax and set up Stripe Tax accordingly.
- [x] Live purchase and refund: a real $0.50 charge through checkout (coupon taking $98.50 off the $99 price), then cancelled and refunded. The webhook set the Stripe customer, subscription and status, and the cancellation reached the client record. Note: stripe test cards are declined on live, so test with a real card and a coupon.
- [x] Confirm the 14-day trial ends as intended (pause, then pay to continue). An expired trial is stopped at "Your free trial has ended", and paying creates the workspace and clears the trial date.

**Email**
- [x] Set `SMTP_USER` and `SMTP_PASSWORD` (Google app password) so demo requests, partner inquiries and onboarding emails send. (Both are set in Vercel. The send-yourself test below still confirms they work.)
- [ ] Add the "Send mail as" aliases in Workspace: onboarding@, reminders@, documents@ and billing@ (and sales@ and support@ if they are not real mailboxes).
- [x] Set SPF, DKIM and DMARC for adflo.pro. (Done 2026-12-03 in GoDaddy DNS and Google Workspace; a test email showed SPF, DKIM and DMARC all passing, with DMARC at `p=quarantine`. See `docs/email-authentication.md`.)
- [ ] Optional: `RESEND_API_KEY` for better deliverability of renewal reminders.
- [ ] Optional: connecting the customer's own Gmail or Outlook to the Inbox (`docs/inbox-setup.md`, "Connect the customer's own email"): `MAILBOX_TOKEN_KEY`, the Google and Microsoft app credentials in Vercel, Google's verification (weeks; start early), and migration `20261217110000_inbox_mailbox.sql`.
- [ ] Optional: the document inbox (customers email documents to the workspace's own address). Follow `docs/inbox-setup.md`: the `inbox.adflo.pro` MX record, an inbound mail provider, `INBOUND_MAIL_SECRET` in Vercel, and migration `20261217100000_document_inbox.sql`.
- [ ] Send yourself each kind: sign-up confirmation, password reset, renewal reminder, share link, onboarding invite. Check they land in the inbox, not spam.
- [ ] Paste the templates in `docs/email-templates/` into Supabase Auth email settings.

## C. Verify on the live site

- [ ] Sign up, create a workspace, sign out and back in.
- [ ] Upload a document, search for text inside it, create and open a share link.
- [ ] `/control`: sign in as Owner with an authenticator code. A non-staff account must get a 404.
- [ ] Send a password reset from the Control center and follow the link.
- [ ] Ask Addy to set up a business: it should point you to Settings, install nothing, and refuse card numbers and passwords.
- [ ] Add a license with an expiry date and confirm the Dashboard, calendar and reminder email show it.
- [ ] Add a second user (seat) and confirm the seat limit and billing update.
- [ ] Submit the demo form and the `/partners` form on the live site; both must arrive in the sales inbox.
- [ ] Control center > Monitoring: every health check green.
- [ ] Check the site on a phone (landing page, sign-up, the app).
- [ ] Industries: in Control center > Industries only contractors are switched on for new sign-ups.
- [ ] Run the e2e suite against a warmed dev server (see note below) and `npm test`.

## D. Legal and trust

- [ ] Terms of Service: the page exists at `/terms`. Have a lawyer or a vetted template review it (liability, refunds, cancellation, acceptable use) before you take payments.
- [ ] Privacy policy reviewed against what you really collect (Supabase, Stripe, Anthropic, email providers).
- [ ] Make sure the compliance disclaimer matches the terms: AdFlo helps customers stay organized and aware of dates, it does not guarantee compliance.
- [x] Add a short security and data-handling page (backups, access controls, deletion). Only claim what is implemented. Done: `/security`. It deliberately says nothing about backup frequency; add a statement once the Pro plan's backups are confirmed (see section A).
- [ ] Check the name and trademark (AdFlo/Adflo) before spending on marketing.
- [ ] Business basics: business bank account for Stripe payouts, tax setup for sales tax or VAT if it applies.

## E. Support

- [ ] support@adflo.pro is monitored; 1 business day reply as written in `docs/support/support-policy.md`.
- [ ] Onboarding runbook (`docs/support/onboarding-runbook.md`) read by whoever runs onboarding calls.
- [ ] Decide who watches the Monitoring page and error log daily during the pilot.
- [ ] Status page at `/status` loads and reflects real health.

- [ ] Send yourself the test copy of the January 15 launch list invitation from Monitoring (`docs/launch-list.md`). Optional: `MARKETING_POSTAL_ADDRESS` adds a mailing address to it.

## F. Soft launch (open sign-up, quiet promotion)

Replaces the earlier invite-only pilot. Sign-up is open to the public, so the security fixes marked "before public launch" in `docs/security/open-findings-decisions.md` must ship first.

**Gates before sign-ups open to strangers**
- [ ] Finding 12 (accepted for the $500 Google Ads test, 2026-12-20; needed before the public launch): shared rate limiter on `/share/*`, `/api/demo-request`, `/api/partner-request` and `/api/assistant`. Code is in (`checkRateShared`, Upstash Redis when configured). Still to do: set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel Production, and check that a forged `X-Forwarded-For` does not change the counted address.
- [x] Finding 14: "Uploaded by" label read from `workspace_members`, and the documents guard refuses edits to it (`20261214130000_uploaded_by_name_guard.sql`). Tests in `supabase/tests/open_items.sql`. Apply the migrations to production first.
- [x] Finding 16: a removed member's share links are revoked (`dms_remove_member` in `20261112201947_security_open_items.sql`; in-memory store matches). Apply that migration to production first.
- [ ] Finding 19 (with finding 23): enforce the CSP `script-src` policy after reviewing `[csp-report]` logs.
- [x] Confirm the trial, plan and seat limits for a stranger's first sign-up match section B. Checked 2026-12-17: `TRIAL_DAYS` is 14 and `start_trial` on production creates a 14-day trial (`20261204100000_trial_14_days`); the plan is $99 with 1 seat included and $10 per extra seat (`src/lib/control/tiers.ts`).

**Soft launch**
- [ ] Open sign-up at adflo.pro with the 14-day trial and the standard $99/month plus $10/seat price. Pilot terms in `docs/pilot-terms.md` are not needed for this; the standard terms at `/terms` apply, once counsel has reviewed them (section D).
- [ ] No paid ads or broad announcement. Share with your own network and trade groups.
- [ ] Watch Control center > Monitoring and the error log daily for the first 2 weeks.
- [ ] Support on support@adflo.pro within 1 business day (section E). Onboarding help follows `docs/support/onboarding-runbook.md` for anyone who asks for a call.
- [ ] Ask each new workspace about its first week: what they tried and what confused them.
- [ ] Week 4 review: sign-ups, activation, trial-to-paid, cancellations, costs (Supabase, Vercel, Anthropic). Decide what to fix next.

**Staging:** once the first customer pays, the staging rule in `CLAUDE.md` applies to billing, sign-in, migrations and email or data-deletion changes. Set up staging (`docs/staging-setup.md`) before then.

## G. Public launch (after the soft launch)

- [ ] Real product demo videos (one problem, one workflow each), with screens readable on mobile.
- [ ] Ad closing card reads **www.adflo.pro**.
- [ ] Partner outreach: associations, trade schools, insurance agencies, consultants, suppliers. Settle referral terms first, then update `/partners`.
- [ ] Track leads, demos, trial starts, paid conversions, activation, cancellations and referral source.
- [ ] LinkedIn and Facebook presence, plus industry landing pages.
- [ ] Keep spend low until a channel shows retained customers.

## Notes

- **Running e2e in a slow container:** the dev server compiles each page on first visit, which can take ~30 seconds and time tests out. Request each route once before running the suite.
- **Copy rules:** use "Administrative Operations Platform". Say plainly that AdFlo is not a CRM, not an ERP, and not accounting, bookkeeping or payroll software. Make no guarantees about compliance or savings.

## Two editions (AdFlo Standard $69, AdFlo AI $99)

Code is in place; before it can sell, in Stripe and the database (billing change, so staging first once there is a paying customer):

- [ ] Create two Stripe prices on one product each: Standard `$69/month` and `$690/year`. The extra seat stays `$10/month` and is shared by both editions.
- [ ] Set `STRIPE_PRICE_STANDARD_MONTHLY` and `STRIPE_PRICE_STANDARD_ANNUAL` (Vercel, and the staging project with test-mode ids). Until they are set, the Standard checkout answers "not available yet" and AI checkout is unchanged.
- [ ] Apply `supabase/migrations/20261224100000_standard_edition.sql` (adds the `adflo-standard` plan and its storage rule). Existing clients stay on `adflo` (AdFlo AI).
- [ ] In the Stripe customer portal, allow switching between the AI and Standard prices so customers can change edition; the webhook moves the workspace's plan from the price.
- [ ] Per the proposal, validate the economics (hosting, support, payment fees, storage and AI usage) before publishing the prices. Pilot customers already quoted $99 are unaffected.
