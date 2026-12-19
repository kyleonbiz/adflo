/** Limits for the document inbox. */
export const INBOX_LIMITS = {
  maxAttachments: 10,
  maxAttachmentBytes: 8 * 1024 * 1024,
  maxBody: 20_000,
  perDay: 100,
  maxOpen: 200,
} as const;

/** What the inbox keeps: the types E-Files accepts. Everything else is listed as "not kept". */
export const KEPT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv", xls: "application/vnd.ms-excel", txt: "text/plain",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
};

export const DEFAULT_INBOX_DOMAIN = "inbox.adflo.pro";
const TOKEN = /^[a-z0-9]{12,32}$/;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** A new secret address token: 20 random characters (no look-alikes), from the platform's secure random source. */
export function newToken(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const inboxAddress = (token: string, domain: string = DEFAULT_INBOX_DOMAIN) => `${token}@${domain}`;

/** The workspace token in the first recipient address on our inbox domain (ignoring `+tags` and case), or null. */
export function tokenFromRecipients(recipients: string[], domain: string = DEFAULT_INBOX_DOMAIN): string | null {
  for (const r of recipients) {
    const m = /<?([^<>\s@]+)@([^<>\s@]+)>?\s*$/.exec(r.trim());
    if (!m || m[2].toLowerCase() !== domain.toLowerCase()) continue;
    const local = m[1].toLowerCase().split("+")[0];
    if (TOKEN.test(local)) return local;
  }
  return null;
}

/** A safe stored/shown file name: no folders or odd characters, at most 120 characters. */
export function cleanFileName(name: string): string {
  const base = name.replace(/[\r\n\u0000-\u001f]+/g, " ").split(/[\\/]/).pop() ?? "";
  return base.replace(/[^\w .()-]+/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 120);
}

export const fileExtension = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

/** Whether an attachment is kept, or why not. */
export function keepDecision(name: string, size: number, keptSoFar: number): { keep: true; type: string } | { keep: false; reason: string } {
  const clean = cleanFileName(name);
  const type = KEPT_TYPES[fileExtension(clean)];
  if (!clean || !type) return { keep: false, reason: `${clean || "unnamed file"} (this kind of file is not kept)` };
  if (size <= 0) return { keep: false, reason: `${clean} (empty)` };
  if (size > INBOX_LIMITS.maxAttachmentBytes) return { keep: false, reason: `${clean} (too large)` };
  if (keptSoFar >= INBOX_LIMITS.maxAttachments) return { keep: false, reason: `${clean} (too many attachments)` };
  return { keep: true, type };
}

export interface InboundAttachment { name: string; type: string; /** Base64. */ content: string; size: number }
export interface InboundMessage {
  messageId: string; fromEmail: string; fromName: string; subject: string; body: string;
  recipients: string[]; attachments: InboundAttachment[];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : "");
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** The byte length of a base64 string, without decoding it. */
export const base64Size = (b64: string) => Math.max(0, Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0));

/**
 * Reads what a mail provider posted: Postmark's inbound format, or the plain form (`from`, `to`, `subject`, `text`, `messageId`,
 * `attachments[{name, content, type}]`). Returns null when it is neither. Nothing here is trusted: every value is cut to length.
 */
export function parseInbound(payload: unknown): InboundMessage | null {
  if (!isObj(payload)) return null;
  const postmark = "FromFull" in payload || "ToFull" in payload || "TextBody" in payload || "MessageID" in payload;
  const recipients: string[] = [];
  const addAddr = (v: unknown) => {
    if (typeof v === "string") recipients.push(...v.split(",").map((x) => x.trim()).filter(Boolean));
    else if (isObj(v) && typeof (v.Email ?? v.email) === "string") recipients.push(String(v.Email ?? v.email));
  };
  let m: InboundMessage;
  if (postmark) {
    const from = isObj(payload.FromFull) ? payload.FromFull : {};
    addAddr(payload.OriginalRecipient);
    for (const k of ["ToFull", "CcFull", "BccFull"]) list(payload[k]).forEach(addAddr);
    addAddr(payload.To);
    m = {
      messageId: str(payload.MessageID, 300), fromEmail: str(from.Email ?? payload.From, 320), fromName: str(from.Name, 200),
      subject: str(payload.Subject, 300), body: str(payload.TextBody, INBOX_LIMITS.maxBody), recipients,
      attachments: list(payload.Attachments).filter(isObj).map((a) => ({ name: str(a.Name, 300), type: str(a.ContentType, 100), content: str(a.Content, 40_000_000), size: 0 })),
    };
  } else if (typeof payload.from === "string" || "to" in payload) {
    addAddr(payload.to);
    list(payload.to).forEach(addAddr);
    m = {
      messageId: str(payload.messageId, 300), fromEmail: str(payload.from, 320), fromName: str(payload.fromName, 200),
      subject: str(payload.subject, 300), body: str(payload.text, INBOX_LIMITS.maxBody), recipients,
      attachments: list(payload.attachments).filter(isObj).map((a) => ({ name: str(a.name, 300), type: str(a.type, 100), content: str(a.content, 40_000_000), size: 0 })),
    };
  } else return null;
  m.attachments = m.attachments.map((a) => ({ ...a, size: base64Size(a.content) }));
  return m.recipients.length ? m : null;
}

/** The key an attachment is stored under in the private inbox bucket. */
export const attachmentKey = (workspaceId: string, itemId: string, n: number, name: string) => `${workspaceId}/${itemId}/${n}-${cleanFileName(name)}`;

/** The most people one new email can go to. */
export const MAX_RECIPIENTS = 10;
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/** Splits what was typed in the To box (commas, semicolons or spaces) into clean addresses. `bad` holds anything that is not an address. */
export function parseRecipients(input: string): { ok: string[]; bad: string[] } {
  const parts = input.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const seen = new Set<string>(); const ok: string[] = []; const bad: string[] = [];
  for (const raw of parts) {
    const a = raw.replace(/^<|>$/g, "");
    if (!EMAIL.test(a) || a.length > 254) { bad.push(raw); continue; }
    const k = a.toLowerCase();
    if (!seen.has(k)) { seen.add(k); ok.push(a); }
  }
  return { ok, bad };
}
