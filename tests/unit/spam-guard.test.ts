import { describe, expect, it } from "vitest";
import { LAUNCH_EMAIL_CAP_PER_HOUR, LAUNCH_STORE_CAP_PER_HOUR, MIN_FILL_MS, filledTooFast, floodLevel } from "@/lib/marketing/spam-guard";

describe("filledTooFast", () => {
  it("flags a missing, non-numeric or too-small fill time in production", () => {
    for (const raw of [null, {}, { elapsedMs: "5000" }, { elapsedMs: NaN }, { elapsedMs: 0 }, { elapsedMs: MIN_FILL_MS - 1 }]) expect(filledTooFast(raw, "production"), JSON.stringify(raw)).toBe(true);
  });
  it("lets a person through", () => {
    expect(filledTooFast({ elapsedMs: MIN_FILL_MS }, "production")).toBe(false);
    expect(filledTooFast({ elapsedMs: 45_000 }, "production")).toBe(false);
  });
  it("is off outside production so test and dev servers are not affected", () => {
    expect(filledTooFast({}, "development")).toBe(false);
    expect(filledTooFast({}, "test")).toBe(false);
  });
});

describe("floodLevel", () => {
  it("is normal below the email cap, stops emails at it, and refuses at the store cap", () => {
    expect(floodLevel(0)).toBe("normal");
    expect(floodLevel(LAUNCH_EMAIL_CAP_PER_HOUR - 1)).toBe("normal");
    expect(floodLevel(LAUNCH_EMAIL_CAP_PER_HOUR)).toBe("no_email");
    expect(floodLevel(LAUNCH_STORE_CAP_PER_HOUR - 1)).toBe("no_email");
    expect(floodLevel(LAUNCH_STORE_CAP_PER_HOUR)).toBe("full");
  });
  it("sends no email when the count cannot be read", () => {
    expect(floodLevel(null)).toBe("no_email");
  });
});
