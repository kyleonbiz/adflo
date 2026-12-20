"use client";

import { useLayoutEffect, useState } from "react";

const FLAG = "adflo-boot";
const DAY_KEY = "adflo-boot-day";
const HOLD_MS = 3600;

/** Today's date on this device, so the welcome plays once per calendar day. */
const today = () => new Date().toLocaleDateString("en-CA");

/** Called by the sign-in screens just before they open the app, so the next screen plays the welcome. */
export function markBootScreen() {
  // The test runs sign in over and over and click straight away, so they skip it.
  if (process.env.NEXT_PUBLIC_E2E_SEED === "1") return;
  try { if (localStorage.getItem(DAY_KEY) !== today()) sessionStorage.setItem(FLAG, "1"); } catch { /* private mode: the app just opens without it */ }
}

/** The closing card of the website video (white, the AdFlo logo) shown on the first sign-in of each day. The app loads behind it. */
export function BootScreen() {
  const [phase, setPhase] = useState<"off" | "on" | "leaving">("off");

  useLayoutEffect(() => {
    let flagged = false;
    try { flagged = sessionStorage.getItem(FLAG) === "1"; } catch { /* no storage */ }
    if (!flagged || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Read before the first paint, so the app never shows for a moment first.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("on");
    const timers = [
      window.setTimeout(() => { try { sessionStorage.removeItem(FLAG); localStorage.setItem(DAY_KEY, today()); } catch { /* no storage */ } setPhase("leaving"); }, HOLD_MS),
      window.setTimeout(() => setPhase("off"), HOLD_MS + 500),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, []);

  if (phase === "off") return null;
  return (
    <div role="status" aria-live="polite" aria-label="Welcome to AdFlo"
      className={`boot-screen fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white px-6 ${phase === "leaving" ? "boot-leave" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-wordmark.png" alt="AdFlo" width={360} height={102} className="boot-mark h-auto w-[min(22rem,80vw)]" />
      <p className="boot-word mt-4 text-xl font-medium tracking-wide text-slate-600 sm:text-2xl">Administrative Operations Platform</p>
      <div className="boot-bar mt-8 h-1 w-56 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className="boot-fill h-full rounded-full bg-[#287cff]" style={{ animationDuration: `${HOLD_MS - 400}ms` }} />
      </div>
    </div>
  );
}
