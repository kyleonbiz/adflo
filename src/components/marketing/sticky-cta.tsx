"use client";

import { TrackedLink } from "@/components/marketing/tracked-link";
import { useEffect, useState } from "react";
import { CTA_HREF, CTA_LABEL, LAUNCH_DATE_LABEL } from "@/lib/marketing/launch";

/**
 * On a phone, one quiet bar at the bottom once the visitor has scrolled past the top of the page. It steps aside while the
 * pricing or the contact form is on screen, where the page already shows a button. Hidden from `sm` up.
 */
export function StickyCta() {
  const [scrolled, setScrolled] = useState(false);
  const [covered, setCovered] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const targets = ["pricing", "demo"].map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }
      setCovered(seen.size > 0);
    });
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, []);

  const show = scrolled && !covered;
  return (
    <div aria-hidden={!show} className={`fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0b1530]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-200 sm:hidden ${show ? "translate-y-0" : "translate-y-full"}`}>
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <p className="text-xs leading-snug text-white/80">Free for 14 days.<br />Opens {LAUNCH_DATE_LABEL}.</p>
        <TrackedLink event="cta_sticky" href={CTA_HREF} tabIndex={show ? 0 : -1} className="whitespace-nowrap rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-[#0b1530]">{CTA_LABEL}</TrackedLink>
      </div>
    </div>
  );
}
