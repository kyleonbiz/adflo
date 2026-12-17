# Spec: Document inbox

Status: built (first version). Positioning: see `CLAUDE.md`. It is part of the administrative layer: documents that arrive by email land
in one place instead of in someone's personal inbox.

## Purpose

Customers, vendors, insurers and the team can email a document to the workspace's own address. It waits in the **Inbox** until a person
files it in E-Files or dismisses it. Nothing goes into E-Files on its own, so spam and mistakes never reach the record.

## How it works

0. **The customer's own email (preferred).** An owner or admin connects Gmail or Outlook (OAuth; read and send only). Mail with kept kinds
   of attachments that arrives after connecting is pulled into the Inbox: when the page is open (at most once a minute) and by a daily
   job. Nothing in the mailbox is changed. **Reply** sends from that same address in the same conversation. One mailbox per workspace;
   the refresh token is stored encrypted (AES-256-GCM, `MAILBOX_TOKEN_KEY`) in a table only the server can read. The private forwarding
   address below remains as a second way in. Setup: `docs/inbox-setup.md`.

1. **The address.** Each workspace has `<token>@<INBOUND_MAIL_DOMAIN>` (default `inbox.adflo.pro`). The token is random and secret. Owners and
   admins can replace it (the old address stops working at once). Members with edit access can see it.
2. **Receiving.** The mail provider forwards each message to `POST /api/inbound-mail` (secret in the URL or a header). The route finds the
   workspace by the token in the recipient address, stores the message, and keeps the attachments in the private `inbox` storage bucket.
   Unknown addresses and repeats of the same message id are accepted and ignored (the provider must not retry them).
3. **Reviewing.** `/app/inbox` lists messages, newest first, with sender, subject, text and attachments. Each attachment can be opened.
4. **Filing.** "File in E-Files" uploads the attachments through the normal E-Files upload, as the signed-in person, so the usual size,
   type and quota checks and the activity log apply. The item is then marked filed. "Dismiss" discards it. Either way the stored
   attachments are removed from the inbox at once (filed ones live in E-Files now), and the line stays as a record.

## Limits

- Kept types: PDF, Word, Excel, PowerPoint, CSV, text, JPEG, PNG (what E-Files accepts). Anything else is listed as "not kept".
- Up to 10 attachments and 8 MB each per message, 20 000 characters of text, 100 messages a day per workspace.
- At most 200 unhandled messages per workspace; beyond that new mail is refused until some are filed or dismissed.
- Hosting limit: on Vercel a request over about 4.5 MB is refused by the platform, so a message with more than roughly 3 MB of
  attachments never arrives. Raise it by hosting the webhook elsewhere or choosing a provider that sends attachments by link.

## Security

- The webhook needs `INBOUND_MAIL_SECRET`; without it the route refuses everything.
- The workspace is found only by the secret token. Attachments are never public: the server checks the person belongs to the workspace
  and hands out a short-lived download link.
- Received content is untrusted: text is shown as plain text, file names are cleaned, and nothing is opened or run.
- Deleting a workspace removes its inbox rows (cascade) and its stored attachments.

## Provider setup (not done in code)

The step-by-step guide is `docs/inbox-setup.md`. In short:

Any inbound-email service that can POST JSON works. The route reads Postmark's inbound format (`From`, `ToFull`, `Subject`, `TextBody`,
`MessageID`, `Attachments[{Name, Content, ContentType}]`) and a simple generic form (`from`, `to`, `subject`, `text`, `messageId`,
`attachments[{name, content, type}]`, content in base64). Steps: pick the inbound domain, point its MX record at the provider, add the
webhook `https://<site>/api/inbound-mail?key=<INBOUND_MAIL_SECRET>`, set `INBOUND_MAIL_SECRET` (and optionally `INBOUND_MAIL_DOMAIN`),
and apply migration `20261217100000_document_inbox.sql`.

## Not in the first version

Replying to messages that came by forwarding, composing new mail, several mailboxes per workspace, live push instead of checking, forwarding rules, automatic filing by sender, reading attachments' text, a count badge in the menu.
