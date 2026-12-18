import type { Metadata } from "next";
import Link from "next/link";
import { renderAppShell } from "@/lib/app-shell";
import { UsagePanel } from "@/components/usage-panel";
import { BillingPanel } from "@/components/billing-panel";
import { PlanLimitsTable } from "@/components/plan-limits";
import { MODULES, moduleHref } from "@/lib/modules/registry";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { IndustryGuide } from "@/components/help/industry-guide";
import { SetupGuide } from "@/components/help/setup-guide";

export const metadata: Metadata = { title: "Help & Training" };
export const dynamic = "force-dynamic";

const TIPS = [
  "Press the + Add button in the menu to create a document, invoice, contact or task from anywhere.",
  "Star a document to protect it: starred documents cannot be deleted until you remove the star.",
  "Deleted documents wait in Trash. Open Trash and choose Empty trash to remove them for good.",
  "Use Send on a document, form or report to email it or copy a link.",
];

export default function HelpRoute() {
  return renderAppShell("/app/help", () => (
    <div className="mx-auto max-w-3xl space-y-6">
<RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Help & Training" }]} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Help &amp; Training</h1>
        <p className="mt-1 text-sm text-muted-foreground">Set up your account, then learn each part of AdFlo with a captioned video and steps. Need a hand? Send us a request below.</p>
      </div>
      <SetupGuide />
      <IndustryGuide />
      <section aria-label="Contact support" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-6 shadow-panel">
        <div>
          <h2 className="text-base font-semibold">Contact support</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ask a question, report a problem or make a request, then follow our replies in one place.</p>
        </div>
        <Link href="/app/support" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">Open support</Link>
      </section>
      <section aria-label="Tips" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">Good to know</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>
      <BillingPanel />
      <UsagePanel />
      <section aria-label="Plans and limits" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">Plans &amp; limits</h2>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">What each AdFlo plan includes. To add seats, use Request more seats under Your usage. For storage or Claude actions, email support@adflo.pro.</p>
        <PlanLimitsTable />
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
