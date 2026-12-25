"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { adsConfig, forgetGoogleCookies, gtmId, googleLoaded, isPublicPath, loadGoogleTag, loadTagManager, mayTrack, mayTrackReferrer, readConsent, REOPEN_EVENT, trackingRefused, writeConsent } from "@/lib/marketing/google-ads";

/**
 * Set once this browser page has shown an address Google must not see. Going back to it would not reload the page, so a tag
 * loaded afterwards would be told that address. From then on nothing is loaded until the next full page load.
 */
let sawPrivate = false;

/**
 * Asks once, then loads the Google tag only if the visitor agrees, and only on public pages. Mounted on every page because it
 * also keeps a tag that is already running out of the signed-in ones: moving between pages does not normally reload the
 * browser page, so links into the app are followed with a full load, which leaves Google's scripts behind. Renders nothing
 * when the tag is not configured or the browser refuses tracking.
 */
export function AdsTag() {
  const cfg = adsConfig();
  const gtm = gtmId();
  const on = Boolean(cfg || gtm);
  const load = () => {
    if (sawPrivate || !mayTrackReferrer(document.referrer, location.origin)) return;
    if (cfg) loadGoogleTag(cfg.id);
    if (gtm) loadTagManager(gtm);
  };
  const [ask, setAsk] = useState(false);
  /** Answered in this browser page, for when storage is blocked and the answer could not be saved: do not ask again on the next page. */
  const answered = useRef(false);
  const path = usePathname();
  const here = isPublicPath(path);

  useEffect(() => {
    if (!on) return;
    if (!mayTrack(location.href)) {
      sawPrivate = true;
      // Reached without a link (the links are handled below): start the page again without Google's scripts.
      if (googleLoaded()) { location.reload(); return; }
    }
    if (trackingRefused(navigator as Navigator & { globalPrivacyControl?: boolean })) return;
    const choice = readConsent(localStorage);
    if (choice === "granted") load();
    // The choice lives in browser storage, which the server cannot read, so it can only be known after mount.
    else if (choice === null && !answered.current) setAsk(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, path]);

  // Runs before the router sees the click, so Google's scripts are gone before a private address appears.
  useEffect(() => {
    if (!on) return;
    const leave = (e: MouseEvent) => {
      if (!googleLoaded() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || a.origin !== location.origin || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      // Log in and Sign up send someone who is already signed in straight to the app, so they count as links into it.
      if (mayTrack(a.href) && !/^\/(login|signup)$/.test(a.pathname)) return;
      e.preventDefault();
      location.assign(a.href);
    };
    window.addEventListener("click", leave, true);
    return () => window.removeEventListener("click", leave, true);
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const reopen = () => setAsk(true);
    window.addEventListener(REOPEN_EVENT, reopen);
    return () => window.removeEventListener(REOPEN_EVENT, reopen);
  }, [on]);

  // The question floats over the end of the page. Leaving that much room under the page lets everything be scrolled clear of it.
  const box = useRef<HTMLDivElement>(null);
  const shown = on && ask && here;
  useEffect(() => {
    if (!shown || !box.current) return;
    const el = box.current;
    const fit = () => { document.body.style.paddingBottom = `${el.offsetHeight + 24}px`; };
    fit();
    window.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); document.body.style.paddingBottom = ""; };
  }, [shown]);

  if (!shown) return null;
  const choose = (value: "granted" | "denied") => {
    answered.current = true;
    writeConsent(localStorage, value);
    if (value === "granted") load();
    else forgetGoogleCookies();
    setAsk(false);
  };
  return (
    <div ref={box} role="region" aria-label="Advertising cookies" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl lg:left-4 lg:right-auto lg:mx-0 lg:max-w-sm rounded-xl border bg-white p-4 text-sm shadow-lg">
      <p className="text-foreground/85">
        Can we use cookies from Google to see how the site is used and whether our ads lead to sign-ups? They are used only for that. Saying no changes nothing about the site.
        {" "}<a href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline">Privacy</a>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => choose("granted")} className="rounded-lg bg-primary px-4 py-2 font-medium text-white">Yes, that is fine</button>
        <button type="button" onClick={() => choose("denied")} className="rounded-lg border px-4 py-2 font-medium">No thanks</button>
      </div>
    </div>
  );
}

/** Footer link that reopens the question, so a visitor can change their answer. Shows only where the tag is configured and the page has <AdsTag />. */
export function AdsChoiceLink({ className }: { className?: string }) {
  if (!adsConfig() && !gtmId()) return null;
  return <button type="button" onClick={() => window.dispatchEvent(new Event(REOPEN_EVENT))} className={className}>Ad cookie choices</button>;
}
