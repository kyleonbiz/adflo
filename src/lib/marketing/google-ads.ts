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

/** Pushes one event to Tag Manager's data layer. Does nothing unless the container was loaded after consent. Callers send no personal data. */
function pushTagManagerEvent(event: Record<string, string>): void {
  if (typeof window === "undefined") return;
  const w = window as GtagWindow & { __adfloGtmLoaded?: boolean };
  if (!w.__adfloGtmLoaded || !w.dataLayer) return;
  try { if (readConsent(localStorage) !== "granted") return; } catch { return; }
  w.dataLayer.push(event);
}

/** Google Analytics' standard "sign_up" event: an account was created. Sends the method only: no email, name or account id. */
export function trackAccountSignup(): void {
  pushTagManagerEvent({ event: "sign_up", method: "email" });
}

/** Google Analytics' standard "generate_lead" event: someone joined the launch list. Sends the source only: no email or name. */
export function trackLaunchListLead(): void {
  pushTagManagerEvent({ event: "generate_lead", lead_source: "launch_list" });
}
