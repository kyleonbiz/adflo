"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowDown, BellOff, CheckCircle2, Clock, Info, ListPlus, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AdminHealth } from "@/components/modules/admin-health";
import { DonutChart, MoneyChart, ProgressRing, UpcomingChart, WorkloadChart } from "@/components/modules/dashboard-charts";
import { SampleDataBanner } from "@/components/modules/sample-data";
import { TodayTodos } from "@/components/modules/today-todos";
import { useToday } from "@/components/modules/use-today";
import { useRecordsLoading } from "@/lib/records/storage";
import { Badge } from "@/components/ui/badge";
import { onTabKeyDown } from "@/components/ui/tab-keys";
import { Button } from "@/components/ui/button";
import { formatDayLong } from "@/lib/dates";
import { formatMoney } from "@/lib/invoices/logic";
import type { Area, AttentionItem, CredentialsPanel, DashboardData, InvoicesPanel, Kpi, LicensesPanel, MoneyPanel, VendorsPanel, Severity, WarrantiesPanel } from "@/lib/dashboard/logic";
import { isSnoozed, pruneSnoozed, snooze } from "@/lib/dashboard/snooze";
import { saveSnoozed, useSnoozed } from "@/lib/dashboard/storage";
import { buildDashboard } from "@/lib/dashboard/logic";
import { buildHealth, type Health } from "@/lib/dashboard/health";
import { useDocumentCount } from "@/lib/dashboard/health-documents";
import { useDashboardSources } from "@/lib/records/sources";
import { useSetupConfig } from "@/lib/setup/storage";
import { clearReminder, reminderItems } from "@/lib/reminders/logic";
import { saveReminders, useReminders } from "@/lib/reminders/storage";
import { addTodo, newTodoId, hasOpenTodo, pruneTodos, todaysTodos } from "@/lib/todos/logic";
import { saveTodos, useTodos } from "@/lib/todos/storage";
import { cn } from "@/lib/utils";
import { areaLabel } from "@/lib/modules/area-label";

const SEVERITY_ICON: Record<Severity, { Icon: LucideIcon; tone: string }> = {
  critical: { Icon: AlertTriangle, tone: "text-red-600" },
  warning: { Icon: Clock, tone: "text-amber-600" },
  info: { Icon: Info, tone: "text-brand-blue" },
};
const AREAS: Area[] = ["Invoices", "Licenses", "Vendors", "Equipment", "Expenses", "Supplies", "Warranties", "Tasks"];
const SHOWN = 5;

