"use client";

import { PreviewNote } from "@/components/ui/preview-note";
import { useCallback, useMemo, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToday } from "@/components/modules/use-today";
import { onTabKeyDown } from "@/components/ui/tab-keys";
import { buildDashboard, type DashboardSources } from "@/lib/dashboard/logic";
import { useDashboardSources } from "@/lib/records/sources";
import { e2eSeed } from "@/lib/e2e-seed";
import { starterForms } from "@/lib/forms/starter-forms";
import type { Contact } from "@/lib/contacts/types";
import type { Submission } from "@/lib/forms/types";
import { buildReports, type ReportSources } from "@/lib/reporting/logic";
import { cn } from "@/lib/utils";
import { CustomDataReport } from "./custom-data-report";
import { ModuleReportView } from "./module-report-view";
import { Materials } from "./materials";
import { Metrics } from "./metrics";
import { Overview } from "./overview";
import { ScheduledReports } from "./scheduled-reports";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const OVERVIEW = "overview";
const CUSTOM = "custom";

/** The records saved in this browser (or a test's seeds, see `e2e-seed`) laid over what the server loaded. */
function withLive(src: ReportSources, live: DashboardSources & { contacts: Contact[] }): ReportSources {
  return {
    ...src,
    ...live,
    submissions: e2eSeed<Submission>("submissions") ?? src.submissions,
    forms: src.forms.length > 0 ? src.forms : starterForms(),
  };
}

const SECTIONS = [
  { id: "reports", label: "Reports" },
  { id: "metrics", label: "Metrics" },
  { id: "scheduled", label: "Scheduled reports" },
  { id: "materials", label: "Materials" },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

function Body({ sources, today, view, onView, section, onSection }: { sources: ReportSources; today: string; view: string; onView: (v: string) => void; section: Section; onSection: (s: Section) => void }) {
  const live = useDashboardSources(today);
  const seeded = useMemo(() => withLive(sources, live), [sources, live]);
  const reports = useMemo(() => buildReports(seeded, today), [seeded, today]);
  const attention = useMemo(() => buildDashboard(seeded, today).items, [seeded, today]);
  const current = reports.find((r) => r.id === view);
  const tabs = [{ id: OVERVIEW, name: "Overview" }, ...reports.map((r) => ({ id: r.id, name: r.name })), { id: CUSTOM, name: "Custom data" }];
  const active = view === CUSTOM || current ? view : OVERVIEW;

  const picker = (
    <div className="max-w-56">
      <Select value={section} onValueChange={(v) => onSection(v as Section)}>
        <SelectTrigger aria-label="Reporting section"><SelectValue /></SelectTrigger>
        <SelectContent>{SECTIONS.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
  if (section === "metrics") return <div className="space-y-5">{picker}<Metrics reports={reports} onOpen={(id) => { onSection("reports"); onView(id); }} /></div>;
  if (section === "scheduled") return <div className="space-y-5">{picker}<ScheduledReports reports={reports} today={today} /></div>;
  if (section === "materials") return <div className="space-y-5">{picker}<Materials reports={reports} today={today} /></div>;

  return (
    <div className="space-y-5">
      {picker}
      <div role="tablist" aria-label="Reports" className="-mx-3 flex gap-5 overflow-x-auto border-b px-3 sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((t) => (
          <button
            key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={active === t.id} aria-controls="report-panel" tabIndex={active === t.id ? 0 : -1}
            onClick={() => onView(t.id)} onKeyDown={(e) => onTabKeyDown(e, (n) => onView(tabs[n].id))}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              active === t.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.name}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="report-panel" aria-labelledby={`tab-${active}`}>
        {active === OVERVIEW && <Overview reports={reports} attention={attention} onOpen={onView} />}
        {current && active === current.id && <ModuleReportView report={current} today={today} />}
        {active === CUSTOM && <CustomDataReport today={today} />}
      </div>
    </div>
  );
}

/**
 * Reporting across the services: an overview, one report per service, and a place to report on a file of
 * your own. `sources` is what the server could read (see `loadReportSources`); `initialView` comes from `?view=`.
 */
export function ReportingPage({ sources, initialView, initialSection, preview }: { sources: ReportSources; initialView?: string; initialSection?: string; preview?: string }) {
  const today = useToday();
  const [view, setView] = useState(initialView || OVERVIEW);
  const [section, setSection] = useState<Section>(SECTIONS.some((x) => x.id === initialSection) ? (initialSection as Section) : "reports");
  const change = useCallback((v: string) => {
    setView(v);
    try { window.history.replaceState(null, "", v === OVERVIEW ? window.location.pathname : `?view=${encodeURIComponent(v)}`); } catch { /* the address bar is a convenience */ }
  }, []);

  return (
    <div className="space-y-5">
<RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Reporting" }]} />
      <div className="border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Reporting</h1>
        <p className="text-sm text-muted-foreground">See every service at a glance, open a report for any of them, or report on a spreadsheet of your own.</p>
      </div>
      {preview && <PreviewNote>{preview}</PreviewNote>}
      {today ? (
        <Body sources={sources} today={today} view={view} onView={change} section={section} onSection={setSection} />
      ) : (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        </div>
      )}
    </div>
  );
}
