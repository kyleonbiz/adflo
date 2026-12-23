import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import { Menu } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { FunnelBeacon } from "@/components/funnel-beacon";
import { AdsChoiceLink } from "@/components/marketing/ads-tag";
import { Hero } from "@/components/marketing/hero";
import { HeroCarousel } from "@/components/marketing/hero-carousel";
import { HeroAudienceProvider } from "@/components/marketing/hero-audience";
import { TrackedLink } from "@/components/marketing/tracked-link";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { LandingSections } from "@/components/marketing/sections";
import { CTA_HREF } from "@/lib/marketing/launch";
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
      <div className="hero-gradient relative isolate overflow-hidden pb-10">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6" aria-label="Main">
          <Brand wordmark light className="w-28 py-2 sm:w-32" />
          <div className="flex items-center gap-2">
          <a href="#platform" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Platform</a>
          <a href="#solutions" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Solutions</a>
          <a href="#office-professionals" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white lg:block">For Office Professionals</a>
          <a href="#pricing" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Pricing</a>
          <a href="#faq" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">FAQ</a>
          <TrackedLink event="cta_sales" href="#demo-form" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white md:block">Talk to sales</TrackedLink>
          <Link href="/login" className="px-2 py-1.5 text-sm font-medium text-white/90 hover:text-white">Sign in</Link>
          <Button asChild size="sm" className="px-4">
            <TrackedLink event="cta_nav" href={CTA_HREF}>Reserve your trial</TrackedLink>
          </Button>
          <details className="relative lg:hidden">
            <summary aria-label="Menu" className="flex size-9 cursor-pointer list-none items-center justify-center rounded-md text-white/90 hover:text-white [&::-webkit-details-marker]:hidden">
              <Menu className="size-5" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-56 rounded-lg border border-white/15 bg-[#0b1530] p-1.5 shadow-lg">
              <a href="#platform" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Platform</a>
              <a href="#solutions" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Solutions</a>
              <a href="#office-professionals" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">For Office Professionals</a>
              <a href="#faq" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">FAQ</a>
              <a href="#pricing" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Pricing</a>
              <a href="#demo-form" className="block rounded-md px-3 py-2.5 text-sm font-medium text-white/90 hover:bg-white/10">Talk to sales</a>
            </div>
          </details>
          </div>
        </nav>
        <main>
          <HeroAudienceProvider>
          <Hero>
            <div className="glass-frame rounded-xl p-2.5 sm:p-5">
              <HeroCarousel />
            </div>
          </Hero>
          </HeroAudienceProvider>
        </main>
      </div>
      {/* Below the demo the page switches to the app's own look: a quiet grey page with flat white cards. */}
      <div className="landing-light relative -mt-6 flex-1 rounded-t-3xl text-foreground">
        <LandingSections />
        <footer className="border-t bg-white py-4 text-center text-sm text-muted-foreground max-sm:pb-24">
          © {new Date().getFullYear()} AdFlo · The Administrative Operations Platform ·{" "}
          <a href="#pricing" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Pricing</a> ·{" "}
          <Link href="/administrative-software-for-contractors" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">For contractors</Link> ·{" "}
          <Link href="/partners" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Partners</Link> ·{" "}
          <Link href="/security" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Security</Link> ·{" "}
          <Link href="/terms" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Terms</Link> ·{" "}
          <Link href="/privacy" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Privacy</Link>
          <AdsChoiceLink className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground" />
        </footer>
      </div>
      <StickyCta />
    </div>
  );
}
