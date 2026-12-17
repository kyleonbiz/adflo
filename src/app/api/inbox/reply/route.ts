import { z } from "zod";
import { loadMailbox, sendReply } from "@/lib/inbox/mailbox/sync";
import { inboxCaller, json } from "@/lib/inbox/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const body = z.object({ id: z.string().uuid(), text: z.string().trim().min(1).max(5000) });

/** Replies to a message in the Inbox from the customer's own connected email address. The sender is whoever sent the message, never a typed-in address. */
export async function POST(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "Write a reply first (up to 5,000 characters)." }, 400);
  const { admin, workspaceId } = who;
  const box = await loadMailbox(admin, workspaceId);
  if (!box || box.status !== "connected") return json({ ok: false, error: "Connect your email to reply from it." }, 409);
  const { data } = await admin.from("inbox_items").select("id, from_email, subject, thread_ref, source").eq("id", parsed.data.id).eq("workspace_id", workspaceId).maybeSingle();
  const item = data as { id: string; from_email: string; subject: string; thread_ref: string; source: string } | null;
  if (!item) return json({ ok: false, error: "That message was not found." }, 404);
  if (item.source !== box.provider || !item.thread_ref) return json({ ok: false, error: "This message did not come through your connected email, so it can be replied to only from there." }, 409);
  if (!/^[^\s@]+@[^\s@]+$/.test(item.from_email)) return json({ ok: false, error: "This message has no reply address." }, 409);
  const sent = await sendReply(admin, box, { to: item.from_email, subject: item.subject, text: parsed.data.text, threadRef: item.thread_ref });
  if (!sent) return json({ ok: false, error: "The reply was not sent. Try again, or reconnect your email." }, 502);
  await admin.from("inbox_items").update({ replied_at: new Date().toISOString() }).eq("id", item.id).eq("workspace_id", workspaceId);
  return json({ ok: true }, 200);
}
