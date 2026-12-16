import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateShared, resetRateLimits, type RateRule } from "@/lib/dms/server/rate-limit";

const rule: RateRule = { name: "pub", max: 2, windowMs: 60_000 };

/** A fake Upstash pipeline reply: INCR count, PEXPIRE ignored, PTTL remaining. */
const upstash = (count: number, ttl = 60_000) =>
  new Response(JSON.stringify([{ result: count }, { result: 1 }, { result: ttl }]), { status: 200 });

describe("checkRateShared", () => {
  beforeEach(() => {
    resetRateLimits();
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io/";
    process.env.UPSTASH_REDIS_REST_TOKEN = "t";
  });
  afterEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.unstubAllGlobals();
  });

  it("allows up to max and blocks after, using the shared counter", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(upstash(1)).mockResolvedValueOnce(upstash(3, 42_000));
    vi.stubGlobal("fetch", fetchMock);
    expect((await checkRateShared("1.2.3.4", rule)).ok).toBe(true);
    const blocked = await checkRateShared("1.2.3.4", rule);
    expect(blocked).toEqual({ ok: false, retryAfterSec: 42 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://example.upstash.io/pipeline");
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer t" });
    expect(JSON.parse((init as RequestInit).body as string)[0]).toEqual(["INCR", "rl:pub:1.2.3.4"]);
  });

  it("falls back to the in-process limiter when Redis is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    expect((await checkRateShared("9.9.9.9", rule)).ok).toBe(true);
    expect((await checkRateShared("9.9.9.9", rule)).ok).toBe(true);
    expect((await checkRateShared("9.9.9.9", rule)).ok).toBe(false);
  });

  it("uses only the in-process limiter when Redis is not configured", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await checkRateShared("5.5.5.5", rule);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
