import { describe, expect, it } from "vitest";
import { launchListConfirmationText } from "@/lib/marketing/launch-list";

describe("launch list confirmation email", () => {
  it("gives the opening date and the unsubscribe link when there is one", () => {
    const text = launchListConfirmationText("https://www.adflo.pro/unsubscribe?t=abc");
    expect(text).toContain("January 15, 2027");
    expect(text).toContain("https://www.adflo.pro/unsubscribe?t=abc");
  });

  it("falls back to asking for a reply when no unsubscribe link can be built", () => {
    const text = launchListConfirmationText(null);
    expect(text).toContain("reply to this email");
    expect(text).not.toContain("unsubscribe here");
  });
});
