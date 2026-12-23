import { afterEach, describe, expect, it, vi } from "vitest";
import { canReview, MAX_POST_LENGTH, nextTopic, postProblems, TOPICS } from "@/lib/facebook/posts";

vi.mock("server-only", () => ({}));

describe("facebook post rules", () => {
  it("accepts a plain practical post", () => {
    expect(postProblems("Keep every license expiry date in one list and start renewals 60 days out. AdFlo keeps the paperwork in one place.")).toEqual([]);
  });

  it("refuses retired names, replacement claims, guarantees, placeholders and over-long text", () => {
    expect(postProblems("AdFlo is an administrative management platform.")).toHaveLength(1);
    expect(postProblems("AdFlo replaces QuickBooks for your office.")).toHaveLength(1);
    expect(postProblems("Never miss a renewal again.")).toHaveLength(1);
    expect(postProblems("Hello [company name]")).toHaveLength(1);
    expect(postProblems("x".repeat(MAX_POST_LENGTH + 1))).toHaveLength(1);
    expect(postProblems("  ")).toEqual(["is empty"]);
  });

  it("rotates topics, picking the one used longest ago", () => {
    expect(nextTopic([])).toBe(TOPICS[0]);
    expect(nextTopic([TOPICS[0]])).toBe(TOPICS[1]);
    expect(nextTopic([...TOPICS].reverse())).toBe(TOPICS[TOPICS.length - 1]);
  });

  it("lets a person approve or reject drafts and retry failures, but never publish or touch published posts", () => {
    expect(canReview("draft", "approved")).toBe(true);
    expect(canReview("failed", "approved")).toBe(true);
    expect(canReview("draft", "published")).toBe(false);
    expect(canReview("approved", "published")).toBe(false);
    expect(canReview("published", "rejected")).toBe(false);
    expect(canReview("rejected", "approved")).toBe(false);
  });
});

describe("publishing to the Page", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("posts with the token in a header, not the URL", async () => {
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const { publishToPage } = await import("@/lib/facebook/graph");
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "123_456" }), { status: 200 })) as unknown as typeof fetch;
    expect(await publishToPage("Hello", f)).toEqual({ ok: true, id: "123_456" });
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v23.0/123/feed");
    expect(url).not.toContain("tok-secret");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok-secret");
  });

  it("keeps Facebook's message but never the token, and reports a missing connection", async () => {
    const { publishToPage } = await import("@/lib/facebook/graph");
    expect(await publishToPage("Hello")).toEqual({ ok: false, error: "Facebook is not connected." });
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Invalid token tok-secret" } }), { status: 400 })) as unknown as typeof fetch;
    const r = await publishToPage("Hello", f);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("tok-secret");
  });
});

describe("drafting", () => {
  it("retries once with the reasons, then gives up when the wording rules still fail", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const create = vi.fn()
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Never miss a deadline." }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Start renewals 60 days out." }] });
    expect(await draftPost("t", { messages: { create } } as never)).toEqual({ ok: true, body: "Start renewals 60 days out." });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("guarantee");
    const bad = vi.fn().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "Never miss a deadline." }] });
    expect((await draftPost("t", { messages: { create: bad } } as never)).ok).toBe(false);
    expect(bad).toHaveBeenCalledTimes(2);
  });
});
