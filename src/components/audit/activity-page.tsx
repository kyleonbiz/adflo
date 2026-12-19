"use client";

import { PreviewNote } from "@/components/ui/preview-note";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Download, History, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toCsv } from "@/lib/csv";
import { downloadText } from "@/components/import/csv-source";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AUDIT_AREAS, formatWhen, type AuditArea } from "@/lib/audit/logic";
import { useAuditEntries } from "@/lib/audit/storage";
import { areaLabel } from "@/lib/modules/area-label";
import { addyWork } from "@/lib/assistant/work";
import { RecordBreadcrumb } from "@/components/records/record-layout";

/** The current month as YYYY-MM; a function so the render stays free of a direct clock call. */
const monthNow = () => new Date().toISOString().slice(0, 7);

const PAGE = 100;

/** Who did what, and when, newest first. Kept in this browser until a database is connected. */
export function ActivityPage({ preview }: { preview?: string }) {
  const entries = useAuditEntries();
  const [area, setArea] = useState<"all" | AuditArea>("all");
  const [person, setPerson] = useState("all");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [searchOpen, setSearchOpen] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);
  const people = useMemo(() => [...new Set(entries.map((e) => e.by))].sort((a, b) => a.localeCompare(b)), [entries]);
  const q = query.trim().toLowerCase();
  const matching = entries.filter((e) => {
    const day = e.at.slice(0, 10);
    return (area === "all" || e.area === area) && (person === "all" || e.by === person) && (!from || day >= from) && (!to || day <= to) &&
      (!q || `${e.by} ${e.verb} ${e.what}`.toLowerCase().includes(q));
  });
  const work = useMemo(() => addyWork(entries, monthNow()), [entries]);
  const ordered = oldestFirst ? [...matching].reverse() : matching;
  const shown = ordered.slice(0, limit);
  const filterCount = (area !== "all" ? 1 : 0) + (person !== "all" ? 1 : 0) + (q ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0);
  const filtered = matching.length !== entries.length;

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Activity" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
          <p className="text-sm text-muted-foreground">Who did what, and when.</p>
        </div>
        <Button
          variant="outline" disabled={matching.length === 0}
          onClick={() => downloadText(toCsv([["When", "Who", "Action", "What", "Area"], ...matching.map((e) => [e.at, e.by, e.verb, e.what, areaLabel(e.area)])]), "activity.csv", "text/csv")}
        >
          <Download /> Export CSV
        </Button>
      </div>

      {work.total > 0 && (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm" data-testid="addy-work">
          <span className="font-medium">Addy this month:</span>{" "}
          {[[work.records, "records prepared and approved"], [work.tasks, "tasks created"], [work.reminders, "reminders set"], [work.todos, "to-dos handled"]]
            .filter(([n]) => (n as number) > 0).map(([n, label]) => `${n} ${label}`).join(", ")}.
          <span className="text-muted-foreground"> Counted from this log, so the real total is at least this.</span>
        </p>
      )}

      <div className="overflow-hidden rounded-md border-2 border-primary bg-muted/40">
        <button type="button" aria-expanded={searchOpen} onClick={() => setSearchOpen((o) => !o)} className="flex h-14 w-full items-center justify-center gap-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Search className="size-4" aria-hidden /> {searchOpen ? "Hide search" : "Click here to search"}
          {filterCount > 0 && <span className="font-normal text-muted-foreground">({filterCount} applied)</span>}
          <ChevronDown className={cn("size-4 transition-transform", searchOpen && "rotate-180")} aria-hidden />
        </button>
        {searchOpen && (
          <div className="grid gap-3 border-t border-primary/30 bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} placeholder="Search activity" aria-label="Search activity" className="pl-9" />
        </div>
        <Select value={area} onValueChange={(v) => { setArea(v as "all" | AuditArea); setLimit(PAGE); }}>
          <SelectTrigger aria-label="Filter activity by area" className="lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All areas</SelectItem>
            {AUDIT_AREAS.map((a) => <SelectItem key={a} value={a}>{areaLabel(a)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={person} onValueChange={(v) => { setPerson(v); setLimit(PAGE); }}>
          <SelectTrigger aria-label="Filter activity by person" className="lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Everyone</SelectItem>
            {people.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setLimit(PAGE); }} aria-label="From date" className="lg:w-40" />
        <Input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setLimit(PAGE); }} aria-label="To date" className="lg:w-40" />
          </div>
        )}
      </div>

      {preview && <PreviewNote>{preview}</PreviewNote>}

      {shown.length === 0 ? (
        <section className="rounded-2xl border bg-card p-8 text-center shadow-panel" data-testid="activity-empty">
          <span className="mx-auto flex size-11 items-center justify-center text-primary"><History className="size-5" aria-hidden /></span>
          <h2 className="mt-3 text-lg font-semibold">{entries.length === 0 ? "Nothing has happened yet" : "Nothing matches those filters"}</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {entries.length === 0 ? "When someone adds, changes, sends or deletes something, it shows here with their name and the time." : "Clear a filter to see more."}
          </p>
        </section>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full min-w-[32rem] text-sm" aria-label="Activity">
            <thead className="border-b bg-muted/60">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">What happened</th>
                <th scope="col" className="px-3 py-2 text-left font-medium">Area</th>
                <th scope="col" aria-sort={oldestFirst ? "ascending" : "descending"} className="px-3 py-2 text-left font-medium">
                  <button type="button" onClick={() => setOldestFirst((o) => !o)} className="inline-flex items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    When {oldestFirst ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id} data-testid="activity-item" className="border-b align-top last:border-b-0 hover:bg-muted/40">
                  <td className="px-3 py-3">
                    <span className="font-semibold">{e.by}</span> {e.verb}{" "}
                    <Link href={e.href} className="rounded text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{e.what}</Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{areaLabel(e.area)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted-foreground"><time dateTime={e.at}>{formatWhen(e.at)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {matching.length > shown.length && (
        <div className="flex justify-center"><Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>Show more ({matching.length - shown.length} left)</Button></div>
      )}
      {filtered && matching.length > 0 && <p className="text-center text-xs text-muted-foreground">Showing {matching.length} of {entries.length} entries.</p>}
    </div>
  );
}
