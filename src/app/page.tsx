import Image from "next/image";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Brand } from "@/components/brand";
import { AuthBackdrop } from "@/components/auth/auth-backdrop";
import { Button } from "@/components/ui/button";
import { Hero } from "@/components/marketing/hero";
import { LandingSections } from "@/components/marketing/sections";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#040826]">
      <div className="hero-gradient relative isolate overflow-hidden">
        {/* The same faint grid as the sign-in screen, behind the top of the page and fading out below it. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[860px] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_78%,transparent)]">
          <AuthBackdrop />
        </div>
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6" aria-label="Main">
          <Brand wordmark light className="w-28 sm:w-32" />
          <div className="flex items-center gap-2">
          <a href="#platform" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Platform</a>
          <a href="#solutions" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Solutions</a>
          <a href="#faq" className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white sm:block">Resources</a>
          <Link href="/login" className="px-2 py-1.5 text-sm font-medium text-white/90 hover:text-white">Sign In</Link>
          <Button asChild size="sm" className="px-4">
            <Link href="/signup">Get Started</Link>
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
          <Hero />
          <div className="mx-auto max-w-5xl px-3 pb-16 sm:px-6">
            <div className="glass-frame rounded-xl p-2.5 sm:p-5">
              <Image src="/screenshots/dashboard.png" alt="The AdFlo Dashboard, with sample data: open invoices, upcoming renewals and what needs attention first" width={1440} height={900} priority sizes="(min-width: 1024px) 960px, 100vw" className="hidden w-full rounded-lg md:block" />
              <Image src="/screenshots/dashboard-phone.png" alt="The AdFlo Dashboard on a phone, with sample data" width={780} height={1520} priority sizes="300px" className="mx-auto w-full max-w-[300px] rounded-lg md:hidden" />
            </div>
          </div>
        </main>
      </div>
      {/* Below the demo the page switches to the app's own look: a quiet grey page with flat white cards. */}
      <div className="landing-light relative flex-1 text-foreground">
        <LandingSections />
        <footer className="border-t bg-white py-4 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} AdFlo · Administrative operations platform ·{" "}
          <a href="#pricing" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Pricing</a> ·{" "}
          <Link href="/early-access" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Free pre-release</Link> ·{" "}
          <Link href="/partners" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Partners</Link> ·{" "}
          <Link href="/security" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Security</Link> ·{" "}
          <Link href="/privacy" className="inline-block px-1.5 py-2.5 underline underline-offset-2 hover:text-foreground">Privacy</Link>
        </footer>
      </div>
    </div>
  );
}
