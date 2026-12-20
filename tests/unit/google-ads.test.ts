// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { adsConfig, CONSENT_KEY, loadGoogleTag, readConsent, trackingRefused, trackLaunchSignup, writeConsent } from "@/lib/marketing/google-ads";

type W = Window & { dataLayer?: unknown[]; gtag?: unknown; __adfloAdsLoaded?: boolean };
afterEach(() => {
  vi.unstubAllEnvs();
  const w = window as W;
  delete w.dataLayer; delete w.gtag; delete w.__adfloAdsLoaded;
  document.head.innerHTML = "";
  localStorage.clear();
});

describe("adsConfig", () => {
  it("is off unless both values are present and well formed", () => {
    expect(adsConfig({})).toBeNull();
    expect(adsConfig({ id: "AW-1234567890" })).toBeNull();
    expect(adsConfig({ id: "G-ABC", label: "abcDEF123" })).toBeNull();
    expect(adsConfig({ id: "AW-1234567890", label: "bad label!" })).toBeNull();
    expect(adsConfig({ id: " AW-1234567890 ", label: "abcDEF123" })).toEqual({ id: "AW-1234567890", label: "abcDEF123" });
  });
});

describe("consent", () => {
  it("refuses Do Not Track and Global Privacy Control", () => {
    expect(trackingRefused({ doNotTrack: "1" })).toBe(true);
    expect(trackingRefused({ globalPrivacyControl: true })).toBe(true);
    expect(trackingRefused({ doNotTrack: "0" })).toBe(false);
  });
  it("remembers only a clear yes or no", () => {
    expect(readConsent(localStorage)).toBeNull();
    writeConsent(localStorage, "granted");
    expect(readConsent(localStorage)).toBe("granted");
    localStorage.setItem(CONSENT_KEY, "maybe");
    expect(readConsent(localStorage)).toBeNull();
  });
});

describe("tag", () => {
  it("loads nothing from Google until asked, and only once", () => {
    expect(document.querySelectorAll("script")).toHaveLength(0);
    loadGoogleTag("AW-1234567890");
    loadGoogleTag("AW-1234567890");
    const scripts = document.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe("https://www.googletagmanager.com/gtag/js?id=AW-1234567890");
  });
  it("sends no conversion when the tag was not loaded (no consent)", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_ID", "AW-1234567890");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL", "abcDEF123");
    trackLaunchSignup();
    expect((window as W).dataLayer).toBeUndefined();
  });
  it("sends one conversion with no personal data once loaded", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_ID", "AW-1234567890");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL", "abcDEF123");
    loadGoogleTag("AW-1234567890");
    const before = (window as W).dataLayer!.length;
    trackLaunchSignup();
    const added = (window as W).dataLayer!.slice(before).map((a) => Array.from(a as ArrayLike<unknown>));
    expect(added).toEqual([["event", "conversion", { send_to: "AW-1234567890/abcDEF123" }]]);
  });
});
