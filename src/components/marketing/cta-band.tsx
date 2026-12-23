import { TrackedLink } from "@/components/marketing/tracked-link";
import type { ButtonEvent } from "@/lib/funnel/events";
import { ArrowRight } from "lucide-react";
import { CTA_HREF, CTA_LABEL, LAUNCH_DATE_LABEL } from "@/lib/marketing/launch";
import { TRIAL_DAYS } from "@/lib/billing/trial";

interface Props {
  title: string;
  text: string;
  /** Defaults to the main call to action. */
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
  /** The quiet line under the buttons. Defaults to the trial terms. */
  note?: string | null;
  /** The counter for the main button. */
  event?: ButtonEvent;
}

/** A confident mid-page call to action: one outcome, one main button, one softer way forward. No pleading, no countdowns. */
export function CtaBand({ title, text, primary = { label: CTA_LABEL, href: CTA_HREF }, secondary, note, event = "cta_band" }: Props) {
  const fine = note === undefined ? `Free for ${TRIAL_DAYS} days. No credit card. AdFlo opens ${LAUNCH_DATE_LABEL}.` : note;
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-14 sm:px-8 sm:pb-20" aria-label={title}>
      <div className="flex flex-col gap-6 rounded-2xl bg-[#0b1530] px-6 py-8 text-white sm:px-10 sm:py-10 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{title}</h2>
          <p className="mt-2 text-white/80">{text}</p>
        </div>
        <div className="shrink-0">
          <div className="flex flex-col gap-3 sm:flex-row">
            <TrackedLink event={event} href={primary.href} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-white px-6 py-3 font-medium text-[#0b1530] transition-colors hover:bg-white/90">
              {primary.label} <ArrowRight className="size-4" aria-hidden="true" />
            </TrackedLink>
            {secondary ? (
              <a href={secondary.href} className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-white/30 px-6 py-3 font-medium transition-colors hover:bg-white/10">{secondary.label}</a>
            ) : null}
          </div>
          {fine ? <p className="mt-3 text-sm text-white/70">{fine}</p> : null}
        </div>
      </div>
    </section>
  );
}
