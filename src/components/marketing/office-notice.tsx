"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Briefcase, X } from "lucide-react";

const SEEN = "adflo:office-notice";
const APPEAR_MS = 1500;
const STAY_MS = 5000;

/** A brief pointer to the office professionals section. Shows once per visit, then leaves on its own; hovering or focusing it holds it open. */
export function OfficeNotice() {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (window.sessionStorage.getItem(SEEN)) return;
    const t = window.setTimeout(() => {
      window.sessionStorage.setItem(SEEN, "1");
      setOpen(true);
    }, APPEAR_MS);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open || held) return;
    const t = window.setTimeout(() => setOpen(false), STAY_MS);
    return () => window.clearTimeout(t);
  }, [open, held]);

  // The status region is always present, so screen readers announce the message when it arrives.
  return (
    <div role="status" className="fixed right-4 top-20 z-30 max-w-[calc(100vw-2rem)]">
      {open && (
        <div
          onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
          className="flex items-center gap-1 rounded-xl border border-black/5 bg-white py-1.5 pl-3 pr-1.5 text-[#0b1530] shadow-xl motion-safe:animate-fade-in"
        >
          <a href="#office-professionals" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-md py-1.5 text-sm font-medium">
            <Briefcase className="size-4 shrink-0 text-primary" aria-hidden="true" />
            Try AdFlo for Office Professionals
            <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
          </a>
          <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss" className="flex size-9 shrink-0 items-center justify-center rounded-md text-[#0b1530]/60 hover:bg-black/5 hover:text-[#0b1530]">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
