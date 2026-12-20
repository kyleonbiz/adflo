"use client";

import { useLayoutEffect, useState } from "react";
import { AdFloMark } from "@/components/brand";

const FLAG = "adflo-boot";
const STEPS = ["Securing your session", "Loading your records", "Checking deadlines", "Ready"];
const STEP_MS = 620;
const HOLD_MS = STEP_MS * STEPS.length + 250;

/** Called by the sign-in screens just before they open the app, so the next screen plays the start-up. */
export function markBootScreen() {
  // The test runs sign in over and over and click straight away, so they skip it.
  if (process.env.NEXT_PUBLIC_E2E_SEED === "1") return;
  try { sessionStorage.setItem(FLAG, "1"); } catch { /* private mode: the app just opens without it */ }
}

/** A full-screen start-up that plays once after signing in, like opening a program: the logo, a progress bar and what is loading. The app loads behind it. */
export function BootScreen() {
  const [phase, setPhase] = useState<"off" | "on" | "leaving">("off");
  const [step, setStep] = useState(0);

  useLayoutEffect(() => {
    let flagged = false;
    try { flagged = sessionStorage.getItem(FLAG) === "1"; } catch { /* no storage */ }
    if (!flagged || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Read before the first paint, so the app never shows for a moment first.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("on");
    const timers = STEPS.map((_, i) => window.setTimeout(() => setStep(i), i * STEP_MS));
    timers.push(window.setTimeout(() => { try { sessionStorage.removeItem(FLAG); } catch { /* no storage */ } setPhase("leaving"); }, HOLD_MS));
    timers.push(window.setTimeout(() => setPhase("off"), HOLD_MS + 500));
    return () => timers.forEach(window.clearTimeout);
  }, []);

  if (phase === "off") return null;
  return (
    <div role="status" aria-live="polite" aria-label="Opening AdFlo"
      className={`boot-screen fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#060d38] px-6 text-white ${phase === "leaving" ? "boot-leave" : ""}`}>
      <div className="boot-mark flex size-20 items-center justify-center rounded-2xl bg-white shadow-float">
        <AdFloMark className="size-12" />
      </div>
      <p className="boot-word mt-5 text-2xl font-semibold tracking-tight">AdFlo</p>
      <div className="boot-bar mt-9 h-1 w-56 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
        <div className="boot-fill h-full rounded-full bg-[#31a8ff]" style={{ animationDuration: `${HOLD_MS - 250}ms` }} />
      </div>
      <p className="mt-4 h-5 text-sm text-white/70">{STEPS[step]}{step < STEPS.length - 1 ? "…" : ""}</p>
    </div>
  );
}
