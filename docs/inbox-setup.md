# Document inbox: setup guide

The inbox lets a workspace receive documents by email at its own private address (`<token>@inbox.adflo.pro`). Messages wait on
`/app/inbox` until someone files them in E-Files or dismisses them. How it behaves is in `docs/specs/inbox.md`. This guide covers the
one-time setup that makes mail actually arrive. The code is already built; nothing below needs a code change.

**About 30 minutes, plus DNS wait time.** You need access to the DNS for `adflo.pro` (GoDaddy), the Vercel project, and a mail provider
account. Do the steps in order.

## How mail gets there

```
someone emails  abc123…@inbox.adflo.pro
      │  (MX record on the inbox.adflo.pro subdomain points at the provider)
      ▼
inbound mail provider  ──POST (JSON, secret in the URL)──▶  https://<site>/api/inbound-mail
                                                              │ finds the workspace by the token in the address
                                                              ▼
                                         message + attachments stored, shown on /app/inbox
```

AdFlo does not run a mail server. A provider receives the email, turns it into JSON and posts it to the webhook.

## 1. Use a subdomain, never the main domain

`adflo.pro` already receives mail through Google Workspace. **Do not change the MX records on `adflo.pro` itself**: that would
send the team's real mail to the provider. Use the subdomain `inbox.adflo.pro` for the inbox. Its MX record is separate and does
not affect `@adflo.pro` mailboxes.

## 2. Pick a provider

AdFlo reads **Postmark's inbound format** directly, so Postmark is the easiest choice and the one this guide follows. Any provider
that can POST JSON to a URL also works if it can send the plain form described in step 7.

Check the provider's current pricing and its limit on message size before committing: both change, and a free tier may cap how many
messages arrive each month.

## 3. Create the inbound stream (Postmark)

1. Sign in at postmarkapp.com and create a **Server** (for example "AdFlo inbox"), or open an existing one.
2. Open that server's **Inbound** message stream. (If your account shows no inbound stream, check that the plan includes inbound mail.)
3. Note the **inbound domain** setting. Set it to `inbox.adflo.pro`, so any address at that domain is accepted, not only the
   provider's own `@inbound.postmarkapp.com` address.

Button names in the Postmark dashboard may differ a little from these. The idea is: one inbound stream, for the domain
`inbox.adflo.pro`, that forwards to a webhook.

## 4. Add the MX record in GoDaddy

In GoDaddy's DNS for `adflo.pro`, add one record:

| Type | Name | Value | Priority |
|---|---|---|---|
| MX | `inbox` | `inbound.postmarkapp.com` | 10 |

Name is just `inbox` (GoDaddy adds `.adflo.pro`). Use the value your provider shows if it differs. DNS usually updates within an hour
but can take longer. You do not need SPF or DKIM records for receiving.

