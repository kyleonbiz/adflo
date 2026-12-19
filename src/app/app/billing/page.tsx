import type { Metadata } from "next";
import { renderAppShell } from "@/lib/app-shell";
import { UsagePanel } from "@/components/usage-panel";
import { BillingPanel } from "@/components/billing-panel";
import { PlanLimitsTable } from "@/components/plan-limits";
import { RecordBreadcrumb } from "@/components/records/record-layout";

export const metadata: Metadata = { title: "Billing" };
export const dynamic = "force-dynamic";

export default function BillingRoute() {
  return renderAppShell("/app/billing", () => (
    <div className="mx-auto max-w-3xl space-y-6">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Billing" }]} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your subscription, what you have used this month, and what the plan includes.</p>
      </div>
      <BillingPanel />
      <UsagePanel />
      <section aria-label="Plans and limits" className="rounded-2xl border bg-card p-6 shadow-panel">
        <h2 className="text-base font-semibold">Plans &amp; limits</h2>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">What each AdFlo plan includes. To add seats, use Request more seats under Your usage. For storage or Claude actions, email support@adflo.pro.</p>
        <PlanLimitsTable />
      </section>
    </div>
  ));
}
