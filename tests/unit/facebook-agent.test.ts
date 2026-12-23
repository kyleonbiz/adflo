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
    expect(await draftPost("t", {}, { messages: { create } } as never)).toEqual({ ok: true, body: GOOD });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("guarantee");
    const bad = vi.fn().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "Never miss a deadline.\n\nBody.\n\nQuestion?" }] });
    expect((await draftPost("t", {}, { messages: { create: bad } } as never)).ok).toBe(false);
    expect(bad).toHaveBeenCalledTimes(2);
  });
});

describe("never repeating itself", () => {
  const OLD = "The inspector asked for the paper. Where is it?\n\nKeep every license expiry date in one list and start renewals 60 days out.\n\nWhat is the one date you always have to remember?";

  it("spots reused wording and near-identical openings, and lets a different post through", async () => {
    const { duplicateOf } = await import("@/lib/facebook/similarity");
    expect(duplicateOf(OLD, [OLD])).toMatch(/repeats wording/);
    expect(duplicateOf("The inspector asked for the paper, where is it?\n\nSomething else entirely about trucks and keys.\n\nAnyone?", [OLD])).toMatch(/opening line/);
    expect(duplicateOf("Who has the van key today?\n\nWrite the name next to the key on a sheet by the door. Check the sheet when the van comes back.\n\nHow do you track keys?", [OLD])).toBeNull();
  });

  it("makes the drafter retry when the draft repeats an earlier post", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const fresh = "Who has the van key today?\n\nWrite the name next to the key on a sheet by the door.\n\nHow do you track keys?";
    const create = vi.fn().mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: OLD }] }).mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: fresh }] });
    const { duplicateOf } = await import("@/lib/facebook/similarity");
    expect(await draftPost("t", { duplicate: (b) => duplicateOf(b, [OLD]) }, { messages: { create } } as never)).toEqual({ ok: true, body: fresh });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("repeats wording");
  });

  it("gives consecutive posts different looks, and reuses none within the window", async () => {
    const { assignVariants, VARIANT_WINDOW } = await import("@/lib/facebook/variety");
    const hooks = Array.from({ length: 60 }, (_, i) => `Hook number ${i} about paperwork`);
    const v = assignVariants(hooks);
    for (let i = 0; i < v.length; i++) for (let j = Math.max(0, i - VARIANT_WINDOW); j < i; j++) expect(v[i], `${j} vs ${i}`).not.toBe(v[j]);
    expect(assignVariants(hooks)).toEqual(v);
  });

  it("rotates the shape and ending of posts", async () => {
    const { shapeFor, FORMATS } = await import("@/lib/facebook/variety");
    const shapes = Array.from({ length: FORMATS.length * 2 }, (_, n) => shapeFor(n));
    for (let n = 1; n < shapes.length; n++) expect(shapes[n].format).not.toBe(shapes[n - 1].format);
    expect(new Set(shapes.map((s) => s.ending)).size).toBeGreaterThan(2);
    expect(new Set(shapes.map((s) => `${s.format}|${s.ending}`)).size).toBe(shapes.length);
  });

  it("posts on an uneven rhythm: no Sundays, no doubling up, some days skipped", async () => {
    const { shouldPostToday, postDelayMinutes } = await import("@/lib/facebook/variety");
    const sunday = new Date("2026-12-27T14:41:00Z"), monday = new Date("2026-12-28T14:41:00Z");
    expect(shouldPostToday(sunday, null, 0.9)).toBe(false);
    expect(shouldPostToday(monday, null, 0.1)).toBe(true);
    expect(shouldPostToday(monday, new Date("2026-12-28T05:00:00Z"), 0.9)).toBe(false);
    expect(shouldPostToday(monday, new Date("2026-12-27T01:00:00Z"), 0.1)).toBe(false);
    expect(shouldPostToday(monday, new Date("2026-12-27T01:00:00Z"), 0.9)).toBe(true);
    expect(shouldPostToday(monday, new Date("2026-12-25T01:00:00Z"), 0.1)).toBe(true);
    expect(postDelayMinutes(0)).toBe(20);
    expect(postDelayMinutes(0.999)).toBeLessThanOrEqual(360);
  });

  it("schedules the post on Facebook when given a time", async () => {
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok");
    const { publishToPage } = await import("@/lib/facebook/graph");
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "9" }), { status: 200 })) as unknown as typeof fetch;
    await publishToPage("Hi", PNG, f, new Date("2026-12-28T18:00:00Z"));
    const form = ((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit])[1].body as FormData;
    expect(form.get("published")).toBe("false");
    expect(form.get("scheduled_publish_time")).toBe(String(Date.parse("2026-12-28T18:00:00Z") / 1000));
    vi.unstubAllEnvs();
  });

  it("renders every look", async () => {
    const { renderCard } = await import("@/lib/facebook/card");
    for (const v of [0, 5, 6, 11, 12, 17, 18, 23]) expect((await renderCard("Who has the van key today?", v)).length, `variant ${v}`).toBeGreaterThan(2000);
  });
});
