"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleDashed, MinusCircle } from "lucide-react";
import { useToday } from "@/components/modules/use-today";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { Badge } from "@/components/ui/badge";
import { PreviewNote } from "@/components/ui/preview-note";
import { buildDuties, type Coverage, type Duty } from "@/lib/duties/logic";
import type { Expense } from "@/lib/expenses/types";
import type { Submission } from "@/lib/forms/types";
import type { Person } from "@/lib/people/types";
import { useDashboardSources } from "@/lib/records/sources";
import { useStoredRecords } from "@/lib/records/storage";
import type { Supply } from "@/lib/supplies/types";

const COVER: Record<Coverage, { label: string; variant: "success" | "warning" | "muted"; Icon: typeof CheckCircle2 }> = {
  covered: { label: "In AdFlo", variant: "success", Icon: CheckCircle2 },
  partial: { label: "Partly in AdFlo", variant: "warning", Icon: CircleDashed },
  outside: { label: "Outside AdFlo", variant: "muted", Icon: MinusCircle },
};
const TONE = { ok: "text-emerald-700", warn: "text-amber-700", danger: "text-red-700", none: "" } as const;

function DutyRow({ d }: { d: Duty }) {
  const c = COVER[d.coverage];
  return (
    <li data-testid="duty" className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-4">
      <c.Icon className="mt-0.5 hidden size-5 shrink-0 text-muted-foreground sm:block" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{d.name}</span><Badge variant={c.variant}>{c.label}</Badge></div>
        <p className="mt-0.5 text-sm text-muted-foreground">{d.summary}</p>
        {d.live.text && <p className={`mt-1 text-sm font-medium ${TONE[d.live.tone]}`}>{d.live.text}</p>}
      </div>
      {d.where.length > 0 && (
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {d.where.map((w) => <Link key={w.href} href={w.href} className="rounded-lg border px-2.5 py-1.5 text-sm hover:bg-muted">{w.label}</Link>)}
        </div>
      )}
    </li>
  );
}

/** The twelve everyday administrative duties and where AdFlo helps with each, with what needs doing now. */
export function DutiesPage({ preview }: { preview?: string }) {
  const today = useToday();
  const sources = useDashboardSources(today);
  const people = useStoredRecords<Person>("people");
  const expenses = useStoredRecords<Expense>("expenses");
  const supplies = useStoredRecords<Supply>("supplies");
  const submissions = useStoredRecords<Submission>("submissions");
  const [inboxWaiting, setInboxWaiting] = useState<number | null>(null);
  useEffect(() => {
    if (preview) return;
    let off = false;
    fetch("/api/inbox", { cache: "no-store" }).then((r) => r.json()).then((b: { ok?: boolean; ready?: boolean; items?: { status: string }[] }) => {
      if (!off && b.ok && b.ready && b.items) setInboxWaiting(b.items.filter((i) => i.status === "new").length);
    }).catch(() => undefined);
    return () => { off = true; };
  }, [preview]);
  const view = useMemo(() => today ? buildDuties(sources, { people: people ?? [], expenses: expenses ?? [], supplies: supplies ?? [], submissions: submissions ?? [], inboxWaiting }, today) : null, [sources, people, expenses, supplies, submissions, inboxWaiting, today]);
  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Administrative Duties" }]} />
      <div className="border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Administrative Duties</h1>
        <p className="text-sm text-muted-foreground">The everyday administrative work of running a business, and where AdFlo helps with each part. AdFlo is the administrative layer alongside your accounting, payroll and construction software, not a replacement for them.</p>
        {view && <p data-testid="duties-summary" className="mt-2 text-sm font-medium">{view.counts.covered} in AdFlo, {view.counts.partial} partly, {view.counts.outside} outside AdFlo</p>}
      </div>
      {preview && <PreviewNote>{preview}</PreviewNote>}
      {view?.groups.map((g) => (
        <section key={g.id} aria-labelledby={`g-${g.id}`} className="space-y-2">
          <h2 id={`g-${g.id}`} className="text-base font-semibold">{g.name}</h2>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-panel">{g.duties.map((d) => <DutyRow key={d.id} d={d} />)}</ul>
        </section>
      ))}
    </div>
  );
}
