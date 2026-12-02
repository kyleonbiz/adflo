# Staging setup

Staging is a second, separate copy of AdFlo for trying changes before customers see them: its own Supabase project, its own
web address, test Stripe, and no real email. Nothing done in staging touches production data.

**Staging Supabase project:** `adflo-staging` (ref `kpqcdnraihncqiuxbobz`, region us-west-1).
URL `https://kpqcdnraihncqiuxbobz.supabase.co`. The publishable key is safe to put in the browser; the service-role key and
the database password are secrets and live only in Vercel and the Supabase dashboard, never in the repo or in chat.

Pushes to `main` are live releases (Vercel production). Staging is the `staging` branch, which Vercel deploys as a Preview.

## 1. Database (done)

All repo migrations are applied to `adflo-staging`, and its schema, security policies, triggers, function code and
permissions were compared with production and match. Two harmless differences remain: staging has an extra 320-character
limit on the support-ticket requester email, and one support-ticket check lists its allowed values in a different order.

For every new migration, apply it to staging first, try it there, then to production.

- [ ] To re-verify later, run the same catalog comparison on both projects (tables, columns, constraints, indexes, policies,
      triggers, function bodies with comments removed, function and table permissions) and compare the hashes.

## 2. Supabase settings (Dashboard, project `adflo-staging`)

- [ ] Authentication > URL Configuration: set the Site URL to the staging address (see step 3) and allow the redirect URLs
      `/reset-password` and `/auth/callback` on it.
- [ ] Authentication > Multi-Factor: turn on TOTP (staff need an authenticator app).
- [ ] Authentication > Sign In / Providers > Email: **Confirm email** on, minimum password length 10 or more.
      Leaked-password protection needs the Pro plan; it is optional on staging.
- [ ] Authentication > SMTP: leave the built-in sender (or point it at a throwaway mailbox). Do not use the production
      mailbox, so a test can never email a real customer.
- [ ] Storage: confirm the `documents` bucket exists (the migrations create it).

## 3. Vercel (Preview environment for the `staging` branch)

1. Create the branch once: `git push origin main:staging`. From then on, merge or push to `staging` to deploy there.
2. Project > Settings > Environment Variables. Add each of these with the environment set to **Preview** and the branch set
   to `staging` (so ordinary preview deployments of other branches do not get them):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://kpqcdnraihncqiuxbobz.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the staging publishable key (Dashboard > Project Settings > API Keys) |
| `SUPABASE_SERVICE_ROLE_KEY` | the staging service-role key (secret; copy it from the dashboard yourself) |
| `CRON_SECRET` | a new random value, not the production one (`openssl rand -hex 24`) |
| `NEXT_PUBLIC_SITE_URL` | the staging address, e.g. `https://adflo-git-staging-<team>.vercel.app` or a custom `staging.adflo.pro` |
| `STRIPE_SECRET_KEY` | Stripe **test-mode** secret key (`sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | the signing secret of a test-mode webhook pointing at `<staging address>/api/stripe/webhook` |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL`, `STRIPE_PRICE_EXTRA_SEAT` | the matching **test-mode** price ids |
| `ANTHROPIC_API_KEY` | optional; use a separate key with a small spending limit, or leave unset (Addy answers from built-in rules) |

Leave **unset** on staging: `SMTP_USER`, `SMTP_PASSWORD` (no email leaves staging), `DMS_ALLOW_DEV_MODE`, and any live
Stripe key. The Stripe names are read in `src/lib/billing/` and `src/app/api/stripe/webhook/route.ts` (they are not listed in `.env.example`); the rest are in `.env.example`.

3. Redeploy the `staging` branch after the variables are saved (variables apply to new deployments only).
4. If Vercel Deployment Protection is on for previews, keep it on: staging should be visible only to you and your team.

Notes:
- Vercel cron jobs run only on the production deployment, so the scheduled jobs do not run on staging. To try one, call it
  by hand: `curl -H "Authorization: Bearer $STAGING_CRON_SECRET" "<staging address>/api/maintenance/<job>?dry=1"`.
- Links in emails and reset messages use the address the request came in on (not `www.adflo.pro`) outside production, so a
  staging test never produces a link to the live site.

## 4. Seed staging

1. Open `<staging address>/signup` and sign up with your own email, then confirm it.
   (If sign-up says it is by invitation only, open the Supabase SQL editor on staging and run
   `update public.signup_settings set open = true;`.)
2. In the staging Supabase SQL editor, make that account the first Owner:

```sql
insert into public.staff_members (user_id, role, display_name, email)
select id, 'owner', 'Your Name', email from auth.users where email = 'you@example.com';
```

3. Sign in, set up two-factor, and open the Control center.
4. Control center > Industries: switch on **Contractors**, the only industry offered at launch.
5. Control center > Agreements: the six legal templates (Terms, Privacy, and so on) are not copied across. Paste them in, or
   publish short test versions, so the `/terms` pages have something to show.
6. Optional: add a test client and create its workspace so there is something to click through.

## 5. Check that it works

- [ ] `/login` and `/signup` load on the staging address; a new sign-up gets a confirmation email (Supabase's own sender).
- [ ] Control center > Monitoring shows the database and storage checks green; the email checks stay grey or red on
      purpose (no SMTP on staging).
- [ ] A test-mode Stripe checkout (card `4242 4242 4242 4242`) completes and the webhook marks the client paid.
- [ ] Production is untouched: `www.adflo.pro` still shows its own data, and the production Supabase project has no new rows.

## 6. Day to day

1. Work on a branch or on `staging`, push, and open the staging deployment.
2. Apply any new migration to `adflo-staging` first and try the feature.
3. When it works, bring it to `main` (and apply the migration to production). Pushes to `main` go live.

Staging data is disposable. If it gets messy, delete the test clients and workspaces from the Control center, or ask for the
project to be rebuilt from `supabase/migrations`.
