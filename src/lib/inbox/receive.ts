import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INBOX_LIMITS, attachmentKey, cleanFileName, keepDecision, tokenFromRecipients, type InboundMessage } from "./logic";

export const INBOX_BUCKET = "inbox";

/** What happened to a message: stored, ignored (no such address, or a repeat) or refused (a limit was reached). Never says why to the sender. */
export type ReceiveResult = "stored" | "ignored" | "limited";

/**
 * Stores one received message for the workspace its address belongs to. The service-role client does the writing, after the
 * workspace is found by the secret token alone. Attachments go to the private bucket; a failure removes what was stored.
 */
export async function receiveInbound(admin: SupabaseClient, msg: InboundMessage, domain: string): Promise<ReceiveResult> {
  const token = tokenFromRecipients(msg.recipients, domain);
  if (!token) return "ignored";
  const { data: box } = await admin.from("workspace_inbox").select("workspace_id, enabled").eq("token", token).maybeSingle();
  const ws = (box as { workspace_id?: string; enabled?: boolean } | null);
  if (!ws?.workspace_id || ws.enabled === false) return "ignored";
  return storeInbound(admin, ws.workspace_id, msg);
}

/** Where a stored message came from, and the provider thread a reply goes into. */
export interface InboundOrigin { source: "forward" | "google" | "microsoft"; threadRef: string; receivedAt?: string }

/**
 * Stores one message for a workspace that is already known (by its secret address, or because its own mailbox was read):
 * repeats are ignored, the daily and open-message limits apply, and attachments go to the private bucket.
 */
export async function storeInbound(admin: SupabaseClient, workspaceId: string, msg: InboundMessage, origin: InboundOrigin = { source: "forward", threadRef: "" }): Promise<ReceiveResult> {
  const ws = { workspace_id: workspaceId };
  if (msg.messageId) {
    const { data: dup } = await admin.from("inbox_items").select("id").eq("workspace_id", ws.workspace_id).eq("message_id", msg.messageId).maybeSingle();
    if (dup) return "ignored";
  }
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [{ count: today }, { count: open }] = await Promise.all([
    admin.from("inbox_items").select("id", { count: "exact", head: true }).eq("workspace_id", ws.workspace_id).gte("received_at", since),
    admin.from("inbox_items").select("id", { count: "exact", head: true }).eq("workspace_id", ws.workspace_id).eq("status", "new"),
  ]);
  if ((today ?? 0) >= INBOX_LIMITS.perDay || (open ?? 0) >= INBOX_LIMITS.maxOpen) return "limited";

  const id = crypto.randomUUID();
  const kept: { name: string; size: number; type: string; key: string }[] = [];
  const skipped: string[] = [];
  const stored: string[] = [];
  const undo = async () => { if (stored.length) await admin.storage.from(INBOX_BUCKET).remove(stored).catch(() => undefined); };
  try {
    for (const a of msg.attachments) {
      const d = keepDecision(a.name, a.size, kept.length);
      if (!d.keep) { skipped.push(d.reason.slice(0, 200)); continue; }
      const key = attachmentKey(ws.workspace_id, id, kept.length, a.name);
      const up = await admin.storage.from(INBOX_BUCKET).upload(key, Buffer.from(a.content, "base64"), { contentType: d.type, upsert: false });
      if (up.error) { skipped.push(`${cleanFileName(a.name)} (could not be stored)`); continue; }
      stored.push(key);
      kept.push({ name: cleanFileName(a.name), size: a.size, type: d.type, key });
    }
    const { error } = await admin.from("inbox_items").insert({
      id, workspace_id: ws.workspace_id, message_id: msg.messageId, from_email: msg.fromEmail, from_name: msg.fromName,
      subject: msg.subject, body: msg.body, attachments: kept, skipped: skipped.slice(0, 20),
      source: origin.source, thread_ref: origin.threadRef.slice(0, 300), ...(origin.receivedAt ? { received_at: origin.receivedAt } : {}),
    });
    if (error) {
      if (error.code === "23505") { await undo(); return "ignored"; } // the same message arrived twice at once
      throw new Error("inbox_insert_failed"); // the catch below removes what was stored
    }
    return "stored";
  } catch (e) {
    await undo();
    throw e;
  }
}
