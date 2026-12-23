import { HeroEyebrow, HeroPicture } from "./hero-audience";
import { ArrowRight } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/billing/trial";
import { TrackedLink } from "@/components/marketing/tracked-link";
import { CTA_HREF, CTA_LABEL, LAUNCH_DATE_LABEL } from "@/lib/marketing/launch";


/** Text on the left and the showcase (children) on the right from large screens up; stacked and centred below that. */
export function Hero({ children }: { children?: React.ReactNode }) {
  return (
    <section className="relative text-white" aria-labelledby="hero-title">
      <div className="relative mx-auto grid max-w-[88rem] items-center 2xl:max-w-[100rem] gap-8 px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] lg:gap-10 lg:pb-14">
      <div className="relative mx-auto max-w-3xl text-center lg:mx-0 lg:max-w-none lg:text-left">
        <HeroPicture />
        <HeroEyebrow />
        <h1 id="hero-title" className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl lg:text-4xl xl:text-5xl">
          The Administrative Operations Platform
        </h1>
        <p className="mt-3 text-lg font-medium text-white/90 sm:text-xl">A centralized environment for managing the records, responsibilities and administrative processes behind your business.</p>
        <p className="mx-auto mt-4 hidden max-w-2xl text-lg text-white/90 lg:mx-0 lg:block">
          AdFlo brings together business documents, licenses, permits, equipment records, expenses and supplies, workforce credentials and administrative information. It works alongside your accounting and payroll software; it does not replace them.
        </p>
        <div className="mt-5 flex flex-col items-stretch gap-2.5 sm:mt-7 sm:flex-row sm:items-center sm:justify-center sm:gap-3 lg:justify-start">
          <TrackedLink
            event="cta_hero"
            href={CTA_HREF}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-white px-4 py-3 text-sm font-medium text-[#0b1530] transition-colors hover:bg-white/90 sm:px-6 sm:text-base"
          >
            {CTA_LABEL} <ArrowRight className="size-4" aria-hidden="true" />
          </TrackedLink>
          <TrackedLink
            event="cta_demo"
            href="#live-demo"
            className="whitespace-nowrap rounded-lg border border-white/30 px-4 py-3 text-center text-sm font-medium transition-colors hover:bg-white/10 sm:px-6 sm:text-base"
          >
            Watch the demo
          </TrackedLink>
        </div>
        <p className="mt-3 hidden text-sm text-white/80 lg:block">Free for {TRIAL_DAYS} days. No credit card needed. AdFlo opens {LAUNCH_DATE_LABEL}.</p>
      </div>
      {children ? <div className="mx-auto w-full max-w-5xl lg:max-w-none">{children}</div> : null}
      {/* Below large screens the explanation sits under the screenshots, so the screenshots start higher on a phone. */}
      <div className="mx-auto max-w-3xl text-center lg:hidden">
        <p className="text-base text-white/90 sm:text-lg">
          AdFlo brings together business documents, licenses, permits, equipment records, expenses and supplies, workforce credentials and administrative information. It works alongside your accounting and payroll software; it does not replace them.
        </p>
        <p className="mt-3 text-sm text-white/80">Free for {TRIAL_DAYS} days. No credit card needed. AdFlo opens {LAUNCH_DATE_LABEL}.</p>
      </div>
      </div>
    </section>
  );
}
