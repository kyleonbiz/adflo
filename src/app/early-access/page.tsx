import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { EarlyAccessForm } from "@/components/marketing/early-access-form";

export const metadata: Metadata = {
  title: "Free pre-release sign-up",
  description: "Sign up free for the AdFlo pre-release. AdFlo is the Administrative Operations Platform for contractors and property managers.",
};

const GET = [
  "Free access during the pre-release",
  "Early look at new features as they are built",
  "A say in what we build next",
  "Records for licenses, insurance, vendors, forms, invoices and equipment in one place",
];

export default function EarlyAccessPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" aria-label="AdFlo home"><Brand wordmark className="w-28 sm:w-32" /></Link>
        <Link href="/login" className="text-sm font-medium text-primary hover:underline">Sign in</Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-6 sm:px-6">
        <p className="text-sm font-semibold text-primary">Free pre-release</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Be among the first to organize your administrative side with AdFlo.</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
          AdFlo is the Administrative Operations Platform for contractors and property managers. It sits alongside your accounting,
          payroll and project software and organizes the paperwork those tools do not specialize in. Sign up free and we will invite
          you as pre-release access opens.
        </p>
        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_minmax(0,24rem)] lg:items-start">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">What you get</h2>
            <ul className="mt-4 space-y-2.5 text-foreground/85">
              {GET.map((p) => <li key={p} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />{p}</li>)}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground">
              Want to try it right now? <Link href="/signup" className="font-medium text-primary hover:underline">Start a free trial</Link>.
            </p>
          </div>
          <EarlyAccessForm />
        </div>
      </main>
    </div>
  );
}
