"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Where you are: each step is a button back to a higher level, the last step is the current record. */
export function RecordBreadcrumb({ items }: { items: { label: string; href?: string; onClick?: () => void }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {item.href && !last ? (
                <Link href={item.href} className="rounded-md px-1 py-0.5 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">{item.label}</Link>
              ) : item.onClick && !last ? (
                <button type="button" onClick={item.onClick} className="rounded-md px-1 py-0.5 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">{item.label}</button>
              ) : (
                <span className={cn("truncate px-1", last && "font-medium text-foreground")} aria-current={last ? "page" : undefined}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The title block at the top of a record: name, a line of detail, status badges, and the actions. */
export function RecordHeader({ title, subtitle, badges, actions }: { title: string; subtitle?: ReactNode; badges?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {badges}
        </div>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Label and value rows, one group per block, with a hairline between rows, as on a record page. Empty values read "Not set". */
export function PropertyList({ groups }: { groups: { title?: string; rows: { label: string; value: ReactNode }[] }[] }) {
  return (
    <div className="space-y-6">
      {groups.map((g, gi) => (
        <section key={g.title ?? gi} aria-label={g.title} className="rounded-2xl border bg-card shadow-panel">
          {g.title && <h2 className="border-b px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</h2>}
          <dl className="divide-y">
            {g.rows.map((r) => (
              <div key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr] items-baseline gap-4 px-5 py-3 text-sm">
                <dt className="text-muted-foreground">{r.label}</dt>
                <dd className="min-w-0 break-words font-medium">{r.value === null || r.value === undefined || r.value === "" ? <span className="font-normal text-muted-foreground">Not set</span> : r.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** Tabs under a record. Each panel is passed in whole; only the chosen one is shown. Arrow keys move between tabs. */
export function RecordTabs({ tabs, initial, children }: { tabs: { id: string; label: string; count?: number }[]; initial?: string; children: (id: string) => ReactNode }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id ?? "");
  const uid = useId();
  const move = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = e.key === "ArrowRight" ? index + 1 : e.key === "ArrowLeft" ? index - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    setActive(t.id);
    document.getElementById(`${uid}-tab-${t.id}`)?.focus();
  };
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Record sections" className="flex gap-1 overflow-x-auto border-b">
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id} id={`${uid}-tab-${t.id}`} type="button" role="tab" aria-selected={on} aria-controls={`${uid}-panel-${t.id}`} tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)} onKeyDown={(e) => move(e, i)}
              className={cn("-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
              {t.count !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{t.count}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${uid}-panel-${active}`} aria-labelledby={`${uid}-tab-${active}`}>{children(active)}</div>
    </div>
  );
}
