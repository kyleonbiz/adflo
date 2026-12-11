import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import { Menu } from "lucide-react";
import { Brand } from "@/components/brand";
import { AuthBackdrop } from "@/components/auth/auth-backdrop";
import { Button } from "@/components/ui/button";
import { FunnelBeacon } from "@/components/funnel-beacon";
import { Hero } from "@/components/marketing/hero";
import { HeroCarousel } from "@/components/marketing/hero-carousel";
import { LandingSections } from "@/components/marketing/sections";
import { CANONICAL_ORIGIN } from "@/lib/site-url";

const DESCRIPTION =
  "The Administrative Operations Platform for contractors and property managers: licenses, records, equipment and reminders, beside your accounting software.";

export const metadata: Metadata = {
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { url: `${CANONICAL_ORIGIN}/`, description: DESCRIPTION },
};

/** Describes AdFlo to search engines. Plain facts only, matching the page copy. */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${CANONICAL_ORIGIN}/#organization`,
      name: "AdFlo",
      url: `${CANONICAL_ORIGIN}/`,
      logo: `${CANONICAL_ORIGIN}/logo-mark.png`,
    },
    {
      "@type": "WebSite",
      "@id": `${CANONICAL_ORIGIN}/#website`,
      name: "AdFlo",
      url: `${CANONICAL_ORIGIN}/`,
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      name: "AdFlo",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: DESCRIPTION,
      url: `${CANONICAL_ORIGIN}/`,
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
    },
  ],
};

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#040826]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c") }} />
      <FunnelBeacon event="visit" />
      {/* Cookie-free, no personal data, no cross-site tracking. Off until NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set. */}
      {process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN && (
        <Script src="/stats/js/script.js" data-domain={process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN} data-api="/stats/api/event" strategy="afterInteractive" />
      )}
      <div className="hero-gradient relative isolate overflow-hidden">
        {/* The same faint grid as the sign-in screen, behind the top of the page and fading out below it. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[860px] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_78%,transparent)]">
          <AuthBackdrop />
        </div>
        {/* Looping background film behind the navy hero, as on the reference site: muted, autoplaying, decorative. Still image shows until it plays, and when reduced motion is on. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[860px] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_78%,transparent)]">
          <video
            className="absolute inset-0 size-full object-cover motion-reduce:hidden"
            src="/videos/adflo-demo-15s.mp4"
            poster="/videos/adflo-demo-poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            tabIndex={-1}
          />
          <div className="absolute inset-0 bg-[#040826]/92" />
        </div>
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6" aria-label="Main">
          <Brand wordmark light className="w-28 py-2 sm:w-32" />
          <div className="flex items-center gap-2">
          <a href="#platform" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Platform</a>
          <a href="#solutions" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Solutions</a>
          <a href="#faq" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Resources</a>
          <Link href="/login" className="px-2 py-1.5 text-sm font-medium text-white/90 hover:text-white">Sign In</Link>
          <Button asChild size="sm" className="px-4">
            <Link href="/launch">Get Started</Link>
          </Button>
          <details className="relative sm:hidden">
            <summary aria-label="Menu" className="flex size-9 cursor-pointer list-none items-center justify-center rounded-md text-white/90 hover:text-white [&::-webkit-details-marker]:hidden">
              <Menu className="size-5" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-44 rounded-lg border border-white/15 bg-[#0b1530] p-1.5 shadow-lg">
              <a href="#platform" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Platform</a>
              <a href="#solutions" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Solutions</a>
              <a href="#faq" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Resources</a>
              <a href="#pricing" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Pricing</a>
            </div>
          </details>
          </div>
        </nav>
        <main>
          <Hero>
            <div className="glass-frame rounded-xl p-2.5 sm:p-5">
              <HeroCarousel />
            </div>
          </Hero>
        </main>
        {/* A wave that joins the navy hero to the light page below. */}
        <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-14 w-full sm:h-24">
          <path d="M0,64 C240,8 480,8 720,56 C960,104 1200,104 1440,48 L1440,120 L0,120 Z" fill="#f6f7fb" />
        </svg>
      </div>
      {/* Below the demo the page switches to the app's own look: a quiet grey page with flat white cards. */}
      <div className="landing-light relative flex-1 text-foreground">
        <LandingSections />
        <footer className="border-t bg-white py-4 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} AdFlo · The Administrative Operations Platform ·{" "}
          <a href="#pricing" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Pricing</a> ·{" "}
          <Link href="/partners" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Partners</Link> ·{" "}
          <Link href="/security" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Security</Link> ·{" "}
          <Link href="/terms" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Terms</Link> ·{" "}
          <Link href="/privacy" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Privacy</Link>
        </footer>
      </div>
    </div>
  );
}
