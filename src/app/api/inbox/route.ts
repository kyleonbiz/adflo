import { z } from "zod";
import { DEFAULT_INBOX_DOMAIN, inboxAddress, newToken } from "@/lib/inbox/logic";
import { INBOX_BUCKET } from "@/lib/inbox/receive";
import { inboxCaller, json } from "@/lib/inbox/server";
import { mailboxKey } from "@/lib/inbox/mailbox/crypto";
import { PROVIDERS, availableProviders } from "@/lib/inbox/mailbox/oauth";
import { loadMailbox, syncMailbox } from "@/lib/inbox/mailbox/sync";

export const dynamic = "force-dynamic";

interface Row { id: string; received_at: string; from_email: string; from_name: string; subject: string; body: string; attachments: { name: string; size: number; type: string; key?: string }[]; skipped: string[]; status: string; source: string; replied_at: string | null }

/** The workspace's inbox: its address (made on first use) and its latest messages. Attachment keys never leave the server. */
export async function GET(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const { admin, workspaceId, role } = who;
  let { data: box, error } = await admin.from("workspace_inbox").select("token").eq("workspace_id", workspaceId).maybeSingle();
  if (error) return json({ ok: true, ready: false }, 200); // the migration has not been applied yet
  if (!box) {
    const made = await admin.from("workspace_inbox").insert({ workspace_id: workspaceId, token: newToken() });
    if (made.error && made.error.code !== "23505") return json({ ok: false, error: "Could not make the inbox address." }, 500);
    ({ data: box, error } = await admin.from("workspace_inbox").select("token").eq("workspace_id", workspaceId).maybeSingle());
    if (error || !box) return json({ ok: false, error: "Could not load the inbox." }, 500);
  }
  // A connected mailbox is checked whenever the Inbox is opened (at most once a minute), so new documents are here when the person is.
  if (mailboxKey()) await syncMailbox(admin, workspaceId).catch(() => undefined);
  const mailbox = await loadMailbox(admin, workspaceId).catch(() => null);
  const keyReady = !!mailboxKey();
  const avail = availableProviders();
  const { data: rows, error: listError } = await admin.from("inbox_items").select("id, received_at, from_email, from_name, subject, body, attachments, skipped, status, source, replied_at")
    .eq("workspace_id", workspaceId).order("received_at", { ascending: false }).limit(100);
  if (listError) return json({ ok: false, error: "Could not load the inbox." }, 500);
  const domain = process.env.INBOUND_MAIL_DOMAIN || DEFAULT_INBOX_DOMAIN;
  return json({
    ok: true, ready: true, address: inboxAddress((box as { token: string }).token, domain), canReplace: role === "owner" || role === "admin",
    mailbox: mailbox ? { provider: mailbox.provider, label: PROVIDERS[mailbox.provider].label, email: mailbox.email, needsReconnect: mailbox.status !== "connected" } : null,
    connectable: keyReady ? (Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).filter((p) => avail[p]).map((p) => ({ provider: p, label: PROVIDERS[p].label })) : [],
    items: ((rows ?? []) as Row[]).map((r) => ({
      id: r.id, receivedAt: r.received_at, fromEmail: r.from_email, fromName: r.from_name, subject: r.subject, body: r.body, status: r.status,
      canReply: !!mailbox && mailbox.provider === r.source, repliedAt: r.replied_at,
      attachments: r.attachments.map((a) => ({ name: a.name, size: a.size, type: a.type, available: !!a.key })), skipped: r.skipped,
    })),
  }, 200);
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("replace") }),
  z.object({ action: z.literal("handle"), id: z.string().uuid(), status: z.enum(["filed", "dismissed"]) }),
]);

/** Replace the address (owners and admins), or mark a message filed or dismissed, which removes its stored attachments. */
export async function POST(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const { admin, workspaceId, userId, role } = who;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "That request was not understood." }, 400);
  const input = parsed.data;

  if (input.action === "replace") {
    if (role !== "owner" && role !== "admin") return json({ ok: false, error: "Only owners and admins can replace the address." }, 403);
    const { error } = await admin.from("workspace_inbox").update({ token: newToken() }).eq("workspace_id", workspaceId);
    return error ? json({ ok: false, error: "Could not replace the address." }, 500) : json({ ok: true }, 200);
  }

  const { data: item } = await admin.from("inbox_items").select("id, status, attachments").eq("id", input.id).eq("workspace_id", workspaceId).maybeSingle();
  const row = item as { id: string; status: string; attachments: { name: string; size: number; type: string; key?: string }[] } | null;
  if (!row) return json({ ok: false, error: "That message was not found." }, 404);
  if (row.status !== "new") return json({ ok: true }, 200);
  const keys = row.attachments.map((a) => a.key).filter((k): k is string => !!k && k.startsWith(`${workspaceId}/`));
  if (keys.length) {
    const removed = await admin.storage.from(INBOX_BUCKET).remove(keys);
    if (removed.error) return json({ ok: false, error: "Could not clear the stored files. Try again." }, 500);
  }
  const { error } = await admin.from("inbox_items").update({
    status: input.status, handled_at: new Date().toISOString(), handled_by: userId,
    attachments: row.attachments.map(({ name, size, type }) => ({ name, size, type })),
  }).eq("id", row.id).eq("workspace_id", workspaceId);
  return error ? json({ ok: false, error: "Could not update the message." }, 500) : json({ ok: true }, 200);
}
