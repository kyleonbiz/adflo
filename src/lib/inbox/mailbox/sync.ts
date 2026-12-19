import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { storeInbound } from "@/lib/inbox/receive";
import { decryptSecret, mailboxKey } from "./crypto";
import { credentials, refreshAccess, type Provider } from "./oauth";
import { pull, sendGmail, sendGmailNew, sendGraph, sendGraphNew } from "./providers";

export interface MailboxRow { workspace_id: string; provider: Provider; email: string; refresh_token_enc: string; synced_until_ms: number; status: string; last_synced_at: string | null }

const COLUMNS = "workspace_id, provider, email, refresh_token_enc, synced_until_ms, status, last_synced_at";
/** Checking more often than this adds nothing: the Inbox page asks again when it is opened. */
export const SYNC_EVERY_MS = 60_000;
/** Mail that arrives a little late is still caught: each check looks back this far, and repeats are ignored. */
const LOOKBACK_MS = 10 * 60_000;

export async function loadMailbox(admin: SupabaseClient, workspaceId: string): Promise<MailboxRow | null> {
  const { data } = await admin.from("workspace_mailboxes").select(COLUMNS).eq("workspace_id", workspaceId).maybeSingle();
  return (data as MailboxRow | null) ?? null;
}

/** An access token for the saved mailbox, or null (and the mailbox is marked "needs reconnect") when the customer withdrew access. */
export async function accessFor(admin: SupabaseClient, box: MailboxRow, f: typeof fetch = fetch): Promise<string | null> {
  const key = mailboxKey(), creds = credentials(box.provider);
  if (!key || !creds) return null;
  const refresh = decryptSecret(box.refresh_token_enc, key);
  const tokens = refresh ? await refreshAccess(box.provider, creds, refresh, f) : null;
  if (!tokens) {
    await admin.from("workspace_mailboxes").update({ status: "needs_reconnect", last_error: "Access was withdrawn or expired. Connect the mailbox again." }).eq("workspace_id", box.workspace_id);
    return null;
  }
  return tokens.accessToken;
}

export type SyncResult = { ok: true; added: number; skipped?: "recent" } | { ok: false; reason: "not_connected" | "needs_reconnect" | "not_configured" | "failed" };

/**
 * Pulls the new documents from a workspace's connected mailbox into its Inbox. Read-only on the mailbox: nothing there is
 * changed, moved or deleted. Only mail received after the mailbox was connected, with a kept kind of file attached, is stored.
 */
export async function syncMailbox(admin: SupabaseClient, workspaceId: string, o: { force?: boolean; fetch?: typeof fetch; now?: number } = {}): Promise<SyncResult> {
  const f = o.fetch ?? fetch, now = o.now ?? Date.now();
  const box = await loadMailbox(admin, workspaceId);
  if (!box) return { ok: false, reason: "not_connected" };
  if (box.status !== "connected") return { ok: false, reason: "needs_reconnect" };
  if (!mailboxKey() || !credentials(box.provider)) return { ok: false, reason: "not_configured" };
  if (!o.force && box.last_synced_at && now - Date.parse(box.last_synced_at) < SYNC_EVERY_MS) return { ok: true, added: 0, skipped: "recent" };

  const token = await accessFor(admin, box, f);
  if (!token) return { ok: false, reason: "needs_reconnect" };
  try {
    const messages = await pull(box.provider, token, Number(box.synced_until_ms), box.email, f);
    let added = 0, cursor = Math.max(Number(box.synced_until_ms), now - LOOKBACK_MS);
    for (const m of messages) {
      const r = await storeInbound(admin, workspaceId, {
        messageId: m.id, fromEmail: m.fromEmail, fromName: m.fromName, subject: m.subject, body: m.body, recipients: [box.email], attachments: m.attachments,
      }, { source: box.provider, threadRef: m.threadRef, receivedAt: new Date(m.receivedMs).toISOString() });
      if (r === "limited") { cursor = Math.min(cursor, m.receivedMs - 1); break; } // try again once there is room
      if (r === "stored") added++;
    }
    await admin.from("workspace_mailboxes").update({ synced_until_ms: cursor, last_synced_at: new Date(now).toISOString(), last_error: "" }).eq("workspace_id", workspaceId);
    return { ok: true, added };
  } catch {
    await admin.from("workspace_mailboxes").update({ last_synced_at: new Date(now).toISOString(), last_error: "The last check did not finish. It will try again." }).eq("workspace_id", workspaceId);
    return { ok: false, reason: "failed" };
  }
}

/** Sends a reply from the connected mailbox, in the same conversation as the received message. */
export async function sendReply(admin: SupabaseClient, box: MailboxRow, o: { to: string; subject: string; text: string; threadRef: string }, f: typeof fetch = fetch): Promise<boolean> {
  const token = await accessFor(admin, box, f);
  if (!token) return false;
  return box.provider === "google" ? sendGmail(token, { from: box.email, ...o }, f) : sendGraph(token, { text: o.text, threadRef: o.threadRef }, f);
}

/** Sends a new email from the connected mailbox. */
export async function sendNew(admin: SupabaseClient, box: MailboxRow, o: { to: string[]; subject: string; text: string }, f: typeof fetch = fetch): Promise<boolean> {
  const token = await accessFor(admin, box, f);
  if (!token) return false;
  return box.provider === "google" ? sendGmailNew(token, { from: box.email, ...o }, f) : sendGraphNew(token, o, f);
}