function Attention({ items, today }: { items: AttentionItem[]; today: string }) {
  const snoozed = useSnoozed();
  const todos = useTodos();
  const [area, setArea] = useState<"all" | Area>("all");
  const [all, setAll] = useState(false);

  const reminders = useReminders();
  const everything = [...reminderItems(reminders, today), ...items];
  const live = everything.filter((i) => !isSnoozed(snoozed, i.id, today));
  const hidden = everything.length - live.length;
  const counts = (a: Area) => live.filter((i) => i.area === a).length;
  const filtered = area === "all" ? live : live.filter((i) => i.area === area);
  const shown = all ? filtered : filtered.slice(0, SHOWN);

  const doSnooze = (id: string, days = 1) => saveSnoozed(snooze(pruneSnoozed(snoozed, today), id, today, days));
  const addToToday = (i: AttentionItem) => saveTodos(pruneTodos(addTodo(todos, i.text, today, newTodoId(), { href: i.href, area: i.area }), today));

  return (
    <section aria-labelledby="attention-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="attention">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="attention-heading" className="text-base font-semibold">Needs your attention</h2>
        {live.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by area">
            {(["all", ...AREAS] as const).filter((a) => a === "all" || counts(a) > 0).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={area === a}
                onClick={() => { setArea(a); setAll(false); }}
                className={cn("min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", area === a ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}
              >
                {a === "all" ? `All (${live.length})` : `${areaLabel(a)} (${counts(a)})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {live.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">You are all caught up.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {shown.map((it) => (
            <li key={it.id} data-testid="attention-item" className="flex items-center gap-2 py-2">
              <Link href={it.href} className="flex min-w-0 flex-1 items-center gap-3 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border bg-card shadow-panel", SEVERITY_ICON[it.severity].tone)}>
                  {(() => { const { Icon } = SEVERITY_ICON[it.severity]; return <Icon className="size-5" aria-hidden />; })()}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block truncate font-medium">{it.text}</span>
                  <span className="block truncate text-xs text-muted-foreground">{areaLabel(it.area)} · {it.label}</span>
                </span>
              </Link>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={`Add to today: ${it.text}`} title="Add to today" disabled={hasOpenTodo(todos, it.text, today)} onClick={() => addToToday(it)}><ListPlus /></Button>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={it.id.startsWith("rem-") ? `Clear reminder: ${it.text}` : `Snooze until tomorrow: ${it.text}`} title={it.id.startsWith("rem-") ? "Clear reminder" : "Snooze until tomorrow"} onClick={() => (it.id.startsWith("rem-") ? saveReminders(clearReminder(reminders, it.id)) : doSnooze(it.id))}><BellOff /></Button>
              {!it.id.startsWith("rem-") && <Button type="button" size="icon-sm" variant="ghost" aria-label={`Snooze for a week: ${it.text}`} title="Snooze for a week" onClick={() => doSnooze(it.id, 7)}><Clock /></Button>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {filtered.length > SHOWN && (
          <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="py-2 -my-2 font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {all ? "Show fewer" : `View all (${filtered.length})`}
          </button>
        )}
        {hidden > 0 && (
          <span className="text-muted-foreground">
            {hidden} snoozed ·{" "}
            <button type="button" onClick={() => saveSnoozed({})} className="py-2 -my-2 font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Restore</button>
          </span>
        )}
      </div>
    </section>
  );
}

const NOTE = {
  good: { Icon: CheckCircle2, tone: "text-emerald-700" },
  warn: { Icon: Clock, tone: "text-amber-600" },
  bad: { Icon: ArrowDown, tone: "text-red-600" },
} as const;

function KpiCard({ kpi }: { kpi: Kpi }) {
  const { Icon: NoteIcon, tone } = NOTE[kpi.note.tone];
  return (
    <Link href={kpi.href} className="flex min-h-32 flex-col justify-between rounded-2xl border bg-card p-5 shadow-panel outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring">
      <div>
        <p className="text-3xl font-semibold tabular-nums">{kpi.value}</p>
        <p className="text-sm text-muted-foreground">{kpi.label}</p>
      </div>
      <p className={cn("mt-3 flex items-center gap-1.5 text-sm font-medium", tone)}><NoteIcon className="size-4" aria-hidden /> {kpi.note.text}</p>
    </Link>
  );
}

const STATUS = {
  checking: { text: "Checking your records", dot: "bg-slate-300", line: "One moment." },
  clear: { text: "All clear", dot: "bg-emerald-500", line: "Nothing is late or due soon." },
  watch: { text: "Worth a look", dot: "bg-amber-400", line: "A few things are coming due." },
  attention: { text: "Needs attention", dot: "bg-red-500", line: "Something is overdue." },
} as const;

/** How much of today's list is done, next to the overall state of the back office. */
function ProgressCard({ today, status }: { today: string; status: keyof typeof STATUS }) {
  const list = todaysTodos(useTodos(), today);
  const done = list.filter((t) => t.done).length;
  const pct = list.length === 0 ? 0 : Math.round((done / list.length) * 100);
  const s = STATUS[status];
  return (
    <section aria-labelledby="progress-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="progress">
      <h2 id="progress-heading" className="text-base font-semibold">Today&apos;s progress</h2>
      <div className="mt-2 flex items-center justify-around gap-3">
        <ProgressRing percent={pct} label="Today's to-dos done" />
        <div className="text-sm">
          <p className="text-muted-foreground">{list.length === 0 ? "No to-dos for today" : `${done} of ${list.length} to-dos done`}</p>
          <p className="mt-3 text-muted-foreground">Status</p>
          <p className="flex items-center gap-2 font-medium"><span className={cn("size-2 rounded-full", s.dot)} aria-hidden /> {s.text}</p>
          <p className="mt-1 max-w-48 text-xs text-muted-foreground">{s.line}</p>
        </div>
      </div>
    </section>
  );
}

const INVOICE_COLOR: Record<InvoicesPanel["states"][number]["id"], string> = {
  draft: "#94a3b8", upcoming: "#0ea5e9", due_soon: "#f59e0b", due_today: "#f97316", overdue: "#dc2626", paid: "#16a34a",
};

/** Invoices by status: a donut and a tile for each status, each linking to the invoices. */
function InvoicesOverview({ panel }: { panel: InvoicesPanel }) {
  return (
    <section aria-labelledby="inv-overview-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="invoices-overview">
      <div className="flex items-center justify-between gap-3">
        <h2 id="inv-overview-heading" className="text-base font-semibold">Invoices</h2>
        <Link href="/app/invoices" className="text-sm text-primary hover:underline">Open invoices</Link>
      </div>
      {panel.total === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No invoices yet. Create one and its status shows here.</p>
      ) : (
        <div className="mt-3 grid items-center gap-5 md:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-3">
            <DonutChart total={panel.total} label="Invoices by status" slices={panel.states.map((s) => ({ label: s.label, value: s.count, color: INVOICE_COLOR[s.id] }))} />
            <ul className="flex max-w-60 flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {panel.states.map((s) => <li key={s.id} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: INVOICE_COLOR[s.id] }} aria-hidden />{s.label}</li>)}
            </ul>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-1 2xl:grid-cols-2">
            {panel.states.map((s) => (
              <Link key={s.id} href="/app/invoices" className="rounded-lg border border-l-4 bg-card px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring" style={{ borderLeftColor: INVOICE_COLOR[s.id] }}>
                <span className="text-2xl font-medium tabular-nums text-primary">{s.count}</span>
                <span className="ml-2 text-sm whitespace-nowrap">{s.label}</span>
                {s.count > 0 && <span className="block text-xs text-muted-foreground">{formatMoney(s.cents)}</span>}
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** How ready the vendors' paperwork is, in the three shares that matter. */
function VendorReadiness({ panel }: { panel: VendorsPanel }) {
  const cells = [
    { id: "ready", pct: panel.paperworkReady, label: "Paperwork ready", note: "Every required document in and current", tone: "text-emerald-700", bg: "bg-emerald-50 dark:bg-emerald-950/30", bar: "bg-emerald-500" },
    { id: "attention", pct: panel.needAttention, label: "Documents expiring or expired", note: `${panel.needAttentionCount} ${panel.needAttentionCount === 1 ? "vendor" : "vendors"}`, tone: "text-amber-700", bg: "bg-amber-50 dark:bg-amber-950/30", bar: "bg-amber-500" },
    { id: "missing", pct: panel.missingDocs, label: "Required documents missing", note: `${panel.missingCount} ${panel.missingCount === 1 ? "vendor" : "vendors"}`, tone: "text-red-700", bg: "bg-red-50 dark:bg-red-950/30", bar: "bg-red-500" },
  ];
  return (
    <section aria-labelledby="vendor-ready-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="vendor-readiness">
      <div className="flex items-center justify-between gap-3">
        <h2 id="vendor-ready-heading" className="text-base font-semibold">Vendor paperwork</h2>
        <Link href="/app/vendors" className="text-sm text-primary hover:underline">Open vendors</Link>
      </div>
      {panel.active === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{panel.total === 0 ? "No vendors yet. Add a vendor and AdFlo tracks its W-9, insurance and contract." : `${panel.onboarding} ${panel.onboarding === 1 ? "vendor is" : "vendors are"} still onboarding. Readiness shows once a vendor is active.`}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Across {panel.active} active {panel.active === 1 ? "vendor" : "vendors"}{panel.onboarding > 0 ? `, ${panel.onboarding} still onboarding` : ""}.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {cells.map((c) => (
              <Link key={c.id} href="/app/vendors" className={cn("flex flex-col overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring", c.bg)}>
                <span className="px-4 pt-3">
                  <span className={cn("block text-3xl font-medium tabular-nums", c.tone)}>{c.pct}%</span>
                  <span className="block text-sm font-medium">{c.label}</span>
                  <span className="block pb-3 text-xs text-muted-foreground">{c.note}</span>
                </span>
                <span className={cn("mt-auto h-1", c.bar)} aria-hidden />
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/** Money in and out over the last six months, as a chart or a table. */
function MoneyOverview({ panel }: { panel: MoneyPanel }) {
  const [view, setView] = useState<"graph" | "table">("graph");
  const tiles = [
    { label: "Income, last 6 months", value: panel.incomeCents, href: "/app/invoices" },
    { label: "Expenses, last 6 months", value: panel.expenseCents, href: "/app/expenses" },
    { label: "Still owed to you", value: panel.outstandingCents, href: "/app/invoices" },
  ];
  const empty = panel.incomeCents === 0 && panel.expenseCents === 0;
  return (
    <section aria-labelledby="money-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="money-overview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="money-heading" className="text-base font-semibold">Money in and out</h2>
        <div role="group" aria-label="Show as" className="flex overflow-hidden rounded-md border text-xs font-medium">
          {(["graph", "table"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring", view === v ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>{v === "graph" ? "Graph" : "Table"}</button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Invoices count in the month they were paid and expenses in the month they were spent. For your accountant&apos;s books, use your accounting software.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="block rounded-lg border border-l-4 border-l-sky-500 bg-card px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring">
            <span className="block text-2xl font-medium tabular-nums text-primary">{formatMoney(t.value)}</span>
            <span className="block text-sm text-muted-foreground">{t.label}</span>
          </Link>
        ))}
      </div>
      {view === "graph" ? (
        <div className="mt-4">
          <p className="mb-1 flex justify-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-sky-500" aria-hidden /> Income</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-red-600" aria-hidden /> Expense</span>
          </p>
          <MoneyChart months={panel.months} />
          {empty && <p className="text-center text-sm text-muted-foreground">Nothing paid or spent in the last six months yet.</p>}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 font-medium">Month</th><th className="py-2 text-right font-medium">Income</th><th className="py-2 text-right font-medium">Expense</th><th className="py-2 text-right font-medium">Net</th></tr></thead>
            <tbody className="divide-y">
              {panel.months.map((m) => (
                <tr key={m.month}><td className="py-2">{m.label}</td><td className="py-2 text-right tabular-nums">{formatMoney(m.incomeCents)}</td><td className="py-2 text-right tabular-nums">{formatMoney(m.expenseCents)}</td><td className={cn("py-2 text-right tabular-nums", m.incomeCents < m.expenseCents && "text-red-600")}>{formatMoney(m.incomeCents - m.expenseCents)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type DashboardTab = "overview" | "licenses" | "warranties" | "credentials";
const DASHBOARD_TABS: readonly (readonly [DashboardTab, string])[] = [["overview", "Overview"], ["licenses", "Licenses & Renewals"], ["warranties", "Warranties"], ["credentials", "Credentials"]];

const LICENSE_STATE = {
  active: { label: "Active", variant: "success" },
  renewal_window: { label: "Renewal open", variant: "default" },
  expiring: { label: "Expiring soon", variant: "warning" },
  expired: { label: "Expired", variant: "danger" },
} as const;

/** The dashboard's Licenses & Renewals tab: where each license stands and which ones need action next. */
function WarrantiesSection({ panel }: { panel: WarrantiesPanel }) {
  return (
    <section aria-labelledby="warranties-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="warranties-panel">
      <div className="flex items-center justify-between gap-3">
        <h2 id="warranties-heading" className="text-base font-semibold">Warranties</h2>
        <Link href="/app?q=warranty" className="text-sm text-primary hover:underline">Open warranty documents</Link>
      </div>
      {panel.next.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{panel.total === 0 ? "No warranties tracked yet. Add a warranty end date to a piece of equipment, and file the paperwork in the Warranties folder in E-Files." : "No warranties are ending."}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">{panel.endingSoon > 0 ? `${panel.endingSoon} ending within 60 days` : "None ending within 60 days"}</p>
          <ul className="mt-2 divide-y">
            {panel.next.map((w) => (
              <li key={w.id} data-testid="warranty-next" className="flex items-center gap-3 py-2.5">
                <Link href={w.href} className="min-w-0 flex-1 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="block truncate text-sm font-medium">{w.name}</span>
                  <span className="block text-xs text-muted-foreground">{w.source} · ends {formatDayLong(w.endsOn)}, in {w.daysLeft} {w.daysLeft === 1 ? "day" : "days"}</span>
                </Link>
                <Badge variant={w.daysLeft <= 30 ? "warning" : "default"} className="shrink-0">{w.daysLeft <= 30 ? "Ending soon" : "Active"}</Badge>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function LicensesTab({ panel }: { panel: LicensesPanel }) {
  if (panel.total === 0) {
    return (
      <section aria-label="Licenses & Renewals" className="rounded-2xl border bg-card p-6 shadow-panel" data-testid="licenses-tab">
        <h2 className="text-lg font-semibold">No licenses tracked yet</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">Add your licenses, permits and insurance to see here what is current, what is about to expire and what is overdue.</p>
        <Button asChild className="mt-4"><Link href="/app/licenses">Start from a template</Link></Button>
      </section>
    );
  }
  const stats: { label: string; value: number; tone: string }[] = [
    { label: "Active", value: panel.active, tone: "text-emerald-700" },
    { label: "Renewal open", value: panel.renewalOpen, tone: "text-primary" },
    { label: "Expiring soon", value: panel.expiringSoon, tone: "text-amber-600" },
    { label: "Expired", value: panel.expired, tone: "text-red-600" },
  ];
  return (
    <section aria-label="Licenses & Renewals" className="space-y-5" data-testid="licenses-tab">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href="/app/licenses" className="rounded-xl border bg-card p-4 shadow-panel outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className={cn("mt-1 text-3xl font-semibold tabular-nums", s.tone)}>{s.value}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <section aria-labelledby="next-heading" className="rounded-2xl border bg-card p-5 shadow-panel">
          <h2 id="next-heading" className="text-base font-semibold">Expiring next</h2>
          <ul className="mt-2 divide-y">
            {panel.next.map((l) => (
              <li key={l.id} data-testid="license-next" className="flex items-center gap-3 py-2.5">
                <Link href="/app/licenses" className="min-w-0 flex-1 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="block truncate text-sm font-medium">{l.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {l.daysLeft < 0 ? `Expired ${formatDayLong(l.expiresOn)}` : `Expires ${formatDayLong(l.expiresOn)}, in ${l.daysLeft} ${l.daysLeft === 1 ? "day" : "days"}`}
                  </span>
                </Link>
                <Badge variant={LICENSE_STATE[l.status].variant} className="shrink-0">{LICENSE_STATE[l.status].label}</Badge>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="standing-heading" className="rounded-2xl border bg-card p-5 shadow-panel">
          <h2 id="standing-heading" className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="size-4 text-emerald-700" aria-hidden /> Good standing</h2>
          <p className="mt-2 text-3xl font-semibold tabular-nums" data-testid="licenses-standing">{panel.inGoodStanding}%</p>
          <p className="mt-1 text-sm text-muted-foreground">Not expired, with every required document in.</p>
          {panel.missingDocuments > 0 && <p className="mt-3 text-sm text-amber-700">{panel.missingDocuments} {panel.missingDocuments === 1 ? "document" : "documents"} still missing</p>}
        </section>
      </div>
    </section>
  );
}

/** The dashboard's Warranties tab: every warranty that is still running, soonest first. */
function WarrantiesTab({ panel }: { panel: WarrantiesPanel }) {
  return (
    <section aria-label="Warranties" className="space-y-5" data-testid="warranties-tab">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border bg-card p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Warranties tracked</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{panel.total}</p>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Ending within 60 days</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-amber-600">{panel.endingSoon}</p>
        </div>
      </div>
      <WarrantiesSection panel={panel} />
    </section>
  );
}

/** The dashboard's Credentials tab: licenses and certifications linked to people on the team, expired and expiring first. */
function CredentialsTab({ panel }: { panel: CredentialsPanel }) {
  if (panel.total === 0) {
    return (
      <section aria-label="Credentials" className="rounded-2xl border bg-card p-6 shadow-panel" data-testid="credentials-tab">
        <h2 className="text-lg font-semibold">No credentials tracked yet</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">Link a license or certification to a person on your team, and its expiry shows here with the rest.</p>
        <Button asChild className="mt-4"><Link href="/app/people">Open People</Link></Button>
      </section>
    );
  }
  return (
    <section aria-label="Credentials" className="space-y-5" data-testid="credentials-tab">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Credentials</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{panel.total}</p>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Expiring soon</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-amber-600">{panel.expiring}</p>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-panel">
          <p className="text-sm text-muted-foreground">Expired</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-red-600">{panel.expired}</p>
        </div>
      </div>
      <section aria-labelledby="credentials-next-heading" className="rounded-2xl border bg-card p-5 shadow-panel">
        <div className="flex items-center justify-between gap-3">
          <h2 id="credentials-next-heading" className="text-base font-semibold">Expiring next</h2>
          <Link href="/app/people" className="text-sm text-primary hover:underline">Open People</Link>
        </div>
        <ul className="mt-2 divide-y">
          {panel.next.map((c) => (
            <li key={c.id} data-testid="credential-next" className="flex items-center gap-3 py-2.5">
              <Link href={c.href} className="min-w-0 flex-1 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                <span className="block truncate text-sm font-medium">{c.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {c.holder} · {c.daysLeft < 0 ? `Expired ${formatDayLong(c.expiresOn)}` : `Expires ${formatDayLong(c.expiresOn)}, in ${c.daysLeft} ${c.daysLeft === 1 ? "day" : "days"}`}
                </span>
              </Link>
              <Badge variant={LICENSE_STATE[c.status].variant} className="shrink-0">{LICENSE_STATE[c.status].label}</Badge>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

/**
 * The signed-in landing page. The numbers, charts and action list arrive already computed from the server
 * (`data`), so the first paint is complete; only the visitor's own to-dos and snoozes are read in the browser.
 */
/** A short nudge until the guided setup is finished. Nothing is shown once it is done. */
function FinishSetup() {
  const setup = useSetupConfig();
  if (setup?.completedOn) return null;
  return (
    <aside aria-label="Finish setup" data-testid="finish-setup" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-3 shadow-panel">
      <p className="text-sm"><span className="font-semibold">Finish guided setup.</span> <span className="text-muted-foreground">Pick your industry and the services you use, and AdFlo sets up templates and reminders for you.</span></p>
      <Button asChild size="sm"><Link href="/app/setup?tab=setup">Continue setup</Link></Button>
    </aside>
  );
}

export function Dashboard({ data, health, serverToday, checking = false }: { /** The records have not been read yet, so nothing can be said about them. */ checking?: boolean; base?: "/app"; data: DashboardData; health?: Health; serverToday: string; name?: string }) {
  const today = useToday(serverToday) ?? serverToday;
  const [tab, setTab] = useState<DashboardTab>("overview");

  return (
    <div className="space-y-5" data-testid="dashboard">
      <div role="tablist" aria-label="Dashboard views" className="flex gap-1 overflow-x-auto border-b">
        {DASHBOARD_TABS.map(([id, label]) => (
          <button
            key={id} type="button" role="tab" id={`dash-tab-${id}`} aria-selected={tab === id} aria-controls="dash-panel" tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)} onKeyDown={(e) => onTabKeyDown(e, (n) => setTab(DASHBOARD_TABS[n][0]))}
            className={cn("shrink-0 whitespace-nowrap -mb-px border-b-2 px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", tab === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
      <div id="dash-panel" role="tabpanel" aria-labelledby={`dash-tab-${tab}`} className="space-y-5">
      <SampleDataBanner />
      <FinishSetup />
      {tab === "licenses" ? <LicensesTab panel={data.licenses} /> : tab === "warranties" ? <WarrantiesTab panel={data.warranties} /> : tab === "credentials" ? <CredentialsTab panel={data.credentials} /> : (<>
      {health && <AdminHealth health={health} />}
      <section aria-label="At a glance" className="grid gap-4 sm:grid-cols-3">
        {data.kpis.map((k) => <KpiCard key={k.id} kpi={k} />)}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-5">
          <InvoicesOverview panel={data.invoicesPanel} />
          <MoneyOverview panel={data.money} />
          <VendorReadiness panel={data.vendorsPanel} />
          <section aria-labelledby="workload-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="workload">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="workload-heading" className="text-base font-semibold">Open work by area</h2>
              <p className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground/30" aria-hidden /> Open</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" aria-hidden /> Needs attention</span>
              </p>
            </div>
            <div className="mt-3"><WorkloadChart rows={data.workload} /></div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <ProgressCard today={today} status={checking ? "checking" : data.status} />
            <section aria-labelledby="upcoming-heading" className="rounded-2xl border bg-card p-5 shadow-panel" data-testid="upcoming">
              <h2 id="upcoming-heading" className="text-base font-semibold">Due in the next 7 days</h2>
              <div className="mt-2"><UpcomingChart days={data.upcoming} /></div>
            </section>
          </div>
        </div>

        <aside aria-label="Today and attention" className="order-first min-w-0 space-y-5 xl:order-none">
          <TodayTodos today={today} />
          <Attention items={data.items} today={today} />
        </aside>
      </div>
      </>)}
      </div>
    </div>
  );
}

/**
 * The home dashboard on the visitor's own records. The services keep their records in this browser, so
 * the numbers are worked out here from what is saved. The server has none, so its first paint is the empty view.
 */
export function LiveDashboard({ base, serverToday, name, live: connected = false }: { base?: "/app"; serverToday: string; name?: string; live?: boolean }) {
  const today = useToday(serverToday) ?? serverToday;
  const browserDay = useToday(); // null until the page is running in the browser, where the records are
  const loading = useRecordsLoading();
  const sources = useDashboardSources(browserDay);
  const live = useMemo(() => buildDashboard(sources, today, base ?? "/app"), [sources, today, base]);
  const documents = useDocumentCount(connected);
  const health = useMemo(() => buildHealth(sources, today, base ?? "/app", documents), [sources, today, base, documents]);
  return <Dashboard base={base} data={live} health={health} serverToday={serverToday} name={name} checking={!browserDay || loading} />;
}
