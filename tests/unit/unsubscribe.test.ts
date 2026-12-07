import { describe, expect, it } from "vitest";
import { isEmail, normalizeEmail, tokenMatches, unsubscribeToken, unsubscribeUrl } from "@/lib/marketing/unsubscribe";

const SECRET = "x".repeat(32);

describe("unsubscribe links", () => {
  it("makes the same token for the same address in any case or spacing", () => {
    expect(unsubscribeToken(" Owner@Example.com ", SECRET)).toBe(unsubscribeToken("owner@example.com", SECRET));
  });
  it("accepts only the token made for that address", () => {
    const t = unsubscribeToken("owner@example.com", SECRET)!;
    expect(tokenMatches("owner@example.com", t, SECRET)).toBe(true);
    expect(tokenMatches("other@example.com", t, SECRET)).toBe(false);
    expect(tokenMatches("owner@example.com", "wrong", SECRET)).toBe(false);
    expect(tokenMatches("owner@example.com", t, "y".repeat(32))).toBe(false);
  });
  it("refuses to work without a strong enough secret", () => {
    expect(unsubscribeToken("owner@example.com", undefined)).toBeNull();
    expect(unsubscribeToken("owner@example.com", "short")).toBeNull();
    expect(tokenMatches("owner@example.com", "anything", undefined)).toBe(false);
    expect(unsubscribeUrl("owner@example.com", undefined, "https://www.adflo.pro")).toBeNull();
  });
  it("builds a link on the public site with the address encoded", () => {
    const url = unsubscribeUrl("Owner+trade@Example.com", SECRET, "https://www.adflo.pro/");
    expect(url).toMatch(/^https:\/\/www\.adflo\.pro\/unsubscribe\?e=owner%2Btrade%40example\.com&t=[A-Za-z0-9_-]+$/);
  });
  it("checks addresses the same way the sign-up form does", () => {
    expect(isEmail(normalizeEmail(" A@B.co "))).toBe(true);
    expect(isEmail("not-an-email")).toBe(false);
  });
});
