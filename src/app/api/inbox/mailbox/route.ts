import { z } from "zod";
import { decryptSecret, mailboxKey } from "@/lib/inbox/mailbox/crypto";
import { revokeAccess } from "@/lib/inbox/mailbox/oauth";
import { loadMailbox, syncMailbox } from "@/lib/inbox/mailbox/sync";
import { inboxCaller, json } from "@/lib/inbox/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({ action: z.enum(["disconnect", "sync"]) });

/** Check the connected mailbox now, or disconnect it (owners and admins). Disconnecting forgets the saved access; mail already in the Inbox stays. */
export async function POST(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "That request was not understood." }, 400);
  const { admin, workspaceId, role } = who;

  if (parsed.data.action === "sync") {
    const r = await syncMailbox(admin, workspaceId, { force: true });
    if (r.ok) return json({ ok: true, added: r.added }, 200);
    const msg = r.reason === "needs_reconnect" ? "Access to the mailbox ended. Connect it again." : r.reason === "not_connected" ? "No mailbox is connected." : "Could not check the mailbox. Try again in a minute.";
    return json({ ok: false, error: msg }, r.reason === "failed" ? 502 : 409);
  }

  if (role !== "owner" && role !== "admin") return json({ ok: false, error: "Only owners and admins can disconnect the mailbox." }, 403);
  const box = await loadMailbox(admin, workspaceId);
  if (!box) return json({ ok: true }, 200);
  const key = mailboxKey();
  const token = key ? decryptSecret(box.refresh_token_enc, key) : null;
  const { error } = await admin.from("workspace_mailboxes").delete().eq("workspace_id", workspaceId);
  if (error) return json({ ok: false, error: "Could not disconnect. Try again." }, 500);
  if (token) await revokeAccess(box.provider, token);
  return json({ ok: true }, 200);
}
