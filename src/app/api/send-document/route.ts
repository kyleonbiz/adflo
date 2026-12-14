import { checkRate, type RateRule } from "@/lib/dms/server/rate-limit";
import { replyAddress } from "@/lib/mail/reply-to";
import { MAX_ATTACHMENT_BYTES, attachmentName, documentEmail, parseRecipients, sendProblem } from "@/lib/mail/send-document";
import { safeSenderName } from "@/lib/mail/share-email";
import { reminderAddress, reminderMailReady, sendReminderEmail } from "@/lib/mail/send";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Per signed-in person, so the feature cannot be used to spam strangers. */
const SEND_RATE: RateRule = { name: "send-document", max: 30, windowMs: 60 * 60_000 };
/** Roles that may send (Employee and up). Read-only members may look but not send. */
const SEND_ROLES = ["editor", "admin", "owner"];

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/**
 * A signed-in team member emails a file AdFlo made (a PDF, CSV or calendar file) to up to five people. It goes out in the business's
 * name from AdFlo's address, and replies go to the person who sent it. Nothing is stored. Signed-in only, and only for people who can edit.
 */
export async function POST(req: Request) {
  // Cookie-authenticated: refuse a cross-site request.
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply({ ok: false, error: "Forbidden." }, 403);
  const origin = req.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).host !== req.headers.get("host")) return reply({ ok: false, error: "Forbidden." }, 403); }
    catch { return reply({ ok: false, error: "Forbidden." }, 403); }
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_ATTACHMENT_BYTES + 64 * 1024) return reply({ ok: false, error: "That file is too large to email. Download it and send it yourself." }, 413);

  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return reply({ ok: false, error: "Sign in to send documents." }, 401);
  const admin = createServiceSupabase();
  if (!admin || !reminderMailReady()) return reply({ ok: false, error: "Email is not set up yet, so documents cannot be sent. Download it and send it yourself." }, 503);

  let form: FormData;
  try { form = await req.formData(); } catch { return reply({ ok: false, error: "Could not read that request." }, 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return reply({ ok: false, error: "There is nothing to send." }, 400);
  const to = text(form.get("to"), 500);
  const problem = sendProblem({ to, fileName: file.name, size: file.size });
  if (problem) return reply({ ok: false, error: problem }, 400);

  const { data: member } = await supabase.from("workspace_members").select("workspace_id, role, display_name").eq("user_id", auth.user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
  const m = member as { workspace_id?: string; role?: string; display_name?: string } | null;
  if (!m?.workspace_id) return reply({ ok: false, error: "You do not belong to a workspace yet." }, 403);
  if (!SEND_ROLES.includes(m.role ?? "")) return reply({ ok: false, error: "Only people who can edit can send documents." }, 403);
  if (!checkRate(auth.user.id, SEND_RATE).ok) return reply({ ok: false, error: "You have sent a lot of documents in the last hour. Try again later." }, 429);

  const { data: settingsRows } = await supabase.from("workspace_records").select("data").eq("workspace_id", m.workspace_id).eq("kind", "settings").limit(1);
  const settings = (settingsRows?.[0] as { data?: unknown } | undefined)?.data;
  const settingsObj = isObj(settings) ? settings : undefined;
  const { data: ws } = await supabase.from("workspaces").select("name").eq("id", m.workspace_id).maybeSingle();
  const business = safeSenderName((ws as { name?: string } | null)?.name ?? "");
  const senderName = safeSenderName(m.display_name || auth.user.email?.split("@")[0] || "");

  // Replies go to the person who sent it; if their account has no usable address, the business's.
  const replyTo = await replyAddress(admin, m.workspace_id, settingsObj, auth.user.email ?? undefined);
  if (!replyTo) return reply({ ok: false, error: "Add a business email in Settings first, so replies have somewhere to go." }, 400);

  const att = attachmentName(file.name)!;
  const mail = documentEmail({ senderName, business, title: text(form.get("title"), 120) || att.name, fileName: att.name, note: text(form.get("note"), 1000) });
  const recipients = parseRecipients(to).ok;
  try {
    await sendReminderEmail({
      to: recipients, subject: mail.subject, text: mail.text, html: mail.html,
      from: `${business || senderName || "AdFlo"} via AdFlo <${reminderAddress()}>`, replyTo,
      attachments: [{ filename: att.name, content: Buffer.from(await file.arrayBuffer()), contentType: att.contentType }],
    });
  } catch {
    return reply({ ok: false, error: "The email could not be sent. Download the file and send it yourself." }, 502); // never log the error text: it can hold addresses
  }
  return reply({ ok: true, sentTo: recipients.length });
}
