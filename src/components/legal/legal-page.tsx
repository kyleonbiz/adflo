import Link from "next/link";
import { Brand } from "@/components/brand";
import { AgreementText } from "@/components/control/agreement-text";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import type { LegalDocument } from "@/lib/legal/load";

const CONTACT = "support@adflo.pro";
const when = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/** A public legal page: the published text, its version and effective date, and links to the other documents. */
export function LegalPage({ title, doc, current }: { title: string; doc: LegalDocument | null; current: string }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand wordmark className="w-28 sm:w-32" />
        <Link href="/" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">Back to AdFlo</Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {doc ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Version {doc.version} · Effective {when(doc.effectiveOn)}</p>
            <article className="mt-6 text-muted-foreground" aria-label={title}><AgreementText body={doc.body} /></article>
          </>
        ) : (
          <p className="mt-4 leading-relaxed text-muted-foreground" role="status">
            This document is not available to read online right now. Please email <a href={`mailto:${CONTACT}`} className="underline underline-offset-2">{CONTACT}</a> and we will send it to you.
          </p>
        )}
        <nav aria-label="Legal documents" className="mt-12 border-t pt-6">
          <h2 className="text-sm font-semibold">Our other legal documents</h2>
          <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
            {LEGAL_DOCS.filter((d) => d.slug !== current).map((d) => (
              <li key={d.slug}><Link href={d.slug === "terms" ? "/terms" : `/terms/${d.slug}`} className="inline-block py-1 underline underline-offset-2 hover:text-foreground">{d.short}</Link></li>
            ))}
            {current !== "privacy" && <li><Link href="/privacy" className="inline-block py-1 underline underline-offset-2 hover:text-foreground">Privacy Policy</Link></li>}
            <li><Link href="/security" className="inline-block py-1 underline underline-offset-2 hover:text-foreground">Security</Link></li>
          </ul>
        </nav>
      </main>
    </div>
  );
}
