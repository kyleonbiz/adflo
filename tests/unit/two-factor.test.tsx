import { describe, expect, it } from "vitest";
import { needsSession } from "@/proxy";

describe("two-factor sign-in route", () => {
  it("runs through the session check", () => {
    expect(needsSession("/two-factor")).toBe(true);
    expect(needsSession("/two-factor-x")).toBe(false);
  });
});
