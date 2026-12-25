import type { Metadata } from "next";
import Link from "next/link";
import { renderAppShell } from "@/lib/app-shell";
import { MODULES, moduleHref } from "@/lib/modules/registry";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { IndustryGuide } from "@/components/help/industry-guide";
import { SetupGuide } from "@/components/help/setup-guide";

export const metadata: Metadata = { title: "Help" };
export const dynamic = "force-dynamic";

const TIPS = [
  "Looking for something? Type in the Search AdFlo box at the top of any page.",
  "Click the star on an important document. A starred document cannot be deleted until you take the star off.",
  "Deleted documents go to Trash first, like the recycle bin on a computer. Click Empty trash to remove them for good.",
  "Click Send on a document, form or report to email it to someone or copy a link to it.",
];

export default function HelpRoute() {
  return renderAppShell("/app/help", () => (
    <div className="mx-auto max-w-3xl space-y-6">
<RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Help" }]} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Help</h1>
        <p className="mt-1 text-sm text-muted-foreground">Easy guides for every part of AdFlo. Each one has a short video and simple steps. Stuck? Send us a message and a real person will help.</p>
      </div>
      <SetupGuide />
      <IndustryGuide />
      <section aria-label="Contact support" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-6 shadow-panel">
        <div>
          <h2 className="text-base font-semibold">Contact support</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ask a question, tell us about a problem or ask for something new. Our answers show up in one place.</p>
        </div>
        <Link href="/app/support" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">Open support</Link>
      </section>
      <section aria-label="Tips" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">Good to know</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <section aria-label="Billing" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-6 shadow-panel">
        <div>
          <h2 className="text-base font-semibold">Billing</h2>
          <p className="mt-1 text-sm text-muted-foreground">See your plan, what you have used this month and what your plan includes.</p>
        </div>
        <Link href="/app/billing" className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">Open billing</Link>
      </section>
      <section aria-label="Modules" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">What each service does</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {MODULES.filter((m) => !m.hidden).map((m) => {
            const href = moduleHref(m, "/app");
            return (
              <li key={m.id}>
                {href ? <Link href={href} className="font-medium text-primary hover:underline">{m.name}</Link> : <span className="font-medium">{m.name}</span>}
                <p className="text-muted-foreground">{m.summary}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  ));
}
