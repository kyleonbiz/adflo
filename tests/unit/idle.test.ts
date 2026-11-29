import { describe, expect, it } from "vitest";
import { IDLE_POLICY, idlePhase, idleSignInHref, parseActivity } from "@/lib/auth/idle";

const P = { idleMs: 30 * 60_000, warnMs: 60_000 };
const T0 = 1_800_000_000_000;

describe("idlePhase", () => {
  it("is active while there has been recent activity", () => {
    expect(idlePhase(T0, T0, P)).toEqual({ phase: "active" });
    expect(idlePhase(T0, T0 + 28 * 60_000, P)).toEqual({ phase: "active" });
  });
  it("warns for the last minute, counting down", () => {
    expect(idlePhase(T0, T0 + 29 * 60_000, P)).toEqual({ phase: "warning", secondsLeft: 60 });
    expect(idlePhase(T0, T0 + 29 * 60_000 + 30_000, P)).toEqual({ phase: "warning", secondsLeft: 30 });
    expect(idlePhase(T0, T0 + 30 * 60_000 - 1, P)).toEqual({ phase: "warning", secondsLeft: 1 });
  });
  it("expires at the limit and stays expired", () => {
    expect(idlePhase(T0, T0 + 30 * 60_000, P)).toEqual({ phase: "expired" });
    expect(idlePhase(T0, T0 + 24 * 3_600_000, P)).toEqual({ phase: "expired" });
  });
  it("treats a clock that moved backwards as just now, never as expired", () => {
    expect(idlePhase(T0 + 10 * 3_600_000, T0, P)).toEqual({ phase: "active" });
  });
  it("gives staff less time than customers", () => {
    expect(IDLE_POLICY.control.idleMs).toBeLessThan(IDLE_POLICY.app.idleMs);
    expect(idlePhase(T0, T0 + 16 * 60_000, IDLE_POLICY.control)).toEqual({ phase: "expired" });
    expect(idlePhase(T0, T0 + 16 * 60_000, IDLE_POLICY.app)).toEqual({ phase: "active" });
  });
});

describe("parseActivity", () => {
  it("reads a saved time and refuses anything else", () => {
    expect(parseActivity(String(T0))).toBe(T0);
    for (const bad of [null, undefined, "", "abc", "-5", "1.5", "12", "9".repeat(20), "1e12"]) expect(parseActivity(bad as string | null)).toBeNull();
  });
});

describe("idleSignInHref", () => {
  it("returns to the page they were on, on the right sign-in page", () => {
    expect(idleSignInHref("app", "/app/invoices?x=1")).toBe("/login?reason=idle&next=%2Fapp%2Finvoices%3Fx%3D1");
    expect(idleSignInHref("control", "/control/support")).toBe("/control/login?reason=idle&next=%2Fcontrol%2Fsupport");
  });
  it("never sends anyone off-site or to a page that is not theirs", () => {
    expect(idleSignInHref("app", "//evil.example")).toBe("/login?reason=idle&next=%2Fapp%2Foverview");
    expect(idleSignInHref("app", "https://evil.example")).toBe("/login?reason=idle&next=%2Fapp%2Foverview");
    expect(idleSignInHref("control", "/app/overview")).toBe("/control/login?reason=idle&next=%2Fcontrol");
    expect(idleSignInHref("control", "https://evil.example/control")).toBe("/control/login?reason=idle&next=%2Fcontrol");
    expect(idleSignInHref("app", null)).toBe("/login?reason=idle&next=%2Fapp%2Foverview");
  });
});
