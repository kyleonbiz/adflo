# Facebook posting agent

Drafts practical posts for AdFlo's own Facebook Page, lets staff approve them, then publishes them. Nothing is published without an approval.

## How it works

1. The daily job `/api/maintenance/facebook-agent` (14:41 UTC) publishes at most one approved post that is due, then, if fewer than 3 posts are waiting, asks Claude for one new draft.
2. Topics rotate through `TOPICS` in `src/lib/facebook/posts.ts` (practical problems for contractors and property managers). The prompt in `src/lib/facebook/draft.ts` carries the product positioning: AdFlo sits alongside accounting and payroll, never replaces them, and only claims what ships today.
3. A draft that breaks the wording rules (`postProblems`: retired names, replacement or guarantee claims, placeholders, length) is retried once, then dropped.
4. Staff review drafts in **Control center > Social posts**: edit, approve, reject or retry a failed one. Owner and Support can change posts; Billing can only read.
5. The next run publishes approved posts. The row is claimed before posting, so a retry never posts twice.

`FACEBOOK_AUTO_APPROVE=on` skips step 4: drafts that pass the wording checks are approved automatically and go out on the next run. Off by default.

## Setup

- Apply `supabase/migrations/20261226100000_facebook_posts.sql`.
- `ANTHROPIC_API_KEY` (already used by Addy) drafts the posts. `FACEBOOK_AGENT_MODEL` overrides the model.
- Create a Meta app, add the **Pages** use case, and get a long-lived **Page access token** with `pages_manage_posts` and `pages_read_engagement` for the AdFlo Page. For your own Page, with you as admin of the app, no app review is needed.
- In Vercel set `FACEBOOK_PAGE_ID` and `FACEBOOK_PAGE_TOKEN`. Without them the agent still drafts and the page says Facebook is not connected.
- The Monitoring page shows the job's last run.

## Not included

Images, comments, replies, analytics, and posting for clients' own Pages.
