import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { encryptSecret } from "@/lib/inbox/mailbox/crypto";

const stored: { id: string; ws: string; origin: unknown }[] = [];
let result: "stored" | "ignored" | "limited" = "stored";
vi.mock("@/lib/inbox/receive", () => ({
  storeInbound: async (_a: unknown, ws: string, msg: { messageId: string }, origin: unknown) => { stored.push({ id: msg.messageId, ws, origin }); return result; },
}));
const { syncMailbox, sendReply } = await import("@/lib/inbox/mailbox/sync");

const key = randomBytes(32);
const NOW = Date.parse("2026-12-17T12:00:00Z");
let row: Record<string, unknown> | null;
const updates: Record<string, unknown>[] = [];
const admin = {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }),
    update: (v: Record<string, unknown>) => ({ eq: async () => { updates.push(v); return { error: null }; } }),
  }),
} as unknown as SupabaseClient;

const mailFetch = (pulled: unknown[]) => (async (url: string) => {
  if (String(url).includes("oauth2.googleapis.com/token")) return { ok: true, json: async () => ({ access_token: "at" }) } as Response;
  if (String(url).includes("/messages?")) return { ok: true, json: async () => ({ messages: pulled.map((_, i) => ({ id: `m${i}` })) }) } as Response;
  const m = String(url).match(/messages\/m(\d)\?format=full/);
  if (m) return { ok: true, json: async () => pulled[Number(m[1])] } as Response;
  return { ok: false, json: async () => ({}) } as Response;
}) as unknown as typeof fetch;

const gmailMsg = (id: string, ms: number) => ({ id, threadId: `t${id}`, internalDate: String(ms), payload: { headers: [{ name: "From", value: "pat@vendor.com" }, { name: "Subject", value: "Doc" }], parts: [] } });

beforeEach(() => {
  stored.length = 0; updates.length = 0; result = "stored";
  vi.stubEnv("MAILBOX_TOKEN_KEY", key.toString("base64"));
  vi.stubEnv("GOOGLE_MAIL_CLIENT_ID", "cid"); vi.stubEnv("GOOGLE_MAIL_CLIENT_SECRET", "cs");
  row = { workspace_id: "w1", provider: "google", email: "boss@co.com", refresh_token_enc: encryptSecret("rt", key), synced_until_ms: NOW - 3600_000, status: "connected", last_synced_at: null };
});
afterEach(() => vi.unstubAllEnvs());

describe("syncMailbox", () => {
  it("does nothing without a connected mailbox, or when it needs reconnecting", async () => {
    row = null;
    expect(await syncMailbox(admin, "w1", { now: NOW })).toEqual({ ok: false, reason: "not_connected" });
    row = { workspace_id: "w1", provider: "google", email: "a@b.c", refresh_token_enc: "x", synced_until_ms: 0, status: "needs_reconnect", last_synced_at: null };
    expect(await syncMailbox(admin, "w1", { now: NOW })).toEqual({ ok: false, reason: "needs_reconnect" });
  });
  it("is not configured without the app credentials", async () => {
    vi.stubEnv("GOOGLE_MAIL_CLIENT_SECRET", "");
    expect(await syncMailbox(admin, "w1", { now: NOW })).toEqual({ ok: false, reason: "not_configured" });
  });
  it("skips a mailbox checked less than a minute ago, unless forced", async () => {
    row!.last_synced_at = new Date(NOW - 20_000).toISOString();
    expect(await syncMailbox(admin, "w1", { now: NOW })).toEqual({ ok: true, added: 0, skipped: "recent" });
    expect(stored).toHaveLength(0);
  });
  it("stores each new message for its own workspace and moves the cursor forward", async () => {
    const f = mailFetch([gmailMsg("a", NOW - 1000), gmailMsg("b", NOW - 500)]);
    const r = await syncMailbox(admin, "w1", { now: NOW, fetch: f });
    expect(r).toEqual({ ok: true, added: 2 });
    expect(stored.map((s) => [s.id, s.ws])).toEqual([["gmail:a", "w1"], ["gmail:b", "w1"]]);
    expect(stored[0].origin).toMatchObject({ source: "google", threadRef: "ta" });
    expect(updates.at(-1)).toMatchObject({ last_error: "" });
    expect(Number(updates.at(-1)!.synced_until_ms)).toBeGreaterThan(NOW - 3600_000);
  });
  it("stops and keeps the cursor before a message that hit a limit, so it is tried again", async () => {
    result = "limited";
    const f = mailFetch([gmailMsg("a", NOW - 2000)]);
    const r = await syncMailbox(admin, "w1", { now: NOW, fetch: f });
    expect(r).toEqual({ ok: true, added: 0 });
    expect(Number(updates.at(-1)!.synced_until_ms)).toBeLessThan(NOW - 2000);
  });
  it("marks the mailbox as needing a reconnect when access was withdrawn", async () => {
    const f = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    expect(await syncMailbox(admin, "w1", { now: NOW, fetch: f })).toEqual({ ok: false, reason: "needs_reconnect" });
    expect(updates.at(-1)).toMatchObject({ status: "needs_reconnect" });
  });
});

describe("sendReply", () => {
  it("is refused when access has been withdrawn", async () => {
    const f = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    const box = { workspace_id: "w1", provider: "google" as const, email: "boss@co.com", refresh_token_enc: encryptSecret("rt", key), synced_until_ms: 0, status: "connected", last_synced_at: null };
    expect(await sendReply(admin, box, { to: "a@b.c", subject: "x", text: "y", threadRef: "t" }, f)).toBe(false);
  });
});
