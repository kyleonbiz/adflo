import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { CANONICAL_ORIGIN } from "@/lib/site-url";

const PATH = "/administrative-software-for-contractors";
const DESCRIPTION =
  "Administrative software for contractors. Licenses, insurance renewals, equipment, forms and records in one place, beside your accounting software.";

export const metadata: Metadata = {
  title: "Administrative software for contractors",
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { url: `${CANONICAL_ORIGIN}${PATH}`, description: DESCRIPTION },
};

const KEEPS = [
  "Licenses and insurance certificates, with their renewal dates and reminders before anything expires",
  "Equipment, vehicles and tools, with warranty and service dates",
  "Expenses with their receipts, and the supplies you keep on hand",
  "Documents, forms and signed agreements, in one place",
  "Documents every vendor and subcontractor owes, and when each one expires",
  "Recurring administrative tasks, with reminders so nothing is missed",
];

const FAQ = [
  {
    q: "Is AdFlo accounting software?",
    a: "No. AdFlo sits beside your accounting, payroll and project software and organizes the paperwork those tools do not specialize in. It does not replace them.",
  },
  {
    q: "What does AdFlo remind me about?",
    a: "Renewal dates for licenses and insurance, expiry dates for vendor and subcontractor documents, and the recurring tasks you set up. Reminders go out ahead of each date.",
  },
  {
    q: "Does AdFlo guarantee compliance?",
    a: "No. AdFlo helps you keep records organized and stay aware of important dates. Your licensing and insurance obligations remain yours to meet.",
  },
  {
    q: "When can I start?",
    a: "AdFlo opens on January 15, 2027. Join the launch list now and we will send your free trial invitation that day.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

const h2 = "mt-14 text-2xl font-semibold tracking-tight";

export default function AdministrativeSoftwareForContractorsPage() {
  return (
    <div className="min-h-dvh">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }} />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand wordmark href="/" className="w-28 sm:w-32" />
        <Link href="/launch" className="text-sm font-medium text-primary hover:underline">Start free trial</Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-6 sm:px-6">
        <p className="text-sm font-semibold text-primary">For contractors and skilled trades</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Administrative software for contractors.</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
          AdFlo is the Administrative Operations Platform for contractors. It keeps licenses, insurance certificates, equipment,
          forms and signed agreements organized in one place, and reminds you before dates come due. It works beside the accounting,
          payroll and project software you already use, so the paperwork and administration get handled without another system
          to replace.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <Link href="/launch">Join the launch list</Link>
          </Button>
          <span className="text-sm text-muted-foreground">AdFlo opens January 15, 2027.</span>
        </div>

        <h2 className={h2}>What AdFlo keeps organized</h2>
        <ul className="mt-4 grid gap-x-8 gap-y-2.5 text-foreground/85 sm:grid-cols-2">
          {KEEPS.map((k) => (
            <li key={k} className="flex gap-2.5">
              <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
              {k}
            </li>
          ))}
        </ul>

        <h2 className={h2}>Where it fits</h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">
          AdFlo is not accounting, bookkeeping or payroll software, not a project management tool, and not a CRM. Keep using
          the systems you already have. AdFlo covers the administrative work they do not specialize in: the records, the renewal
          dates, the equipment and the documents that keep a contracting business running. It helps you stay organized and aware
          of important dates. It does not guarantee compliance.
        </p>

        <h2 className={h2}>Frequently asked questions</h2>
        <dl className="mt-4 divide-y">
          {FAQ.map((f) => (
            <div key={f.q} className="py-5">
              <dt className="font-semibold">{f.q}</dt>
              <dd className="mt-2 leading-relaxed text-muted-foreground">{f.a}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-14 rounded-2xl border bg-card p-6 shadow-panel">
          <h2 className="text-xl font-semibold tracking-tight">Get your free trial the day AdFlo opens.</h2>
          <p className="mt-2 text-muted-foreground">Join the launch list and we will send your invitation on January 15, 2027.</p>
          <Button asChild className="mt-4">
            <Link href="/launch">Join the launch list</Link>
          </Button>
        </div>

        <nav aria-label="More from AdFlo" className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground hover:underline">Home</Link>
          <Link href="/partners" className="hover:text-foreground hover:underline">Partners</Link>
          <Link href="/security" className="hover:text-foreground hover:underline">Security</Link>
          <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
          <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
        </nav>
      </main>
    </div>
  );
}
