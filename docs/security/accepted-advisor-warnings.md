# Supabase advisor warnings we accept

Last reviewed: 2026-12-23 against the hosted `adflo-test` project (counts below are from that run; the 2026-12-03 counts were the same except RLS-no-policy, 5, and leaked-password protection, then off). Re-run both advisors (Supabase dashboard > Advisors, or the
`get_advisors` tool) after every migration and before launch. Anything new that is not listed here needs a decision.

## Security

| Warning | Count | Decision | Why |
|---|---|---|---|
| Public can execute a `SECURITY DEFINER` function | 5 | **Accepted** | `agreement_public_view` and `agreement_public_accept` are what the public agreement link calls, so signed-out visitors must reach them. Each one checks the secret token itself and returns only that one agreement. Covered by `supabase/tests/control4.sql`. `invite_public_view` and `invite_public_confirm` serve the emailed invitation link and check the hashed token themselves. `signup_is_open` returns only whether sign-up is open, for the sign-up page. |
| Signed-in users can execute a `SECURITY DEFINER` function | 66 | **Accepted** | Clients and staff call these through the app on purpose (`create_workspace`, `dms_*`, `control_*`, `workspace_request_deletion` and `workspace_cancel_deletion`, role helpers). Each checks the caller's role or workspace membership inside the function; there is no policy bypass for anyone else. The access tests in `supabase/tests` (`rls.sql`, `control*.sql`, `open_items.sql`, `workspace_deletion.sql`) prove the checks. A new function in this list must get a test before it ships. Re-checked 2026-12-03: every one of the 66 reads the caller's identity, role or a secret token, except `signup_is_open` (a public boolean) and `support_my_tickets` / `support_ticket`, which are limited to the caller's own workspaces through `support_my_workspaces()`. |
| Leaked password protection disabled | 0 | **Fixed 2026-12-23** | Supabase moved to Pro and "Prevent leaked passwords" was switched on; the advisor no longer lists it. The breached-password test on `/signup` and reset is still to do (go-live checklist, section A). |

| RLS enabled, no policy | 10 (info) | **Accepted** | `calendar_feeds`, `signup_settings`, `stripe_events`, `workspace_usage` and `workspace_usage_daily` are service-role or function-only on purpose: each has RLS on and all access revoked from `anon` and `authenticated`, so no policy is the safe state. Added since: `discord_dashboard`, `marketing_unsubscribes` and `workspace_mailboxes` (no grants to `anon` or `authenticated`, checked 2026-12-23), and `funnel_counts` and `launch_list_signups`, which still hold table grants for `anon` and `authenticated`. With RLS on and no policy those grants return nothing, but revoke them in a migration so the safe state does not rest on RLS alone. |

## Performance (all "info" level)

| Warning | Decision | Why |
|---|---|---|
| Unindexed foreign keys | **Fixed** for the growing tables in `20261117130000_foreign_key_indexes.sql`. The rest are **accepted** | The remaining ones are on small staff-only tables (agreements, support tickets, error log, clients, audit log). Revisit when any passes a few thousand rows. |
| Unused indexes (17, including the nine added in `20261117130000_foreign_key_indexes.sql`) | **Accepted** | The test project has almost no data, so the planner does not use the document search, star, tag and foreign-key indexes yet. Re-check on real data before dropping any. |
