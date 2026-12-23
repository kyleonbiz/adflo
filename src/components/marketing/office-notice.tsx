"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Briefcase, X } from "lucide-react";

const SEEN = "adflo:office-notice";
const APPEAR_MS = 1500;
const STAY_MS = 5000;

/** A brief drop-down, beside the logo on wide screens, pointing to the office professionals section. Shows once per visit, then leaves on its own; hovering or focusing it holds it open. */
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
    <div role="status" className="absolute left-1/2 top-full z-30 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 xl:left-64 xl:top-0 xl:translate-x-0">
      {open && (
        <div
          onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
          className="flex items-center gap-1 rounded-b-xl rounded-t-xl bg-white py-1.5 pl-3 pr-1.5 text-[#0b1530] shadow-xl motion-safe:animate-drop-down xl:min-h-[4.5rem] xl:rounded-t-none"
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
