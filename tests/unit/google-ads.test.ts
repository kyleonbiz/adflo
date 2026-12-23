// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { adsConfig, CONSENT_KEY, forgetGoogleCookies, gtmId, loadGoogleTag, loadTagManager, trackAccountSignup, trackLaunchListLead, readConsent, trackingRefused, trackLaunchSignup, writeConsent } from "@/lib/marketing/google-ads";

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
    writeConsent(localStorage, "granted");
    loadGoogleTag("AW-1234567890");
    const before = (window as W).dataLayer!.length;
    trackLaunchSignup();
    const added = (window as W).dataLayer!.slice(before).map((a) => Array.from(a as ArrayLike<unknown>));
    expect(added).toEqual([["event", "conversion", { send_to: "AW-1234567890/abcDEF123" }]]);
  });
});

describe("changing your mind", () => {
  it("removes Google's cookies and keeps ours", () => {
    const jar: Record<string, string> = { _gcl_aw: "1", _ga: "2", session: "keep" };
    const doc = { get cookie() { return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "); }, set cookie(v: string) { const [n] = v.split("="); if (/expires=Thu, 01 Jan 1970/.test(v)) delete jar[n]; } };
    forgetGoogleCookies(doc, "www.adflo.pro");
    expect(jar).toEqual({ session: "keep" });
  });
  it("sends no conversion after the visitor has said no on the same page", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_ID", "AW-1234567890");
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL", "abcDEF123");
    loadGoogleTag("AW-1234567890");
    writeConsent(localStorage, "denied");
    const before = (window as W).dataLayer!.length;
    trackLaunchSignup();
    expect((window as W).dataLayer!.length).toBe(before);
  });
});

describe("tag manager", () => {
  it("accepts only a well formed container id", () => {
    expect(gtmId("GTM-KFCJ5P8V")).toBe("GTM-KFCJ5P8V");
    expect(gtmId("G-ABC")).toBeNull();
    expect(gtmId("")).toBeNull();
  });
  it("loads the container once, only when asked", () => {
    expect(document.querySelectorAll("script")).toHaveLength(0);
    loadTagManager("GTM-KFCJ5P8V");
    loadTagManager("GTM-KFCJ5P8V");
    const scripts = document.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe("https://www.googletagmanager.com/gtm.js?id=GTM-KFCJ5P8V");
    delete (window as unknown as { __adfloGtmLoaded?: boolean }).__adfloGtmLoaded;
  });
});

describe("account sign-up event", () => {
  it("is sent only after consent and the container loading, with no personal data", () => {
    trackAccountSignup();
    expect((window as W).dataLayer).toBeUndefined();
    writeConsent(localStorage, "granted");
    loadTagManager("GTM-KFCJ5P8V");
    const before = (window as W).dataLayer!.length;
    trackAccountSignup();
    expect((window as W).dataLayer!.slice(before)).toEqual([{ event: "sign_up", method: "email" }]);
    delete (window as unknown as { __adfloGtmLoaded?: boolean }).__adfloGtmLoaded;
  });
  it("is skipped when the visitor has said no", () => {
    loadTagManager("GTM-KFCJ5P8V");
    writeConsent(localStorage, "denied");
    const before = (window as W).dataLayer!.length;
    trackAccountSignup();
    expect((window as W).dataLayer!.length).toBe(before);
    delete (window as unknown as { __adfloGtmLoaded?: boolean }).__adfloGtmLoaded;
  });
});

describe("launch-list lead event", () => {
  it("is sent once consent is given and the container loaded, with no personal data", () => {
    trackLaunchListLead();
    expect((window as W).dataLayer).toBeUndefined();
    writeConsent(localStorage, "granted");
    loadTagManager("GTM-KFCJ5P8V");
    const before = (window as W).dataLayer!.length;
    trackLaunchListLead();
    expect((window as W).dataLayer!.slice(before)).toEqual([{ event: "generate_lead", lead_source: "launch_list" }]);
    delete (window as unknown as { __adfloGtmLoaded?: boolean }).__adfloGtmLoaded;
  });
});
