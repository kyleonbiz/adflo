import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/billing/trial";


/** Text on the left and the showcase (children) on the right from large screens up; stacked and centred below that. */
export function Hero({ children }: { children?: React.ReactNode }) {
  return (
    <section className="relative text-white" aria-labelledby="hero-title">
      <div className="relative mx-auto grid max-w-[88rem] items-center 2xl:max-w-[100rem] gap-8 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] lg:gap-10 lg:pb-14">
      <div className="relative mx-auto max-w-3xl text-center lg:mx-0 lg:max-w-none lg:text-left">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-6 -inset-y-5 -z-10 bg-[radial-gradient(closest-side,rgba(4,8,38,0.85),rgba(4,8,38,0.6)_65%,transparent)]" />
        <Link href="/early-access" className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/20">
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#0b1530]">New</span>
          Free pre-release sign-up is open <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
        <p className="text-sm font-medium text-white/70">The Administrative Operations Platform for contractors and skilled trades, tailored to your trade</p>
        <h1 id="hero-title" className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl lg:text-4xl xl:text-5xl">
          When the admin falls behind, the work stops.
        </h1>
        <p className="mt-3 text-lg font-medium text-white/90 sm:text-xl">Expired licenses, missing certificates and overdue invoices hold up the work.</p>
        <p className="mx-auto mt-4 hidden max-w-2xl text-lg text-white/90 lg:mx-0 lg:block">
          AdFlo keeps your documents, renewal dates, equipment records and invoices in one place and reminds you when something is due, so admin stops piling up on one person. It works alongside your accounting and payroll software; it does not replace them.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5 sm:mt-7 sm:gap-3 lg:justify-start">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-3 text-sm font-semibold text-[#0b1530] transition-colors hover:bg-white/90 sm:px-6 sm:text-base"
          >
            Get Started <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <a
            href="#platform"
            className="whitespace-nowrap rounded-lg border border-white/30 px-4 py-3 text-sm font-medium transition-colors hover:bg-white/10 sm:px-6 sm:text-base"
          >
            Explore the Platform
          </a>
        </div>
        <p className="mt-3 hidden text-sm text-white/80 lg:block">Try AdFlo free for {TRIAL_DAYS} days. No credit card needed.</p>
      </div>
      {children ? <div className="mx-auto w-full max-w-5xl lg:max-w-none">{children}</div> : null}
      {/* Below large screens the explanation sits under the screenshots, so the screenshots start higher on a phone. */}
      <div className="mx-auto max-w-3xl text-center lg:hidden">
        <p className="text-base text-white/90 sm:text-lg">
          AdFlo keeps your documents, renewal dates, equipment records and invoices in one place and reminds you when something is due, so admin stops piling up on one person. It works alongside your accounting and payroll software; it does not replace them.
        </p>
        <p className="mt-3 text-sm text-white/80">Try AdFlo free for {TRIAL_DAYS} days. No credit card needed.</p>
      </div>
      </div>
    </section>
  );
}
