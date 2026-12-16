import { describe, expect, it } from "vitest";
import { INBOX_LIMITS, type InboundMessage } from "@/lib/inbox/logic";
import { receiveInbound } from "@/lib/inbox/receive";
import type { SupabaseClient } from "@supabase/supabase-js";

const TOKEN = "abcdefghjk23456789xy";
const DOMAIN = "inbox.adflo.pro";

/** A small stand-in for the database and storage: just the calls the receiver makes. */
function fake(o: { box?: { workspace_id: string; enabled?: boolean } | null; dup?: boolean; today?: number; open?: number; insertError?: { code: string }; uploadFails?: boolean } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const uploaded: string[] = [];
  const removed: string[] = [];
  const from = (table: string) => {
    const f: Record<string, unknown> = {}; let head = false;
    const b: Record<string, unknown> = {
      select: (_c: string, opts?: { head?: boolean }) => { head = !!opts?.head; return b; },
      eq: (k: string, v: unknown) => { f[k] = v; return b; },
      gte: () => b,
      maybeSingle: async () => ({ data: table === "workspace_inbox" ? (o.box === undefined ? { workspace_id: "w1", enabled: true } : o.box) : o.dup ? { id: "x" } : null }),
      insert: async (row: Record<string, unknown>) => { if (o.insertError) return { error: o.insertError }; inserted.push(row); return { error: null }; },
      then: (res: (v: unknown) => unknown) => res({ count: f.status === "new" ? (o.open ?? 0) : (o.today ?? 0), error: null }),
    };
    void head;
    return b;
  };
  const storage = { from: () => ({
    upload: async (key: string) => (o.uploadFails ? { error: { message: "x" } } : (uploaded.push(key), { error: null })),
    remove: async (keys: string[]) => { removed.push(...keys); return { error: null }; },
  }) };
  return { admin: { from, storage } as unknown as SupabaseClient, inserted, uploaded, removed };
}

const msg = (over: Partial<InboundMessage> = {}): InboundMessage => ({
  messageId: "m1", fromEmail: "a@x.com", fromName: "Ann", subject: "Insurance", body: "attached", recipients: [`${TOKEN}@${DOMAIN}`],
  attachments: [{ name: "coi.pdf", type: "application/pdf", content: Buffer.from("hello").toString("base64"), size: 5 }], ...over,
});

describe("receiveInbound", () => {
  it("stores the message and keeps a PDF under the workspace's folder", async () => {
    const d = fake();
    expect(await receiveInbound(d.admin, msg(), DOMAIN)).toBe("stored");
    expect(d.uploaded).toHaveLength(1);
    expect(d.uploaded[0]).toMatch(/^w1\/[0-9a-f-]{36}\/0-coi\.pdf$/);
    expect(d.inserted[0]).toMatchObject({ workspace_id: "w1", subject: "Insurance", from_email: "a@x.com", message_id: "m1" });
    expect((d.inserted[0].attachments as { name: string }[])[0].name).toBe("coi.pdf");
  });
  it("lists files it does not keep instead of storing them", async () => {
    const d = fake();
    const m = msg({ attachments: [{ name: "virus.exe", type: "x", content: "AAAA", size: 3 }] });
    await receiveInbound(d.admin, m, DOMAIN);
    expect(d.uploaded).toHaveLength(0);
    expect(d.inserted[0].skipped).toEqual([expect.stringContaining("virus.exe")]);
  });
  it("ignores unknown addresses, switched-off inboxes and repeats", async () => {
    expect(await receiveInbound(fake().admin, msg({ recipients: ["nobody@gmail.com"] }), DOMAIN)).toBe("ignored");
    expect(await receiveInbound(fake({ box: null }).admin, msg(), DOMAIN)).toBe("ignored");
    expect(await receiveInbound(fake({ box: { workspace_id: "w1", enabled: false } }).admin, msg(), DOMAIN)).toBe("ignored");
    expect(await receiveInbound(fake({ dup: true }).admin, msg(), DOMAIN)).toBe("ignored");
  });
  it("refuses once a daily or open limit is reached", async () => {
    expect(await receiveInbound(fake({ today: INBOX_LIMITS.perDay }).admin, msg(), DOMAIN)).toBe("limited");
    expect(await receiveInbound(fake({ open: INBOX_LIMITS.maxOpen }).admin, msg(), DOMAIN)).toBe("limited");
  });
  it("removes what it stored when the row cannot be saved, and treats a simultaneous repeat as ignored", async () => {
    const dup = fake({ insertError: { code: "23505" } });
    expect(await receiveInbound(dup.admin, msg(), DOMAIN)).toBe("ignored");
    expect(dup.removed).toEqual(dup.uploaded);
    const bad = fake({ insertError: { code: "XX000" } });
    await expect(receiveInbound(bad.admin, msg(), DOMAIN)).rejects.toThrow();
    expect(bad.removed).toEqual(bad.uploaded);
  });
  it("notes a file it could not store and still keeps the message", async () => {
    const d = fake({ uploadFails: true });
    expect(await receiveInbound(d.admin, msg(), DOMAIN)).toBe("stored");
    expect(d.inserted[0].skipped).toEqual([expect.stringContaining("could not be stored")]);
  });
});
