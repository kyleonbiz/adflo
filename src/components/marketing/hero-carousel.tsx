"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** The 15-second walkthrough: the real app running on the contractor sample data. */
const VIDEO = {
  src: "/videos/adflo-demo-15s.mp4",
  poster: "/videos/adflo-demo-poster.jpg",
  label: "A 15-second walkthrough of AdFlo, with sample data: E-Files, Licenses & Renewals and Equipment",
} as const;

/** The first slide is the video; the rest are the app's strongest screens, made from the contractor sample data (scripts/capture-screenshots.js, the "hero" set). */
const SLIDES = [
  { file: "video", caption: "See AdFlo in 15 seconds", alt: VIDEO.label },
  { file: "dashboard", caption: "See what needs attention first", alt: "The AdFlo Dashboard, with sample data: open items, upcoming renewals and what needs attention first" },
  { file: "addy", caption: "Ask Addy to prepare it. You approve.", alt: "Addy, the AdFlo assistant, preparing a draft invoice from one sentence, with Approve, Reject and Edit buttons" },
  { file: "licenses", caption: "Renewal dates in one place", alt: "Licenses & Renewals in AdFlo, with sample data: follow-ups due today, renewal tasks and upcoming expiry dates" },
  { file: "reporting", caption: "Know where to look first", alt: "Reporting in AdFlo, with sample data: records tracked, items needing attention and the most urgent items first" },
  { file: "equipment", caption: "Track tools, vehicles and keys", alt: "Equipment in AdFlo, with sample data: a service truck, tools and keys with service dates flagged" },
  { file: "invoices", caption: "See what is open and overdue", alt: "Invoices in AdFlo, with sample data: outstanding, overdue and paid amounts with reminders" },
] as const;

const EVERY_MS = 5500;

/** The front-screen showcase: screenshots that rotate by themselves, with left and right arrows and dots. */
export function HeroCarousel() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [paused, setPaused] = useState(false);
  const [videoPlays, setVideoPlays] = useState(true); // false when the browser blocks autoplay or the visitor prefers reduced motion
  const touchX = useRef<number | null>(null);
  const wideVideo = useRef<HTMLVideoElement>(null);
  const phoneVideo = useRef<HTMLVideoElement>(null);
  const n = SLIDES.length;
  const go = (to: number) => setI((to + n) % n);
  const choose = (to: number) => { setAuto(false); go(to); };
  const onVideo = i === 0 && videoPlays;

  // The video slide plays once and then hands over to the next slide; the others rotate on a timer.
  useEffect(() => {
    if (!auto || paused || onVideo) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % n), EVERY_MS);
    return () => window.clearInterval(t);
  }, [auto, paused, onVideo, n]);

  // Play only the video that is on screen (wide or phone layout), from the start, while its slide is showing.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const show = wide ? wideVideo.current : phoneVideo.current;
    const other = wide ? phoneVideo.current : wideVideo.current;
    other?.pause();
    if (!show) return;
    if (i !== 0) { show.pause(); return; }
    show.currentTime = 0;
    // Reduced motion, or a browser that blocks autoplay: leave the poster up with the player controls showing.
    const start = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? Promise.reject(new Error("reduced motion")) : show.play();
    start.catch(() => { show.pause(); setVideoPlays(false); });
  }, [i]);

  const videoEnded = useCallback(() => { if (auto) setI(1); }, [auto]);

  const arrow = "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#0b1530] shadow-lg outline-none transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white";
  const layer = (k: number) => `absolute inset-0 transition-opacity duration-500 ${k === i ? "opacity-100" : "pointer-events-none opacity-0"}`;

  return (
    <div
      role="region" aria-roledescription="carousel" aria-label="Product video and screenshots"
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
      <div className="relative">
        <button type="button" onClick={() => choose(i - 1)} aria-label="Previous slide" className={`${arrow} left-1 sm:-left-3`}><ChevronLeft className="size-6" aria-hidden="true" /></button>
        <button type="button" onClick={() => choose(i + 1)} aria-label="Next slide" className={`${arrow} right-1 sm:-right-3`}><ChevronRight className="size-6" aria-hidden="true" /></button>

        {/* Wide screens: the desktop screenshots. */}
        <div className="relative hidden aspect-[1440/900] w-full overflow-hidden rounded-lg md:block">
          {SLIDES.map((s, k) => (
            <div key={s.file} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== i} className={layer(k)}>
              {s.file === "video" ? (
                <video ref={wideVideo} src={VIDEO.src} poster={VIDEO.poster} muted playsInline preload="metadata" controls={!videoPlays} onEnded={videoEnded} aria-label={s.alt} className="size-full bg-[#f6f8fc] object-contain" />
              ) : (
                <Image src={`/screenshots/hero-${s.file}.png`} alt={s.alt} fill priority={k === 1} sizes="(min-width: 1024px) 960px, 100vw" className="object-cover object-top" />
              )}
            </div>
          ))}
        </div>
        {/* Phones: the app's own phone layout. */}
        <div className={`relative mx-auto w-full overflow-hidden rounded-lg md:hidden ${i === 0 ? "aspect-video" : "aspect-[780/1520] max-w-[280px]"}`}>
          {SLIDES.map((s, k) => (
            <div key={s.file} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`} aria-hidden={k !== i} className={layer(k)}>
              {s.file === "video" ? (
                <video ref={phoneVideo} src={VIDEO.src} poster={VIDEO.poster} muted playsInline preload="none" controls={!videoPlays} onEnded={videoEnded} aria-label={s.alt} className="size-full bg-[#f6f8fc] object-contain" />
              ) : (
                <Image src={`/screenshots/hero-${s.file}-phone.png`} alt={`${s.alt} (phone layout)`} fill priority={false} sizes="280px" className="object-cover object-top" />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-col items-center gap-2.5 text-white">
        <p className="text-sm font-medium text-white/90 sm:text-base" aria-live={auto ? "off" : "polite"}>{SLIDES[i]!.caption}</p>
        <div className="flex items-center" role="group" aria-label="Choose a slide">
          {SLIDES.map((s, k) => (
            <button key={s.file} type="button" onClick={() => choose(k)} aria-label={`Show slide ${k + 1}: ${s.caption}`} aria-current={k === i ? "true" : undefined} className="flex size-8 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span className={`block h-2 rounded-full transition-all ${k === i ? "w-6 bg-white" : "w-2 bg-white/40"}`} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
