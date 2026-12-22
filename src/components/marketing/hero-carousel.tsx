"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useHeroAudience } from "./hero-audience";

/** The app's strongest screens, made from the sample data (scripts/capture-screenshots.js, the "hero" set; SET=property for the property manager one). The demo film plays behind the hero instead. */
const CONTRACTOR_SLIDES = [
  { file: "dashboard", caption: "See what needs attention first", alt: "The AdFlo Dashboard, with sample data: open items, upcoming renewals and what needs attention first" },
  { file: "addy", caption: "Ask Addy to prepare it. You approve.", alt: "Addy, the AdFlo assistant, preparing a draft invoice from one sentence, with Approve, Reject and Edit buttons" },
  { file: "licenses", caption: "Renewal dates in one place", alt: "Licenses & Renewals in AdFlo, with sample data: follow-ups due today, renewal tasks and upcoming expiry dates" },
  { file: "reporting", caption: "Know where to look first", alt: "Reporting in AdFlo, with sample data: records tracked, items needing attention and the most urgent items first" },
  { file: "equipment", caption: "Track tools, vehicles and keys", alt: "Equipment in AdFlo, with sample data: a service truck, tools and keys with service dates flagged" },
  { file: "invoices", caption: "See what is open and overdue", alt: "Invoices in AdFlo, with sample data: outstanding, overdue and paid amounts with reminders" },
] as const;

const PROPERTY_SLIDES = [
  { file: "pm-dashboard", caption: "See what needs attention first", alt: "The AdFlo Dashboard, with property manager sample data: a lapsed rental registration, an expired vendor certificate and an overdue boiler service" },
  { file: "pm-addy", caption: "Ask Addy to prepare it. You approve.", alt: "Addy, the AdFlo assistant, preparing a draft invoice for a property owner from one sentence, with Approve, Reject and Edit buttons" },
  { file: "pm-licenses", caption: "Registrations, inspections and insurance in one place", alt: "Licenses & Renewals in AdFlo, with property manager sample data: a rental registration, an elevator certificate, liability insurance and a fire safety inspection with expiry dates" },
  { file: "pm-reporting", caption: "Know where to look first", alt: "Reporting in AdFlo, with property manager sample data: records tracked, items needing attention and the most urgent items first" },
  { file: "pm-equipment", caption: "Track appliances, HVAC units and keys", alt: "Equipment in AdFlo, with property manager sample data: a dishwasher in repair, a maintenance van, a master key set and a rooftop HVAC unit with service dates flagged" },
  { file: "pm-invoices", caption: "See what is open and overdue", alt: "Invoices in AdFlo, with property manager sample data: management fees outstanding, overdue and paid, with reminders" },
] as const;

const AUDIENCES = [
  { id: "contractors", label: "Contractors", slides: CONTRACTOR_SLIDES },
  { id: "property", label: "Property managers", slides: PROPERTY_SLIDES },
] as const;

const EVERY_MS = 9000;

/** The front-screen showcase: screenshots that rotate by themselves, with left and right arrows and dots. */
export function HeroCarousel() {
  const [i, setI] = useState(0);
  const { audience, setAudience } = useHeroAudience();
  const SLIDES = AUDIENCES.find((a) => a.id === audience)!.slides;
  const [auto, setAuto] = useState(true);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = SLIDES.length;
  const go = (to: number) => setI((to + n) % n);
  const choose = (to: number) => { setAuto(false); go(to); };

  // The screenshots rotate on a timer, unless the visitor has chosen a slide or prefers reduced motion.
  useEffect(() => {
    if (!auto || paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % n), EVERY_MS);
    return () => window.clearInterval(t);
  }, [auto, paused, n]);

  const arrow = "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-xl bg-white/90 text-[#0b1530] outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white";
  const layer = (k: number) => `absolute inset-0 transition-opacity duration-700 ${k === i ? "opacity-100" : "pointer-events-none opacity-0"}`;

  return (
    <div
      role="region" aria-roledescription="carousel" aria-label="Product screenshots"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); choose(i + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); choose(i - 1); } }}
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const start = touchX.current; touchX.current = null;
        const end = e.changedTouches[0]?.clientX;
        if (start == null || end == null || Math.abs(end - start) < 40) return;
        choose(i + (end < start ? 1 : -1));
      }}
    >
      <div role="group" aria-label="Show screens for" className="mb-3 flex justify-center gap-2">
        {AUDIENCES.map((a) => (
          <button key={a.id} type="button" aria-pressed={a.id === audience} onClick={() => { setAudience(a.id); setI(0); }}
            className={`rounded-full border px-3.5 py-1 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white ${a.id === audience ? "border-white bg-white text-[#0b1530]" : "border-white/40 text-white hover:border-white"}`}>
            {a.label}
          </button>
        ))}
      </div>
      <div className="relative">
        <button type="button" onClick={() => choose(i - 1)} aria-label="Previous slide" className={`${arrow} left-1 sm:-left-3`}><ChevronLeft className="size-6" aria-hidden="true" /></button>
        <button type="button" onClick={() => choose(i + 1)} aria-label="Next slide" className={`${arrow} right-1 sm:-right-3`}><ChevronRight className="size-6" aria-hidden="true" /></button>

        {/* Wide screens: the desktop screenshots. */}
        <div className="relative hidden aspect-[1440/900] w-full overflow-hidden rounded-lg md:block">
          {SLIDES.map((s, k) => (
            <div key={s.file} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== i} className={layer(k)}>
              <Image src={`/screenshots/hero-${s.file}.png`} alt={s.alt} fill priority={k === 0} sizes="(min-width: 1024px) 960px, 100vw" className="object-cover object-top" />
            </div>
          ))}
        </div>
        {/* Phones: the app's own phone layout. */}
        <div className="relative mx-auto aspect-[780/1520] w-full max-w-[17.5rem] overflow-hidden rounded-lg md:hidden">
          {SLIDES.map((s, k) => (
            <div key={s.file} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== i} className={layer(k)}>
              <Image src={`/screenshots/hero-${s.file}-phone.png`} alt={`${s.alt} (phone layout)`} fill priority={false} sizes="280px" className="object-cover object-top" />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-col items-center gap-2.5 text-white">
        <p className="text-sm font-medium text-white/90 sm:text-base" aria-live={auto ? "off" : "polite"}>{SLIDES[i]!.caption}</p>
        <div className="flex items-center" role="group" aria-label="Choose a slide">
          {SLIDES.map((s, k) => (
            <button key={s.file} type="button" onClick={() => choose(k)} aria-label={`Show slide ${k + 1}: ${s.caption}`} aria-current={k === i ? "true" : undefined} className="flex size-8 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span className={`block h-2 w-6 origin-center rounded-full transition-[transform,background-color] ${k === i ? "scale-x-100 bg-white" : "scale-x-[0.34] bg-white/40"}`} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
