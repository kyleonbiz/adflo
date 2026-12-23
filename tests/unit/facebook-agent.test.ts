import { afterEach, describe, expect, it, vi } from "vitest";
import { canReview, MAX_HOOK_LENGTH, MAX_POST_LENGTH, postProblems } from "@/lib/facebook/posts";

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

  it("posts text only to the feed when the picture was removed on purpose, and still refuses an empty image file", async () => {
    vi.stubEnv("FACEBOOK_PAGE_ID", "123");
    vi.stubEnv("FACEBOOK_PAGE_TOKEN", "tok-secret");
    const { publishToPage } = await import("@/lib/facebook/graph");
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "123_9" }) });
    expect(await publishToPage("Hello", null, f as unknown as typeof fetch)).toEqual({ ok: true, id: "123_9" });
    expect(f.mock.calls[0][0]).toContain("/123/feed");
    expect((f.mock.calls[0][1].body as FormData).get("source")).toBeNull();
    expect((f.mock.calls[0][1].body as FormData).get("message")).toBe("Hello");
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
  it("knows the hand-made intro picture, but the drafter and rotation never pick it", async () => {
    const { pictureUrl, parseShot, SHOTS } = await import("@/lib/facebook/card-spec");
    expect(pictureUrl("intro")).toBe("/screenshots/social/intro.png");
    expect(pictureUrl("launch")).toBe("/screenshots/social/launch.png");
    expect(pictureUrl("licenses")).toBe(SHOTS.licenses);
    expect(pictureUrl("nope")).toBeNull();
    expect(typeof parseShot({ shot: "intro" })).toBe("string");
  });

  it("is the real screenshot file from the website, and a missing one fails the post", async () => {
    const { shotImage, hookOf } = await import("@/lib/facebook/shot");
    expect(hookOf("  The hook\n\nBody")).toBe("The hook");
    await expect(shotImage("not-a-shot")).rejects.toThrow();
    await expect(shotImage("")).rejects.toThrow();
  });
});

const reply = (post: string, card: unknown = { shot: "dashboard" }) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ post, card }) }] });

describe("drafting from the calendar", () => {
  it("retries once with the reasons, then gives up when the rules still fail", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const { slotAt } = await import("@/lib/facebook/calendar");
    const create = vi.fn().mockResolvedValueOnce(reply("Never miss a deadline.\n\nBody.\n\nQuestion?")).mockResolvedValueOnce(reply(GOOD));
    expect(await draftPost(slotAt(0), {}, { messages: { create } } as never)).toEqual({ ok: true, body: GOOD, card: { shot: "dashboard" } });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("guarantee");
    const bad = vi.fn().mockResolvedValue(reply("Never miss a deadline.\n\nBody.\n\nQuestion?"));
    expect((await draftPost(slotAt(0), {}, { messages: { create: bad } } as never)).ok).toBe(false);
    expect(bad).toHaveBeenCalledTimes(2);
  });

  it("puts the assigned subject, objective and ending in the request, and sends the approved facts", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const { slotAt } = await import("@/lib/facebook/calendar");
    const create = vi.fn().mockResolvedValue(reply(GOOD));
    await draftPost(slotAt(1), {}, { messages: { create } } as never);
    const call = create.mock.calls[0][0];
    expect(call.messages[0].content).toContain("Renewal dates in one place");
    expect(call.messages[0].content).toContain("https://www.adflo.pro");
    expect(call.system).toContain("APPROVED FACTS");
    expect(call.system).toContain("does not include Addy");
  });

  it("insists on a real screenshot from the list", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const { slotAt } = await import("@/lib/facebook/calendar");
    const create = vi.fn().mockResolvedValueOnce(reply(GOOD, { shot: "nope" })).mockResolvedValueOnce(reply(GOOD, { shot: "licenses" }));
    expect(await draftPost(slotAt(1), {}, { messages: { create } } as never)).toMatchObject({ ok: true, card: { shot: "licenses" } });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("needs a screenshot");
    expect(JSON.stringify(create.mock.calls[0][0].messages)).toContain("nothing is drawn on it");
  });

  it("only lets Addy posts say AI", async () => {
    const { draftPost } = await import("@/lib/facebook/draft");
    const { slotAt } = await import("@/lib/facebook/calendar");
    const text = "Where does the time go?\n\nSome AI help with the paperwork.\n\nHow do you handle it?";
    const plain = vi.fn().mockResolvedValue(reply(text));
    expect((await draftPost(slotAt(0), {}, { messages: { create: plain } } as never)).ok).toBe(false);
    const addy = vi.fn().mockResolvedValue(reply(text));
    expect((await draftPost(slotAt(28), {}, { messages: { create: addy } } as never)).ok).toBe(true);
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
    const create = vi.fn().mockResolvedValueOnce(reply(OLD)).mockResolvedValueOnce(reply(fresh));
    const { duplicateOf } = await import("@/lib/facebook/similarity");
    const { slotAt } = await import("@/lib/facebook/calendar");
    expect(await draftPost(slotAt(0), { duplicate: (b) => duplicateOf(b, [OLD]) }, { messages: { create } } as never)).toMatchObject({ ok: true, body: fresh });
    expect(JSON.stringify(create.mock.calls[1][0].messages)).toContain("repeats wording");
  });

  it("never reuses a screenshot within the window, and picks the same edition's least recently used instead", async () => {
    const { chooseShot, SHOT_WINDOW, SHOTS } = await import("@/lib/facebook/card-spec");
    expect(chooseShot("licenses", [])).toBe("licenses");
    expect(chooseShot("licenses", ["dashboard", "equipment"])).toBe("licenses");
    const swap = chooseShot("licenses", ["licenses", "dashboard"]);
    expect(swap).not.toBe("licenses");
    expect(swap.startsWith("pm-")).toBe(false);
    expect(chooseShot("pm-licenses", ["pm-licenses"]).startsWith("pm-")).toBe(true);
    const used: string[] = [];
    for (let i = 0; i < 80; i++) { const k = chooseShot("licenses", used); expect(used.slice(-SHOT_WINDOW)).not.toContain(k); used.push(k); }
    expect(Object.keys(SHOTS).length).toBeGreaterThan(SHOT_WINDOW);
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
});