Check it with: `dig MX inbox.adflo.pro +short` (it should print the provider's host).

## 5. Make a secret

Generate a long random secret. On any computer with OpenSSL:

```bash
openssl rand -hex 32
```

Keep it somewhere private (a password manager). Do not paste it into chat, a ticket or the repository. Anyone who has it can add
messages to every workspace's inbox, so treat it like a password.

## 6. Set the environment variables in Vercel

In the Vercel project, under **Settings, Environment Variables**, add (for Production):

| Name | Value |
|---|---|
| `INBOUND_MAIL_SECRET` | the secret from step 5 |
| `INBOUND_MAIL_DOMAIN` | only if you did not use `inbox.adflo.pro`; otherwise leave it out |

Then **redeploy** so the running site picks them up. Without `INBOUND_MAIL_SECRET` the webhook refuses everything, which is the
safe default.

Confirm the site already has the settings the inbox needs from earlier work: `SUPABASE_SERVICE_ROLE_KEY` and the Supabase URL.

## 7. Point the provider at the webhook

In Postmark's Inbound stream settings, set the **Webhook URL** to:

```
https://<your-site>/api/inbound-mail?key=<the secret from step 5>
```

Use the live site's address, for example `https://www.adflo.pro/api/inbound-mail?key=…`. The route also accepts the secret in an
`x-inbound-secret` header or as the password of HTTP Basic auth, if your provider prefers one of those.

Postmark expects an HTTP 200 answer. The route answers 200 for messages it stores, repeats, and addresses it does not know (so the
provider does not retry them), and an error only for a wrong secret (401), an unreadable body (400) or a problem on our side (500).

**Other providers.** Anything that can POST JSON works if it sends:

```json
{
  "from": "sender@example.com",
  "fromName": "Sender Name",
  "to": ["<token>@inbox.adflo.pro"],
  "subject": "Insurance certificate",
  "text": "Plain text of the message",
  "messageId": "unique-id-for-this-message",
  "attachments": [{ "name": "coi.pdf", "type": "application/pdf", "content": "<base64 of the file>" }]
}
```

## 8. Apply the database migration

The inbox needs `supabase/migrations/20261217100000_document_inbox.sql`. It was applied to the `adflo-test` project on 2026-12-17.
Any other Supabase project that runs the live site needs it too (the page says "The inbox is not switched on for this workspace yet"
until it exists). Per `CLAUDE.md`, migrations go through staging first once there is a paying customer.

## 9. Test it

**a. Without a provider (checks the secret, the database and the page).** Open `/app/inbox` signed in, and copy the address shown.
Then, from a terminal (replace the three placeholders; put the secret in an environment variable so it stays out of your shell history):

```bash
read -rs SECRET && export SECRET        # type or paste the secret, press Enter
curl -sS -X POST "https://<your-site>/api/inbound-mail?key=$SECRET" \
  -H 'content-type: application/json' \
  -d '{"from":"test@example.com","to":"<the address from the Inbox page>","subject":"Test message","text":"Hello from curl","messageId":"test-1"}'
```

You should get `{"ok":true}` and, after refreshing, a "Test message" card under **Waiting**. Sending the same `messageId` twice shows one
card. A wrong secret gives `{"ok":false}` with status 401.

**b. With real mail.** From a personal email, send a message with a small PDF attached to the address on the Inbox page. It should appear
within a minute. Open the PDF from the card, then click **File in E-Files** and confirm it shows up in E-Files, and that the card moves to
**Handled**.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| Inbox page says "not switched on for this workspace yet" | The migration (step 8) is not applied to the database the site uses. |
| `curl` returns 401 | `INBOUND_MAIL_SECRET` is not set on the deployed site, the site was not redeployed after setting it, or the key in the URL differs. |
| `curl` returns 503 | `SUPABASE_SERVICE_ROLE_KEY` is missing on the deployed site. |
| `curl` returns 200 but nothing appears | The address in `to` is not this workspace's current address (it may have been replaced), or the inbox domain differs from `INBOUND_MAIL_DOMAIN`. Unknown addresses are silently ignored on purpose. |
| Real email never arrives, curl works | The MX record is wrong or has not spread yet (`dig MX inbox.adflo.pro`), or the webhook URL in the provider is wrong. Check the provider's inbound activity log: it shows each message and the webhook's answer. |
| Mail with a large attachment never arrives | Vercel refuses requests over about 4.5 MB, so a message with more than about 3 MB of attachments never reaches AdFlo. Ask the sender to split it or use a link. |
| A file shows "Not kept" | Only PDF, Word, Excel, PowerPoint, CSV, text, JPEG and PNG are kept. |
| Messages stop arriving for one workspace | That workspace has reached 100 messages in a day or 200 waiting. Filing or dismissing messages frees room. |

## Keeping it safe

- **If an address leaks** (it gets spam), an owner or admin opens `/app/inbox` and chooses **Replace address**. The old one stops working
  at once.
- **If the secret leaks**, generate a new one (step 5), change it in Vercel, redeploy, and update the webhook URL in the provider.
- Nothing received reaches E-Files until a person files it, and attachments are never public.
- Received mail is somebody else's data: do not forward the provider's logs, and do not paste message contents into tickets.
