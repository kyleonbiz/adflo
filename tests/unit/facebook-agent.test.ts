import { afterEach, describe, expect, it, vi } from "vitest";
import { canReview, MAX_HOOK_LENGTH, MAX_POST_LENGTH, nextTopic, postProblems, TOPICS } from "@/lib/facebook/posts";

const GOOD = "The inspector asked for the paper. Where is it?\n\nKeep every license expiry date in one list and start renewals 60 days out.\n\nWhat is the one date you always have to remember?\n\nSee how AdFlo works: https://www.adflo.pro";
const PNG = new Uint8Array([137, 80, 78, 71]);

vi.mock("server-only", () => ({}));

describe("facebook post rules", () => {
  it("accepts a plain practical post", () => {
    expect(postProblems(GOOD)).toEqual([]);
  });

  it("refuses retired names, replacement claims, guarantees, placeholders and over-long text", () => {
    expect(postProblems(`${GOOD}\nAdFlo is an administrative management platform.`)).toHaveLength(1);
    expect(postProblems(`${GOOD}\nAdFlo replaces QuickBooks for your office.`)).toHaveLength(1);
    expect(postProblems(`${GOOD}\nNever miss a renewal again.`)).toHaveLength(1);
    expect(postProblems(`${GOOD}\nHello [company name]`)).toHaveLength(1);
    expect(postProblems(`${GOOD}\n${"x".repeat(MAX_POST_LENGTH)}`)).toHaveLength(1);
    expect(postProblems("  ")).toEqual(["is empty"]);
  });

  it("rejects the usual machine-written tells", () => {
    for (const bad of ["Keep it simple \u2014 one list.", "It's a game-changer.", "Streamline your office.", "Let's dive in.", "It's not about paperwork, it's about peace of mind.", "Not just a list, but a system.", "Start today!"]) {
      expect(postProblems(`${GOOD}\n${bad}`).length, bad).toBeGreaterThan(0);
    }
    expect(postProblems(`${GOOD}\nCall the issuer, ask what they need, and write the date down.`)).toEqual([]);
  });

  it("needs a short hook line (it is printed on the image) and a body", () => {
    expect(postProblems(`${"x".repeat(MAX_HOOK_LENGTH + 1)}\n\nBody.\n\nQuestion?`)).toHaveLength(1);
    expect(postProblems("One line only.")).toHaveLength(1);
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

  it("posts the image with the text as its caption, token in a header and not the URL", async () => {
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const { publishToPage } = await import("@/lib/facebook/graph");
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "9", post_id: "123_456" }), { status: 200 })) as unknown as typeof fetch;
    expect(await publishToPage("Hello", PNG, f)).toEqual({ ok: true, id: "123_456" });
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v23.0/123/photos");
    expect(url).not.toContain("tok-secret");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok-secret");
    const form = init.body as FormData;
    expect(form.get("message")).toBe("Hello");
    expect(form.get("source")).toBeInstanceOf(Blob);
  });

  it("never posts without an image", async () => {
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const { publishToPage } = await import("@/lib/facebook/graph");
    const f = vi.fn() as unknown as typeof fetch;
    expect(await publishToPage("Hello", new Uint8Array(), f)).toEqual({ ok: false, error: "The post image is empty." });
    expect(f).not.toHaveBeenCalled();
  });

  it("keeps Facebook's message but never the token, and reports a missing connection", async () => {
    const { publishToPage } = await import("@/lib/facebook/graph");
    expect(await publishToPage("Hello", PNG)).toEqual({ ok: false, error: "Facebook is not connected." });
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Invalid token tok-secret" } }), { status: 400 })) as unknown as typeof fetch;
    const r = await publishToPage("Hello", PNG, f);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("tok-secret");
  });
});

describe("the post image", () => {
  it("takes the first line as the hook and shrinks long hooks", async () => {
    const { hookOf, hookFontSize } = await import("@/lib/facebook/card");
    expect(hookOf("  The hook\n\nBody")).toBe("The hook");
    expect(hookFontSize("short")).toBeGreaterThan(hookFontSize("x".repeat(70)));
  });

  it("renders a PNG", async () => {
    const { renderCard } = await import("@/lib/facebook/card");
    const png = await renderCard("The inspector asked for the paper. Where is it?");
    expect(Array.from(png.slice(0, 4))).toEqual([137, 80, 78, 71]);
    if (process.env.CARD_PREVIEW) (await import("node:fs")).writeFileSync(process.env.CARD_PREVIEW, png);
  });
});

describe("drafting", () => {
  it("retries once with the reasons, then gives up when the wording rules still fail", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const create = vi.fn()
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Never miss a deadline.\n\nBody.\n\nQuestion?" }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: GOOD }] });
    expect(await draftPost("t", { messages: { create } } as never)).toEqual({ ok: true, body: GOOD });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("guarantee");
    const bad = vi.fn().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "Never miss a deadline.\n\nBody.\n\nQuestion?" }] });
    expect((await draftPost("t", { messages: { create: bad } } as never)).ok).toBe(false);
    expect(bad).toHaveBeenCalledTimes(2);
  });
});
