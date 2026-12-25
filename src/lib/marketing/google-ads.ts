/**
 * Google Ads conversion measurement for the pre-launch campaign. Off unless NEXT_PUBLIC_GOOGLE_ADS_ID is set.
 * Nothing is loaded from Google, and no cookie is set, until the visitor says yes. Browsers that send Do Not Track or
 * Global Privacy Control are never asked and never loaded. See docs/google-ads-ui-spec.md, section 7.
 */
export const CONSENT_KEY = "adflo.ads-consent";
export type AdsConsent = "granted" | "denied";

const ID_PATTERN = /^AW-\d{6,}$/;
const LABEL_PATTERN = /^[A-Za-z0-9_-]{6,}$/;

/** The tag id and the sign-up conversion label, or null when either is missing or malformed (so a typo switches it off). */
export function adsConfig(env: { id?: string; label?: string } = { id: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID, label: process.env.NEXT_PUBLIC_GOOGLE_ADS_LAUNCH_LABEL }): { id: string; label: string } | null {
  const id = env.id?.trim();
  const label = env.label?.trim();
  if (!id || !label || !ID_PATTERN.test(id) || !LABEL_PATTERN.test(label)) return null;
  return { id, label };
}

const GTM_PATTERN = /^GTM-[A-Z0-9]{4,}$/;
/** The Google Tag Manager container id (NEXT_PUBLIC_GTM_ID overrides the default), or null when malformed. */
export function gtmId(value: string | undefined = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-KFCJ5P8V"): string | null {
  const v = value?.trim();
  return v && GTM_PATTERN.test(v) ? v : null;
}

type Nav = { doNotTrack?: string | null; globalPrivacyControl?: boolean };
export function trackingRefused(nav: Nav): boolean {
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

/** Screens where people are working or answering a private link. Google's tags never run here: the address and title can name a client. */
const WORKING = /^\/(app|control|agreement|form|invoice|invite|trial|start|two-factor|reset-password|unsubscribe)(\/|$)/;
/** Whether this is a public page: the only kind that asks the cookie question. */
export const isPublicPath = (path: string | null): boolean => !WORKING.test(path ?? "/");

/** Query values that carry an email, a private token or the address of a signed-in page (`/login?next=/app/people?q=…`). */
const PRIVATE_QUERY = ["email", "next", "token", "e", "t"];
/** Whether Google may be told this address: a public page with nothing private in its query. */
export function mayTrack(href: string): boolean {
  try {
    const url = new URL(href, "https://www.adflo.pro");
    return isPublicPath(url.pathname) && !PRIVATE_QUERY.some((name) => url.searchParams.has(name));
  } catch {
    return false;
  }
}

/** Whether the page someone came from may be told to Google. Other sites are fine: browsers pass on only their name. */
export function mayTrackReferrer(referrer: string, origin: string): boolean {
  return !referrer.startsWith(`${origin}/`) || mayTrack(referrer);
}

export function readConsent(storage: Pick<Storage, "getItem">): AdsConsent | null {
  try {
    const v = storage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function writeConsent(storage: Pick<Storage, "setItem">, value: AdsConsent): void {
  try { storage.setItem(CONSENT_KEY, value); } catch { /* storage blocked: the choice lasts for this page only */ }
}

/** Event the footer link sends to reopen the question. */
export const REOPEN_EVENT = "adflo:ads-choice";

/** Removes the cookies Google's tag sets for ad measurement (on this address and its parent domain). Our own cookies are untouched. */
export function forgetGoogleCookies(doc: Pick<Document, "cookie"> = document, host = location.hostname): void {
  const names = doc.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => /^(_gcl_|_gac_|_ga|IDE$|test_cookie$)/.test(n));
  const parts = host.split(".");
  const domains = ["", host, ...(parts.length > 2 ? [`.${parts.slice(-2).join(".")}`] : [`.${host}`])];
  for (const n of names) for (const d of domains) doc.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ""}`;
}

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; __adfloAdsLoaded?: boolean };

/** Whether a Google script is already running in this page. It cannot be unloaded, only left behind by a full page load. */
export function googleLoaded(): boolean {
  const w = window as GtagWindow & { __adfloGtmLoaded?: boolean };
  return Boolean(w.__adfloAdsLoaded || w.__adfloGtmLoaded);
}

/** Loads the Google tag once. Call only after the visitor has agreed. */
export function loadGoogleTag(id: string): void {
  const w = window as GtagWindow;
  if (w.__adfloAdsLoaded) return;
  w.__adfloAdsLoaded = true;
  w.dataLayer = w.dataLayer || [];
  // gtag.js only understands the arguments object, not an array, so the rest-parameters rule cannot apply here.
  // eslint-disable-next-line prefer-rest-params
  w.gtag = function gtag() { (w.dataLayer as unknown[]).push(arguments); };
  w.gtag("js", new Date());
  w.gtag("config", id, { allow_ad_personalization_signals: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

/** Loads the Tag Manager container once. Call only after the visitor has agreed. */
export function loadTagManager(id: string): void {
  const w = window as GtagWindow & { __adfloGtmLoaded?: boolean };
  if (w.__adfloGtmLoaded) return;
  w.__adfloGtmLoaded = true;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

/** Counts one launch-list sign-up. Does nothing unless the tag is configured and was loaded after consent. Sends no personal data. */
export function trackLaunchSignup(): void {
  const cfg = adsConfig();
  if (!cfg || typeof window === "undefined") return;
  const w = window as GtagWindow;
  if (!w.__adfloAdsLoaded || !w.gtag) return;
  // The visitor may have changed their mind on this page after the tag loaded.
  try { if (readConsent(localStorage) !== "granted") return; } catch { return; }
  w.gtag("event", "conversion", { send_to: `${cfg.id}/${cfg.label}` });
}

/**
 * Tells Tag Manager an account was created, as Google Analytics' standard "sign_up" event. Does nothing unless the container was
 * loaded after consent. Sends the method only: no email, name or account id.
 */
export function trackAccountSignup(): void {
  if (typeof window === "undefined") return;
  const w = window as GtagWindow & { __adfloGtmLoaded?: boolean };
  if (!w.__adfloGtmLoaded || !w.dataLayer) return;
  try { if (readConsent(localStorage) !== "granted") return; } catch { return; }
  w.dataLayer.push({ event: "sign_up", method: "email" });
}
