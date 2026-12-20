# Decisions on open security findings 12 to 19

Status: **Accepted by the owner on 2026-12-02.** Findings marked Fix stay open until the fix ships. Finding numbers are from the first review in `README.md` ("Open items (not fixed)").
A finding is closed when it is accepted or fixed.

| # | Sev | Decision | When | Accepted by / date |
|---|-----|----------|------|--------------------|
| 12 | Low | Accept for the pilot, then add a shared limiter | Before public launch | Owner, 2026-12-02 |
| 13 | Low | Accept, with a standing code-review rule | Ongoing | Owner, 2026-12-02 |
| 14 | Low | Fix | Before public launch | Owner, 2026-12-02 |
| 15 | Low | Accept for the pilot | Revisit at day 30 | Owner, 2026-12-02 |
| 16 | Low | Fix | Before public launch | Owner, 2026-12-02 |
| 17 | Low | Accept | Revisit if a new file type is allowed | Owner, 2026-12-02 |
| 18 | Info | Accept | None | Owner, 2026-12-02 |
| 19 | Info | Fix: enforce `script-src` (same work as finding 23) | Before public launch | Owner, 2026-12-02 |

## 12. In-memory rate limiter and spoofable `X-Forwarded-For`
**Decision: accept for the pilot; add a shared limiter before public launch.**
- Share tokens are 256-bit, so guessing them is infeasible. The limiter only reduces noise.
- The spoofing risk is on hosts that append to `X-Forwarded-For`. Vercel sets the header itself from the real client address, so verify on production that a request with a forged header does not change the key `clientKey()` sees.
- The in-memory limiter is per serverless instance, so the real ceiling is `max` times the number of instances.
- **Fix when:** before sign-ups open to the public. Add a Vercel WAF rate-limit rule (or Upstash Redis) on `/share/*`, `/api/demo-request`, `/api/partner-request` and `/api/assistant`.
- **Status:** code done. `checkRateShared` (`src/lib/dms/server/rate-limit.ts`) keeps the count in Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, and falls back to the per-instance limiter otherwise or if Redis fails. It is used by `/share/*`, `/api/demo-request`, `/api/partner-request` and `/api/assistant`. **Still to do:** add the two variables in Vercel (Production), then check that a request with a forged `X-Forwarded-For` is counted under the real address.
- Sign-in, sign-up and password reset call Supabase Auth directly, so they depend on Supabase's own limits and CAPTCHA, not on this limiter.

## 13. Guard bypass through the transaction-local setting `dms.rpc`
**Decision: accept, with a standing rule.**
- Safe today: PostgREST cannot call `set_config`, and no function runs caller-supplied SQL.
- **Rule:** no new database function may execute SQL text from the caller. Check this in review of every migration.
- Cheap follow-up: a test in `supabase/tests` that fails if any `public` function takes a text argument and calls `EXECUTE`.

## 14. "Uploaded by" label can be spoofed by editors
**Decision: fix before public launch.**
- Only signed-in editors inside their own workspace can do this, and the real `uploaded_by` id and the audit actor stay correct. So it is a display-label integrity issue only.
- The fix is small: have `dms_begin_upload` read the name from `workspace_members` instead of `p_user_name`, and add a policy or trigger that blocks editing `uploaded_by_name`. Add a case to `supabase/tests/rls.sql`.
- Acceptable for pilot clients, who know each other. Fix before strangers share a workspace.

## 15. Many pending uploads can reserve quota
**Decision: accept for the pilot; revisit at the day-30 usage check.**
- It is an insider problem: an editor can only use up their own workspace's 20 GB, rate limited to 60 a minute.
- Lowering `DMS_PENDING_UPLOAD_MAX_AGE_HOURS` helps less than it looks. The cleanup cron runs once a day (`17 3 * * *` in `vercel.json`), so stale reservations clear within about a day whatever the age is set to.
- **If it becomes a problem:** add a per-user cap on pending uploads in the database, or run the cleanup more often.

## 16. Share links outlive the member who created them
**Decision: fix before public launch.**
- Today an admin can revoke links from the document panel, but removing a member does not do it. For contractors, with turnover and subcontractors, a departed worker keeping working share links is a realistic complaint.
- Simplest fix: when a member is removed, revoke the links they created. Alternative: show "created by a former member" and prompt the admin.
- For the pilot, add one line to the offboarding steps in the onboarding runbook: revoke the leaver's share links.
- **Status:** done. `dms_remove_member` revokes the removed member's active links (`20261112201947`, tested in `supabase/tests/open_items.sql`); the in-memory store now does the same (`tests/unit/team.test.ts`).

## 17. Stored `Content-Type` is not compared with the file extension
**Decision: accept.**
- Finalize already checks size and magic bytes, and the bucket allows no script-capable type. The impact is a mislabelled download.
- Revisit only if SVG, HTML or any other script-capable type is ever allowed.

## 18. CSV or Excel formula injection
**Decision: accept.**
- This concerns uploaded files that are downloaded again unchanged, so the content is the uploader's own.
- The app's own CSV exports already neutralise formulas: `csvCell` in `src/lib/csv.ts` prefixes cells starting with `=`, `+`, `-`, `@`, tab or carriage return.
- Check that the other export paths (vendors, projects, reports) go through `csvCell` too, and say so in the review notes.

## 19. No CSP `script-src`
**Decision: fix before public launch (same work as finding 23).**
- Today the full nonce-based policy is only sent as `Content-Security-Policy-Report-Only`; the enforced header is `frame-ancestors`, `base-uri`, `form-action` and `object-src` only.
- Steps: review the `[csp-report]` lines in Vercel logs after using every module on production, then enforce the policy, then run the e2e suite.
- **Switch:** the code is ready. Set `CSP_MODE=enforce` in Vercel Production and redeploy to send the policy as `Content-Security-Policy` (blocking). Unset it or set anything else, then redeploy, to go back to report-only. Environment changes reach only new deployments, so rollback means redeploying the last good one. Do it after the log review above, and watch `[csp-report]` and the app for a day.
- `/invoice/[token]` uses `dangerouslySetInnerHTML` (finding 23), so this is the backstop for that page.