describe("the 90-day calendar", () => {
  it("has 48 posts, four a week on Monday, Tuesday, Thursday and Friday, starting on a Monday", async () => {
    const { ENTRIES, slotAt, CAMPAIGN_START } = await import("@/lib/facebook/calendar");
    expect(ENTRIES).toHaveLength(48);
    expect(new Date(`${CAMPAIGN_START}T12:00:00Z`).getUTCDay()).toBe(1);
    const days = Array.from({ length: 48 }, (_, i) => new Date(`${slotAt(i).key}T12:00:00Z`).getUTCDay());
    expect(days.slice(0, 8)).toEqual([1, 2, 4, 5, 1, 2, 4, 5]);
    expect(new Set(days)).toEqual(new Set([1, 2, 4, 5]));
    expect(slotAt(0)).toMatchObject({ key: "2027-01-04", week: 1, kind: "problem" });
    expect(slotAt(47)).toMatchObject({ key: "2027-03-26", week: 12, kind: "conversion" });
    expect(slotAt(43).review).toBe(true);
    // January 15 is the launch: a Friday, always held for a person, and it makes no trial claim.
    expect(slotAt(7)).toMatchObject({ key: "2027-01-15", day: 5, kind: "conversion", review: true, trial: false });
    expect(slotAt(7).subject).toContain("launches today");
    expect(slotAt(7).picture).toBe("launch");
    expect(slotAt(6).picture).toBeNull();
    expect(slotAt(43).trial).toBe(true);
  });

  it("goes on with new topics after week 12 instead of restarting, never repeating a topic area in a cycle", async () => {
    const { slotAt, AFTER_TOPICS } = await import("@/lib/facebook/calendar");
    expect(slotAt(48)).toMatchObject({ key: "2027-03-29", week: 13, open: true });
    const subjects = Array.from({ length: AFTER_TOPICS.length }, (_, n) => slotAt(48 + n).subject);
    expect(new Set(subjects).size).toBe(AFTER_TOPICS.length);
  });

  it("finds open slots from a date and skips taken ones", async () => {
    const { openSlots, slotByKey } = await import("@/lib/facebook/calendar");
    expect(openSlots("2026-12-23", new Set(), 2).map((s) => s.key)).toEqual(["2027-01-04", "2027-01-05"]);
    expect(openSlots("2027-01-05", new Set(["2027-01-05"]), 1)[0].key).toBe("2027-01-07");
    expect(slotByKey("2027-01-06")).toBeNull();
    expect(slotByKey("2027-01-07")?.index).toBe(2);
    expect(slotByKey("2026-12-28")).toBeNull();
  });

  it("works out posting times in Pacific time, daylight saving included, and moves them by at most 40 minutes", async () => {
    const { zonedTime, slotTime, slotByKey } = await import("@/lib/facebook/calendar");
    expect(zonedTime("2027-01-04", 9, 0).toISOString()).toBe("2027-01-04T17:00:00.000Z");
    expect(zonedTime("2027-03-26", 12, 0).toISOString()).toBe("2027-03-26T19:00:00.000Z");
    const mon = slotByKey("2027-01-04")!;
    expect(slotTime(mon, 0.5).toISOString()).toBe("2027-01-04T17:00:00.000Z");
    expect(slotTime(mon, 0).toISOString()).toBe("2027-01-04T16:20:00.000Z");
    expect(slotTime(mon, 1).toISOString()).toBe("2027-01-04T17:40:00.000Z");
  });

  it("tells the date in the audience's time zone", async () => {
    const { dateKeyInTz } = await import("@/lib/facebook/calendar");
    expect(dateKeyInTz(new Date("2027-01-05T03:00:00Z"))).toBe("2027-01-04");
    expect(dateKeyInTz(new Date("2027-01-05T09:00:00Z"))).toBe("2027-01-05");
  });
});

describe("hashtags", () => {
  it("picks three from the approved list, with the audience first, #AdFlo on product posts, and different sets on different days", async () => {
    const { pickHashtags, audienceTag, HASHTAGS, stripHashtags } = await import("@/lib/facebook/hashtags");
    const a = pickHashtags("2027-01-04", null, "problem");
    expect(a).toHaveLength(3);
    for (const t of a) expect(HASHTAGS).toContain(t);
    expect(a).not.toContain("#AdFlo");
    expect(pickHashtags("2027-01-05", null, "demo")).toContain("#AdFlo");
    expect(pickHashtags("2027-01-18", audienceTag(3, 1), "problem")[0]).toBe("#ContractorBusiness");
    const sets = new Set(Array.from({ length: 12 }, (_, i) => pickHashtags(`2027-02-${String(i + 1).padStart(2, "0")}`, null, "tips").join()));
    expect(sets.size).toBeGreaterThan(2);
    expect(stripHashtags("Hello there\n\n#SmallBusiness #AdFlo")).toBe("Hello there");
  });
});
