import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { FunnelBeacon } from "@/components/funnel-beacon";
import { PublicFooter } from "@/components/marketing/public-footer";
import { Brand } from "@/components/brand";
import { AdsTag } from "@/components/marketing/ads-tag";
import { LaunchListForm } from "@/components/marketing/launch-list-form";

export const metadata: Metadata = {
  title: "Join the launch list",
  description: "AdFlo is the Administrative Operations Platform for contractors and property managers. It opens January 15, 2027. Join the launch list for your free trial.",
  alternates: { canonical: "/launch" },
};

const POINTS = [
  "Licenses, insurance certificates and their renewal dates, with reminders before anything expires",
  "Equipment, vehicles and tools, with warranty and service dates",
  "Expenses with their receipts, and the supplies you keep on hand",
  "Documents, forms and signed agreements in one place",
  "Works alongside your accounting, payroll and project software. It does not replace them.",
];

export default function LaunchPage() {
  return (
    <div className="min-h-dvh">
      <FunnelBeacon event="signup_view" />
      <AdsTag />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand wordmark href="/" className="w-28 sm:w-32" />
        <Link href="/login" className="text-sm font-medium text-primary hover:underline">Sign in</Link>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-4 pb-20 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-12">
        {/* The form follows the headline on a phone, so the button is in view without scrolling past the list. */}
        <div className="lg:col-start-1 lg:row-start-1">
          <p className="text-sm font-semibold text-primary">Opens January 15, 2027</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Get your free trial the day AdFlo opens.</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">
            AdFlo is the Administrative Operations Platform for contractors and property managers. It organizes the paperwork and
            administration that keeps a business running, so the owner spends less time on it.
          </p>
          <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">
            Join the list now and we will send your free trial invitation on January 15, 2027, the day AdFlo opens.
          </p>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <LaunchListForm />
        </div>
        <ul className="space-y-2.5 text-foreground/85 lg:col-start-1 lg:row-start-2">
          {POINTS.map((p) => <li key={p} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />{p}</li>)}
        </ul>
      </main>
      <PublicFooter adsChoice />
    </div>
  );
}
