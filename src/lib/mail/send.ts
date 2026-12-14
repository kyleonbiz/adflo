import "server-only";
import { sendMail, type MailAttachment } from "./onboarding";

/** The address renewal and deadline reminders come from. Override with REMINDERS_FROM. */
export const REMINDERS_FROM_DEFAULT = "AdFlo <reminders@adflo.pro>";

/** The bare address mail goes out from, without its display name. */
export const reminderAddress = () => {
  const from = process.env.REMINDERS_FROM || REMINDERS_FROM_DEFAULT;
  return /<([^<>]+)>/.exec(from)?.[1] ?? from;
};

/** True when the server can send reminder email: a Resend key (preferred) or the SMTP mailbox. */
export const reminderMailReady = () => !!process.env.RESEND_API_KEY || !!(process.env.SMTP_USER && process.env.SMTP_PASSWORD);

/**
 * Sends one reminder email. With RESEND_API_KEY set it goes through Resend (a real sending service, for deliverability);
 * otherwise through the SMTP mailbox like the other emails. Throws if it cannot send, so the caller can count the failure.
 */
export async function sendReminderEmail(m: { to: string | string[]; subject: string; text: string; html?: string; /** Files to attach. */ attachments?: MailAttachment[]; /** Sender (and, unless `replyTo` is given, reply-to) when not the reminders address (for example support replies). */ from?: string; /** Where replies go, when not the sender: for email sent on a business's behalf, the business. */ replyTo?: string }): Promise<void> {
  const { from: custom, replyTo, attachments, ...mail } = m;
  const from = custom || process.env.REMINDERS_FROM || REMINDERS_FROM_DEFAULT;
  const key = process.env.RESEND_API_KEY;
  if (!key) return sendMail({ from, replyTo: replyTo ?? from, ...mail, ...(attachments?.length ? { attachments } : {}) });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, reply_to: replyTo ?? from, to: Array.isArray(mail.to) ? mail.to : [mail.to], subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}), ...(attachments?.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`resend_${res.status}`);
}
