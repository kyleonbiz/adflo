import { brandedEmail } from "./layout";
import { safeSenderName } from "./share-email";

/** The most a person can attach to one email. Mail systems refuse more than about 25 MB, so this stays well under. */
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
export const MAX_RECIPIENTS = 5;
/** What AdFlo makes: PDFs, spreadsheets (CSV), calendar files and plain text. Nothing a person uploads is sent from here. */
export const ATTACHMENT_TYPES: Record<string, string> = { pdf: "application/pdf", csv: "text/csv", ics: "text/calendar", txt: "text/plain" };

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;
const oneLine = (v: string) => v.replace(/[\r\n\u0000-\u001f]+/g, " ").replace(/\s{2,}/g, " ").trim();

/** The addresses in what a person typed (separated by commas, semicolons, spaces or lines), without repeats; `bad` lists what was not an address. */
export function parseRecipients(input: string): { ok: string[]; bad: string[] } {
  const parts = input.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
  const ok: string[] = [], bad: string[] = [];
  for (const p of parts) {
    if (!EMAIL.test(p)) { bad.push(p); continue; }
    if (!ok.some((o) => o.toLowerCase() === p.toLowerCase())) ok.push(p);
  }
  return { ok, bad };
}

/** A safe attachment name: no folders, no odd characters, and an extension AdFlo makes. Null when the type is not one of those. */
export function attachmentName(name: string): { name: string; contentType: string } | null {
  const base = oneLine(name).split(/[\\/]/).pop()!.replace(/[^\w .()-]+/g, "").trim().slice(0, 120);
  const ext = base.includes(".") ? base.split(".").pop()!.toLowerCase() : "";
  const contentType = ATTACHMENT_TYPES[ext];
  return contentType && base.length > ext.length + 1 ? { name: base, contentType } : null;
}

/** The first problem with a send, in plain words, or "" when it can go. */
export function sendProblem(i: { to: string; fileName: string; size: number }): string {
  const { ok, bad } = parseRecipients(i.to);
  if (bad.length) return `"${bad[0]}" is not an email address.`;
  if (ok.length === 0) return "Enter the email address to send it to.";
  if (ok.length > MAX_RECIPIENTS) return `Send to ${MAX_RECIPIENTS} people or fewer at a time.`;
  if (!attachmentName(i.fileName)) return "That kind of file cannot be sent.";
  if (i.size <= 0) return "There is nothing to send.";
  if (i.size > MAX_ATTACHMENT_BYTES) return "That file is too large to email. Download it and send it yourself.";
  return "";
}

/** The email that carries a file. The person's own words stay as written, but cannot add headers: names are flattened to one line and the note is plain text. */
export function documentEmail(d: { senderName: string; business: string; title: string; fileName: string; note?: string }): { subject: string; text: string; html: string } {
  const sender = safeSenderName(d.senderName) || "Someone";
  const business = safeSenderName(d.business);
  const title = oneLine(d.title).slice(0, 120) || "A document";
  const note = (d.note ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 1000);
  const from = business && business !== sender ? `${sender} at ${business}` : sender;
  return {
    subject: `${title} from ${business || sender}`,
    text: [`${from} sent you "${title}".`, ...(note ? ["", note] : []), "", `It is attached as ${d.fileName}.`, "", "Reply to this email to answer them directly.", "", "Sent with AdFlo."].join("\n"),
    html: brandedEmail({
      preheader: `${from} sent you ${title}.`,
      headline: title,
      intro: [`${from} sent you a file.`, ...(note ? [note] : [])],
      panel: [["File", d.fileName], ["From", from]],
      fine: ["The file is attached to this email. Reply to this email to answer them directly."],
    }),
  };
}
