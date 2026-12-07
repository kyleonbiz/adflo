import { describe, expect, it } from "vitest";
import { launchListText, parseLaunchList } from "@/lib/marketing/launch-list";

describe("launch list sign-up", () => {
  it("accepts an email with consent and lowercases it", () => {
    const r = parseLaunchList({ email: "  Owner@Example.COM ", name: "Sam", role: "Contractor", consent: true });
    expect(r).toEqual({ ok: true, value: { email: "owner@example.com", name: "Sam", role: "Contractor" } });
  });
  it("accepts the checkbox value a browser sends", () => {
    expect(parseLaunchList({ email: "a@b.co", consent: "on" }).ok).toBe(true);
  });
  it("needs a valid email", () => {
    const r = parseLaunchList({ email: "not-an-email", consent: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.email).toBeTruthy();
  });
  it("needs consent to be on the list", () => {
    const r = parseLaunchList({ email: "a@b.co" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.consent).toBeTruthy();
  });
  it("only accepts a listed role, and name and role are optional", () => {
    expect(parseLaunchList({ email: "a@b.co", consent: true, role: "Pirate" }).ok).toBe(false);
    expect(parseLaunchList({ email: "a@b.co", consent: true }).ok).toBe(true);
  });
  it("strips line breaks from single-line fields (no header tricks)", () => {
    const r = parseLaunchList({ email: "a@b.co", name: "Sam\r\nBcc: x@y.z", consent: true });
    expect(r.ok && r.value.name).toBe("Sam Bcc: x@y.z");
  });
  it("writes a readable email body", () => {
    const text = launchListText({ email: "a@b.co", name: "", role: "Property manager" });
    expect(text).toContain("Email: a@b.co");
    expect(text).toContain("Name: (not given)");
    expect(text).toContain("Role: Property manager");
  });
});
