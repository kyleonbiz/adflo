import { z } from "zod";
import { MAX_RECIPIENTS, parseRecipients } from "@/lib/inbox/logic";
import { loadMailbox, sendNew } from "@/lib/inbox/mailbox/sync";
import { inboxCaller, json } from "@/lib/inbox/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const body = z.object({ to: z.string().trim().min(1).max(2000), subject: z.string().trim().max(200), text: z.string().trim().min(1).max(10_000) });

/** Sends a new email from the customer's own connected address. Plain text only, no attachments, up to 10 recipients. */
export async function POST(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "Add who it is for and a message (up to 10,000 characters)." }, 400);
  const { ok: to, bad } = parseRecipients(parsed.data.to);
  if (bad.length > 0) return json({ ok: false, error: `Check the address${bad.length === 1 ? "" : "es"}: ${bad.slice(0, 3).join(", ")}` }, 400);
  if (to.length === 0) return json({ ok: false, error: "Add who it is for." }, 400);
  if (to.length > MAX_RECIPIENTS) return json({ ok: false, error: `Send to ${MAX_RECIPIENTS} people or fewer at a time.` }, 400);
  const { admin, workspaceId } = who;
  const box = await loadMailbox(admin, workspaceId);
  if (!box || box.status !== "connected") return json({ ok: false, error: "Connect your email to send from it." }, 409);
  const sent = await sendNew(admin, box, { to, subject: parsed.data.subject || "(no subject)", text: parsed.data.text });
  if (!sent) return json({ ok: false, error: "The email was not sent. Try again, or reconnect your email." }, 502);
  return json({ ok: true, to }, 200);
}
