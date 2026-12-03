# Incident plan (draft)

**Status: draft** for the owner to review. It lists what we can look at after something goes wrong, and how far back.

## Where evidence lives and how long it is kept
| Source | What it shows | Kept | Notes |
|---|---|---|---|
| Supabase logs (API, auth, Postgres, storage) | requests, sign-ins, errors | at least 22 days observed on adflo-test; the plan sets the limit (Pro: 7 days of the dashboard log explorer is documented, so **confirm**) | Export anything needed for a case straight away |
| `staff_audit_log` table | every action staff take in Control center | indefinite (our database) | the main record of staff access |
| `app_errors` table | server and browser errors | until cleaned up by the maintenance job | |
| Vercel runtime and build logs | function errors, deploys | depends on plan `[confirm]`; short on Hobby, longer on Pro | |
| Stripe events | payment and subscription history | Stripe keeps these | |
| Email sender (Google) | sent mail | Google Workspace Admin audit | |

**Gap to close:** if an incident could take longer than ~7 days to notice, a plan with longer log retention or a log drain is needed. The DB audit tables already cover staff activity without it.

## First hour
1. Contain: disable the affected account (Control center), rotate the exposed key in Supabase / Vercel / Stripe.
2. Preserve: export the Supabase and Vercel logs for the window before they roll off.
3. Scope: use `staff_audit_log`, the auth logs and storage logs to list which workspaces and files were touched.
4. Fix, then record what happened and what changed.

## Telling customers
Affected customers are told without undue delay, and within the legal deadline that applies to them `[confirm with counsel]`. Say what happened, what data was involved, what we did and what they should do.
