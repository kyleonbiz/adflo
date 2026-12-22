import { describe, expect, it } from "vitest";
import { launchListConfirmationEmail, launchListConfirmationText } from "@/lib/marketing/launch-list";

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

  it("also comes as a branded email with the date, the unsubscribe link and the plain-text fallback", () => {
    const m = launchListConfirmationEmail("https://www.adflo.pro/unsubscribe?t=abc");
    expect(m.subject).toBe("You're on the AdFlo launch list");
    expect(m.html).toContain("You&#39;re on the launch list");
    expect(m.html).toContain("January 15, 2027");
    expect(m.html).toContain("logo-wordmark-light.png");
    expect(m.html).toContain("https://www.adflo.pro/unsubscribe?t=abc");
    expect(m.text).toBe(launchListConfirmationText("https://www.adflo.pro/unsubscribe?t=abc"));
  });
  it("tells people to reply when there is no unsubscribe link", () => {
    expect(launchListConfirmationEmail(null).html).toContain("reply to this email and ask us to remove you");
  });
});
