import type { InboundAttachment } from "@/lib/inbox/logic";
import { INBOX_LIMITS, KEPT_TYPES, cleanFileName, fileExtension } from "@/lib/inbox/logic";
import type { Provider } from "./oauth";

/** One message pulled from a connected mailbox, ready to be stored in the Inbox. */
export interface PulledMessage {
  id: string; threadRef: string; fromEmail: string; fromName: string; subject: string; body: string; receivedMs: number; attachments: InboundAttachment[];
}

type Fetch = typeof fetch;
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
const GRAPH = "https://graph.microsoft.com/v1.0/me";
const MAX_PER_RUN = 25;

/** A kept file type we would store (by name), so we never download attachments the Inbox would only discard. */
export const wanted = (name: string) => !!KEPT_TYPES[fileExtension(cleanFileName(name))];

const get = async <T>(f: Fetch, url: string, token: string): Promise<T | null> => {
  const res = await f(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  return res?.ok ? ((await res.json().catch(() => null)) as T | null) : null;
};

/** "Name <a@b.c>" or "a@b.c" into its parts. */
export function parseFrom(v: string): { name: string; email: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+)>\s*$/.exec(v);
  return m ? { name: m[1].trim(), email: m[2].toLowerCase() } : { name: "", email: v.trim().toLowerCase() };
}

// ---------------------------------------------------------------------------------------------------------------- Gmail
interface GPart { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number; data?: string }; parts?: GPart[] }
interface GMessage { id: string; threadId: string; internalDate: string; labelIds?: string[]; payload?: GPart & { headers?: { name: string; value: string }[] } }

const b64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

function walk(p: GPart, out: GPart[] = []): GPart[] { out.push(p); (p.parts ?? []).forEach((c) => walk(c, out)); return out; }

/** New mail with documents attached since `sinceMs`, newest last. Mail the customer sent themselves, drafts, spam and trash are left out. */
export async function pullGmail(token: string, sinceMs: number, own: string, f: Fetch = fetch): Promise<PulledMessage[]> {
  const after = Math.floor(sinceMs / 1000);
  const list = await get<{ messages?: { id: string }[] }>(f, `${GMAIL}/messages?${new URLSearchParams({ q: `has:attachment in:inbox after:${after} -from:me`, maxResults: String(MAX_PER_RUN) })}`, token);
  const out: PulledMessage[] = [];
  for (const { id } of list?.messages ?? []) {
    const m = await get<GMessage>(f, `${GMAIL}/messages/${id}?format=full`, token);
    if (!m?.payload) continue;
    const ms = Number(m.internalDate);
    if (!(ms > sinceMs) || (m.labelIds ?? []).some((l) => l === "SPAM" || l === "TRASH" || l === "DRAFT")) continue;
    const h = (n: string) => m.payload!.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
    const from = parseFrom(h("from"));
    if (from.email === own.toLowerCase()) continue;
    const parts = walk(m.payload);
    const text = parts.find((p) => p.mimeType === "text/plain" && !p.filename && p.body?.data);
    const attachments: InboundAttachment[] = [];
    for (const p of parts) {
      if (!p.filename || !p.body?.attachmentId || !wanted(p.filename)) continue;
      if ((p.body.size ?? 0) > INBOX_LIMITS.maxAttachmentBytes || attachments.length >= INBOX_LIMITS.maxAttachments) continue;
      const a = await get<{ data?: string }>(f, `${GMAIL}/messages/${id}/attachments/${p.body.attachmentId}`, token);
      if (!a?.data) continue;
      const bytes = b64(a.data);
      attachments.push({ name: p.filename, type: p.mimeType ?? "", content: bytes.toString("base64"), size: bytes.length });
    }
    out.push({
      id: `gmail:${m.id}`, threadRef: m.threadId, fromEmail: from.email, fromName: from.name, subject: h("subject").slice(0, 300),
      body: text?.body?.data ? b64(text.body.data).toString("utf8").slice(0, INBOX_LIMITS.maxBody) : "", receivedMs: ms, attachments,
    });
  }
  return out.sort((a, b) => a.receivedMs - b.receivedMs);
}

/** Replies from the customer's own Gmail address, in the same conversation. */
export async function sendGmail(token: string, o: { from: string; to: string; subject: string; text: string; threadRef: string }, f: Fetch = fetch): Promise<boolean> {
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 300);
  const raw = [`From: ${clean(o.from)}`, `To: ${clean(o.to)}`, `Subject: ${/^re:/i.test(o.subject) ? clean(o.subject) : `Re: ${clean(o.subject)}`}`, "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"', "", o.text].join("\r\n");
  const res = await f(`${GMAIL}/messages/send`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(raw).toString("base64url"), ...(o.threadRef ? { threadId: o.threadRef } : {}) }),
  }).catch(() => null);
  return !!res?.ok;
}

