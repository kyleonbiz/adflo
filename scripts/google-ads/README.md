# Google Ads agent (pre-launch credit test)

Implements the "Exception: Google Ads credit test" in `docs/advertising-plan.md`. Edit `campaign.json`, never the scripts, to change keywords, copy or budget.

```bash
node scripts/google-ads/create-campaign.mjs            # dry run: validates, sends nothing
node scripts/google-ads/create-campaign.mjs --apply    # creates the campaign PAUSED
node scripts/google-ads/report.mjs --signups 7         # spend, clicks, cost per sign-up, stop rules
node scripts/google-ads/report.mjs --signups 0 --pause # also pauses if a stop rule trips
```

Nothing is ever enabled by the scripts. You enable the campaign in the Google Ads UI after review.

## One-time setup (not in the repo)

1. Google Ads account with the $500 promo credit applied. Check the credit's expiry in Billing; the campaign runs 20 days.
2. API access: a **developer token** (Google Ads > Tools > API Center; Basic access approval can take days), an OAuth client (Google Cloud Console) and a refresh token for the account.
3. Export, in your own shell only (never commit): `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID`, and `GOOGLE_ADS_LOGIN_CUSTOMER_ID` if using a manager account.
4. `GOOGLE_ADS_API_VERSION` defaults to `v21`; set it to a current version if Google has retired that one.

## Before enabling (plan pre-flight)

- Finding 12: accepted for the test (spam protection is built into the forms; Upstash comes before the public launch).
- Go-live checklist section C passes on the live site (sign up, demo form, `/partners` form).
- Plausible analytics switched on and the privacy page updated (`docs/analytics.md`).
- Account billing has a hard cap; the campaign also ends itself after 20 days.
