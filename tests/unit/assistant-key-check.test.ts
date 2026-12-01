import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isModelFailure, modelFailureStatus } from "@/lib/assistant/llm";
import { cachedAnthropicKeyCheck, checkAnthropicKey, resetKeyCheckCache } from "@/lib/control/health";

const KEY = "sk-ant-test-1234567890abcdef";
const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("live check of the Anthropic key", () => {
  it("is ok when Anthropic accepts the key, and asks the free model-list call with the key in a header only", async () => {
    const f = reply(200, { data: [] });
    const c = await checkAnthropicKey(KEY, f);
    expect(c).toMatchObject({ name: "Assistant (Addy)", level: "ok" });
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/models?limit=1");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(KEY);
    expect(url).not.toContain(KEY);
  });

  it("is down when the key is rejected, and says what to do", async () => {
    for (const status of [401, 403]) {
      const c = await checkAnthropicKey(KEY, reply(status, { error: { message: `bad key ${KEY}` } }));
      expect(c.level).toBe("down");
      expect(c.detail).toMatch(/replaced in Vercel/);
      expect(c.detail).toMatch(/built-in rules still work/);
    }
  });

  it("only warns for a rate limit, an outage or a network problem, which may pass by themselves", async () => {
    expect((await checkAnthropicKey(KEY, reply(429))).level).toBe("warn");
    expect((await checkAnthropicKey(KEY, reply(500))).level).toBe("warn");
    expect((await checkAnthropicKey(KEY, reply(529))).detail).toMatch(/529/);
    const broken = vi.fn(async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    expect((await checkAnthropicKey(KEY, broken)).level).toBe("warn");
    const timeout = vi.fn(async () => { throw new DOMException("timed out", "TimeoutError"); }) as unknown as typeof fetch;
    expect((await checkAnthropicKey(KEY, timeout)).detail).toMatch(/Could not reach Anthropic/);
  });

  it("warns, without calling anyone, when no key is set", async () => {
    const f = reply(200);
    const c = await checkAnthropicKey(undefined, f);
    expect(c.level).toBe("warn");
    expect(c.detail).toMatch(/not set/);
    expect(f).not.toHaveBeenCalled();
  });

  it("never puts the key, or what Anthropic replied, in the result", async () => {
    for (const status of [200, 401, 429, 500]) {
      const c = await checkAnthropicKey(KEY, reply(status, { error: { message: `secret ${KEY}` } }));
      expect(JSON.stringify(c)).not.toContain(KEY);
      expect(JSON.stringify(c)).not.toContain("secret");
    }
  });
});

describe("the check is remembered for a minute", () => {
  beforeEach(() => { resetKeyCheckCache(); vi.stubEnv("ANTHROPIC_API_KEY", KEY); });
  afterEach(() => { vi.unstubAllEnvs(); resetKeyCheckCache(); });

  it("asks once a minute, not on every page view", async () => {
    const f = reply(200);
    await cachedAnthropicKeyCheck(1_000, f);
    await cachedAnthropicKeyCheck(30_000, f);
    expect(f).toHaveBeenCalledTimes(1);
    await cachedAnthropicKeyCheck(62_000, f);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("notices a replaced key straight away", async () => {
    const f = reply(401);
    expect((await cachedAnthropicKeyCheck(1_000, f)).level).toBe("down");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-new-key-abcdef123456");
    const ok = reply(200);
    expect((await cachedAnthropicKeyCheck(2_000, ok)).level).toBe("ok");
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

describe("telling a provider failure from our own", () => {
  it("treats Anthropic errors, rejected keys and network failures as provider failures, and nothing else", () => {
    const rejected = Anthropic.APIError.generate(401, { error: { message: "invalid x-api-key" } }, "invalid x-api-key", new Headers());
    expect(isModelFailure(rejected)).toBe(true);
    expect(modelFailureStatus(rejected)).toBe(401);
    expect(isModelFailure(Anthropic.APIError.generate(429, {}, "slow down", new Headers()))).toBe(true);
    expect(isModelFailure(Anthropic.APIError.generate(529, {}, "overloaded", new Headers()))).toBe(true);
    const offline = new Anthropic.APIConnectionError({ message: "connection refused" });
    expect(isModelFailure(offline)).toBe(true);
    expect(modelFailureStatus(offline)).toBe(0);
    expect(isModelFailure(new Error("a bug of ours"))).toBe(false);
    expect(isModelFailure("string")).toBe(false);
    expect(modelFailureStatus(new Error("x"))).toBe(0);
  });
});