/** A header value that may hold non-ASCII text: plain when it is ASCII, otherwise encoded so every mail program shows it right. */
const header = (s: string) => { const c = s.replace(/[\r\n]+/g, " ").slice(0, 300); return /^[\x20-\x7e]*$/.test(c) ? c : `=?UTF-8?B?${Buffer.from(c).toString("base64")}?=`; };

/** Sends a brand new email (not a reply) from the connected Gmail address. */
export async function sendGmailNew(token: string, o: { from: string; to: string[]; subject: string; text: string }, f: Fetch = fetch): Promise<boolean> {
  const raw = [`From: ${header(o.from)}`, `To: ${o.to.map((a) => header(a)).join(", ")}`, `Subject: ${header(o.subject)}`, "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", Buffer.from(o.text).toString("base64").replace(/(.{76})/g, "$1\r\n")].join("\r\n");
  const res = await f(`${GMAIL}/messages/send`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(raw).toString("base64url") }),
  }).catch(() => null);
  return !!res?.ok;
}

// ----------------------------------------------------------------------------------------------------------- Microsoft
interface MMessage { id: string; conversationId?: string; subject?: string; receivedDateTime: string; isDraft?: boolean; from?: { emailAddress?: { name?: string; address?: string } }; body?: { contentType?: string; content?: string }; bodyPreview?: string }
interface MAttachment { name: string; contentType?: string; size: number; contentBytes?: string; "@odata.type"?: string }

const plain = (html: string) => html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n").trim();

export async function pullGraph(token: string, sinceMs: number, own: string, f: Fetch = fetch): Promise<PulledMessage[]> {
  const since = new Date(sinceMs).toISOString();
  const q = new URLSearchParams({
    $filter: `hasAttachments eq true and receivedDateTime gt ${since}`, $orderby: "receivedDateTime asc", $top: String(MAX_PER_RUN),
    $select: "id,conversationId,subject,receivedDateTime,isDraft,from,body,bodyPreview",
  });
  const list = await get<{ value?: MMessage[] }>(f, `${GRAPH}/mailFolders/inbox/messages?${q}`, token);
  const out: PulledMessage[] = [];
  for (const m of list?.value ?? []) {
    const email = (m.from?.emailAddress?.address ?? "").toLowerCase();
    if (m.isDraft || email === own.toLowerCase()) continue;
    const atts = await get<{ value?: MAttachment[] }>(f, `${GRAPH}/messages/${m.id}/attachments?$select=name,contentType,size,contentBytes`, token);
    const attachments: InboundAttachment[] = [];
    for (const a of atts?.value ?? []) {
      if (a["@odata.type"] !== "#microsoft.graph.fileAttachment" || !a.contentBytes || !wanted(a.name)) continue;
      if (a.size > INBOX_LIMITS.maxAttachmentBytes || attachments.length >= INBOX_LIMITS.maxAttachments) continue;
      attachments.push({ name: a.name, type: a.contentType ?? "", content: a.contentBytes, size: a.size });
    }
    const body = m.body?.contentType === "html" ? plain(m.body.content ?? "") : (m.body?.content ?? m.bodyPreview ?? "");
    out.push({
      id: `outlook:${m.id}`, threadRef: m.id, fromEmail: email, fromName: (m.from?.emailAddress?.name ?? "").slice(0, 200),
      subject: (m.subject ?? "").slice(0, 300), body: body.slice(0, INBOX_LIMITS.maxBody), receivedMs: Date.parse(m.receivedDateTime), attachments,
    });
  }
  return out;
}

/** Replies from the customer's own Outlook address, to the message that was filed in the Inbox. */
export async function sendGraph(token: string, o: { text: string; threadRef: string }, f: Fetch = fetch): Promise<boolean> {
  const res = await f(`${GRAPH}/messages/${encodeURIComponent(o.threadRef)}/reply`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ comment: o.text }),
  }).catch(() => null);
  return !!res?.ok;
}

/** Sends a brand new email (not a reply) from the connected Microsoft address. */
export async function sendGraphNew(token: string, o: { to: string[]; subject: string; text: string }, f: Fetch = fetch): Promise<boolean> {
  const res = await f(`${GRAPH}/sendMail`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ message: { subject: o.subject, body: { contentType: "Text", content: o.text }, toRecipients: o.to.map((address) => ({ emailAddress: { address } })) }, saveToSentItems: true }),
  }).catch(() => null);
  return !!res?.ok;
}

export const pull = (p: Provider, token: string, sinceMs: number, own: string, f: Fetch = fetch) => (p === "google" ? pullGmail : pullGraph)(token, sinceMs, own, f);
