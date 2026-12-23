"use client";

import Image from "next/image";
import { TrackedLink } from "@/components/marketing/tracked-link";
import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CTA_LABEL } from "@/lib/marketing/launch";

const CONTRACTOR_STEPS = [
  { file: "licenses", title: "Stay ahead of renewals", text: "Licenses, insurance and certificates are listed with expiry dates. Reminders and renewal tasks are created for you." },
  { file: "search", title: "Find anything in one search", text: "Type “expiring” and see everything ending soon across licenses, vendors and equipment." },
  { file: "equipment", title: "Track tools, vehicles and keys", text: "Each piece of equipment has its own record, with service dates flagged before they are missed. Open one for every service, repair, move and hand-over, and what upkeep has cost." },
  { file: "routines", title: "Repeat the chores on their own", text: "A monthly document review, an annual license check and a quarterly equipment check, added in one click and repeating on their own." },
  { file: "dashboard", title: "See what needs attention", text: "The Dashboard shows what AdFlo is holding and what needs attention first, with days left: a lapsed city license, a subcontractor with an expired insurance certificate, records still missing." },
  { file: "invoices", title: "Keep invoices in view", text: "See what is open, overdue and paid, with reminders. AdFlo sits alongside your accounting software and does not replace it." },
] as const;

const PROPERTY_STEPS = [
  { file: "pm-licenses", title: "Stay ahead of renewals", text: "Rental registrations, inspections, insurance and licenses are listed with expiry dates. Reminders and renewal tasks are created for you." },
  { file: "pm-search", title: "Find anything in one search", text: "Type “expiring” and see everything ending soon across licenses, vendors and equipment." },
  { file: "pm-equipment", title: "Track appliances, HVAC units and keys", text: "Each appliance, HVAC unit, key set and vehicle has its own record, with service, warranty and inspection dates flagged before they are missed. Open one for every service, repair and hand-over." },
  { file: "pm-routines", title: "Repeat the chores on their own", text: "Annual unit inspections, equipment checks and document reviews, added in one click and repeating on their own, next to each property's turnover tasks." },
  { file: "pm-dashboard", title: "See what needs attention", text: "The Dashboard shows what AdFlo is holding and what needs attention first, with days left: a lapsed rental registration, a vendor with an expired insurance certificate, a boiler service that is overdue." },
  { file: "pm-invoices", title: "Keep invoices in view", text: "See management and placement fees that are open, overdue and paid, with reminders. AdFlo sits alongside your accounting and property management software and does not replace them." },
] as const;

const AUDIENCES = [
  { id: "contractors", label: "Contractors", steps: CONTRACTOR_STEPS },
  { id: "property", label: "Property managers", steps: PROPERTY_STEPS },
] as const;

/** A self-paced tour of key workflows, using the real screens with sample data. No sign-up or meeting needed. */
export function ProductTour() {
  const [i, setI] = useState(0);
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]["id"]>("contractors");
  const STEPS = AUDIENCES.find((a) => a.id === audience)!.steps;
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <section id="tour" className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-14 sm:px-8 sm:pb-20" aria-labelledby="tour-title">
      <p className="text-sm font-semibold text-primary">Take the tour</p>
      <h2 id="tour-title" className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Explore AdFlo at your own pace</h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">Six screens from the app, with sample data, for contractors and for property managers. No account needed.</p>
      <div role="group" aria-label="Show the tour for" className="mt-5 flex flex-wrap gap-2">
        {AUDIENCES.map((a) => (
          <button key={a.id} type="button" aria-pressed={a.id === audience} onClick={() => { setAudience(a.id); setI(0); }}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${a.id === audience ? "border-primary bg-primary text-white" : "bg-white hover:border-brand-blue/40"}`}>
            {a.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Product tour" className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className="flex flex-col gap-4">
          <ol className="grid gap-2" aria-label="Tour steps">
            {STEPS.map((s, n) => (
              <li key={s.file}>
                <button type="button" onClick={() => setI(n)} aria-current={n === i ? "step" : undefined}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${n === i ? "border-primary bg-primary/5 font-semibold" : "bg-white hover:border-brand-blue/40"}`}>
                  <span className="text-muted-foreground">{n + 1}.</span> {s.title}
                </button>
              </li>
            ))}
          </ol>
          <div className="rounded-xl border bg-white p-4 shadow-sm" aria-live="polite">
            <p className="font-semibold">{step.title}</p>
            <p className="mt-1 text-sm text-foreground/80">{step.text}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setI(i - 1)} disabled={i === 0} className="inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-2 text-sm font-medium disabled:opacity-40">
              <ArrowLeft className="size-4" aria-hidden="true" />Back
            </button>
            {last ? (
              <TrackedLink event="cta_tour" href="/launch" className="inline-flex flex-1 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">{CTA_LABEL}</TrackedLink>
            ) : (
              <button type="button" onClick={() => setI(i + 1)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">
                Next<ArrowRight className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div>
          <a href={`/screenshots/${step.file}.png`} target="_blank" rel="noopener" aria-label={`Open the ${step.title} screenshot full size`} className="hidden md:block">
            <Image key={step.file} src={`/screenshots/${step.file}.png`} alt={`The ${step.title} screen in AdFlo, with sample data`} width={1440} height={900} sizes="(min-width: 1024px) 800px, 100vw" className="w-full rounded-lg border shadow-sm" />
          </a>
          <Image key={`${step.file}-phone`} src={`/screenshots/${step.file}-phone.png`} alt={`The ${step.title} screen in AdFlo on a phone, with sample data`} width={780} height={1520} sizes="320px" className="mx-auto w-full max-w-[20rem] rounded-lg border shadow-sm md:hidden" />
        </div>
      </div>
    </section>
  );
}
