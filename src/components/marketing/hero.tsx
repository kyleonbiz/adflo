import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/billing/trial";

const FEATURES = ["Licenses & insurance", "Vendors, forms & signing", "Invoices & projects", "Tools, vehicles & equipment"];

export function Hero() {
  return (
    <section className="relative text-white" aria-labelledby="hero-title">
      <div className="relative mx-auto max-w-4xl px-4 pb-10 pt-8 text-center sm:px-6 sm:pb-12 sm:pt-12">
        <Link href="/early-access" className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/20">
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#0b1530]">New</span>
          Free pre-release sign-up is open <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
        <p className="text-sm font-medium text-white/70">The administrative operations platform for contractors and skilled trades</p>
        <h1 id="hero-title" className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
          Your business runs on more than the work.
        </h1>
        <p className="mt-3 text-xl font-medium text-white/90 sm:text-2xl">Keep the administrative side organized.</p>
        <p className="mx-auto mt-4 max-w-2xl text-base text-white/90 sm:text-lg">
          AdFlo helps your business organize documents, manage important records, monitor renewal dates and simplify recurring administrative responsibilities. It works alongside your accounting and payroll software.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-base font-semibold text-[#0b1530] transition-colors hover:bg-white/90"
          >
            Get Started <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <a
            href="#platform"
            className="rounded-lg border border-white/30 px-6 py-3 text-base font-medium transition-colors hover:bg-white/10"
          >
            Explore the Platform
          </a>
        </div>
        <p className="mt-3 text-sm text-white/80">Try AdFlo free for {TRIAL_DAYS} days. No credit card needed.</p>
        <ul className="mt-8 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5" aria-label="What AdFlo covers">
          {FEATURES.map((label) => (
            <li key={label} className="rounded-md border border-white/20 px-2 py-1.5 text-center text-xs font-medium sm:px-3 sm:py-1 sm:text-sm">
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
