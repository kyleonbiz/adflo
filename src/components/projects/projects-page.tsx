"use client";

import { readParam, useUrlFilters } from "@/lib/url-filters";
import { PreviewNote } from "@/components/ui/preview-note";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FolderKanban, ListTodo, Plus, Repeat, Save, Search, Send, X } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useFileRecordInEFiles } from "@/components/save-to-documents";
import { useCurrentUserName } from "@/components/current-user";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { onTabKeyDown } from "@/components/ui/tab-keys";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { formatDayLong } from "@/lib/dates";
import { GENERAL_PROJECT_ID, addMilestone, addUpdate, completeTask, generalProject, isGeneral, overdueTasks, projectsReport, projectsReportCsv, removeMilestone, reopenTask, sortProjects, summarize, taskAlerts, toggleMilestone, type ProjectSort } from "@/lib/projects/logic";
import { e2eSeed } from "@/lib/e2e-seed";
import { buildTasks, type TemplateTask } from "@/lib/projects/templates";
import { PROJECT_STATUSES, type Project, type ProjectStatus, type Task } from "@/lib/projects/types";
import type { ProjectFormValues, TaskFormValues } from "@/lib/projects/validation";
import { RoutinesDialog } from "./routines-dialog";
import { addRoutine } from "@/lib/projects/routines";
import { ProjectCard, type ProjectActions, type ReportFormat } from "./project-card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { downloadFile } from "@/lib/download";
import { useAutoSaveToDocuments, useSaveToDocuments } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { textToPdf } from "@/lib/forms/pdf";
import { ProjectFormDialog, type ProjectDraft } from "./project-form-dialog";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { STATUS_LABEL, TASK_BADGE } from "./status";
import { TasksView, type TaskFilter } from "./tasks-view";
import { cn } from "@/lib/utils";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const rid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

/** Saves a status report in the chosen format: PDF, plain text, a CSV or an Excel workbook. */
function downloadReport(projects: Project[], today: string, format: ReportFormat, name: string, onPdf?: (pdf: Uint8Array, fileName: string) => void) {
  if (format === "pdf") {
    const pdf = textToPdf(projectsReport(projects, today));
    onPdf?.(pdf, `${name}.pdf`);
    downloadFile(`${name}.pdf`, pdf as BlobPart, "application/pdf");
  }
  else if (format === "csv") downloadText(projectsReportCsv(projects, today), `${name}.csv`);
  else if (format === "xlsx") void downloadXlsxFromCsv(projectsReportCsv(projects, today), `${name}.xlsx`);
  else downloadFile(`${name}.txt`, projectsReport(projects, today), "text/plain;charset=utf-8");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "project";
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const SORT_LABEL: Record<ProjectSort, string> = { due: "Due date", health: "Needs attention first", name: "Name" };
/** Attention rows shown before "Show all". */
const ATTENTION_LIMIT = 6;
/** Projects with overdue tasks open on arrival, up to this many, so the work is visible without a click. */
const AUTO_OPEN = 2;

interface Notice { n: number; text: string; undo?: () => void }

const isLive = (p: Project) => p.status !== "completed" && p.status !== "on_hold";

/**
 * Project administration. Projects and tasks live in this component's state (starting empty)
 * until the database is connected, so nothing here is saved between visits and no notifications are sent.
 */
type ProjectsViewName = "tasks" | "projects";

export function ProjectsPage({ preview, initialQuery = "", initialView = "tasks", startNew, draft }: { preview?: string; initialQuery?: string; initialView?: ProjectsViewName; startNew?: boolean; draft?: ProjectDraft }) {
  const today = useToday();
  const loading = useRecordsLoading(); // saved records are still arriving from the database
  if (!today || loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-40" />
      </div>
    );
  }
  return <ProjectsView today={today} preview={preview} initialQuery={initialQuery} initialView={initialView} startNew={startNew} draft={draft} />;
}

function ProjectsView({ today, preview, initialQuery, initialView, startNew, draft }: { today: string; preview?: string; initialQuery: string; initialView: ProjectsViewName; startNew?: boolean; draft?: ProjectDraft }) {
  const audit = useAudit();
  const fileInEFiles = useFileRecordInEFiles("Tasks", "/app/projects?view=projects");
  const me = useCurrentUserName();
  const [stored, setStored] = useRecordsState<Project>("projects");
  const seed = useMemo(() => e2eSeed<Project>("projects") ?? [], []);
  const projects = stored ?? seed;
  const setProjects = (next: Project[] | ((all: Project[]) => Project[])) => setStored((prev) => (typeof next === "function" ? next(prev ?? seed) : next));
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      (e2eSeed<Project>("projects") ?? []).filter((p) => isLive(p) && overdueTasks(p, today).length > 0).slice(0, AUTO_OPEN).map((p) => [p.id, true]),
    ),
  );
  const [view, setView] = useState<ProjectsViewName>(initialView);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>(() => readParam<TaskFilter>("filter", "all", ["all", "overdue", "week", "repeating"]));
  const [showDone, setShowDone] = useState(() => readParam<string>("done", "") === "1");
  const [query, setQuery] = useState(() => initialQuery || readParam("q", ""));
  const [statusFilter, setStatusFilter] = useState<"all" | ProjectStatus>("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  useUrlFilters({ q: query, filter: taskFilter, done: showDone ? "1" : "" }, { filter: "all" });
  const [sort, setSort] = useState<ProjectSort>("due");
  const [formFor, setFormFor] = useState<Project | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [completing, setCompleting] = useState<Project | null>(null);
  const [notice, setNoticeState] = useState<Notice | null>(null);
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [routinesOpen, setRoutinesOpen] = useState(false);
  const saveToDocuments = useSaveToDocuments("Tasks", "/app/projects");
  const autoSave = useAutoSaveToDocuments("Tasks", "/app/projects");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Tasks", "/app/projects");
  const filePdf = (pdf: Uint8Array, fileName: string) => autoSave("Status report", pdf, fileName);

  const setNotice = (text: string, undo?: () => void) => setNoticeState((prev) => ({ n: (prev?.n ?? 0) + 1, text, undo }));

  // Action results stay visible long enough to read (and undo), then clear.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNoticeState(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (focus) document.getElementById(`project-${focus.id}`)?.scrollIntoView({ block: "center" });
  }, [focus]);

  const patch = (id: string, change: (p: Project) => Project) => setProjects((all) => all.map((p) => (p.id === id ? change(p) : p)));
  const restoreAt = <T extends { id: string }>(list: T[], item: T, index: number) =>
    list.some((x) => x.id === item.id) ? list : [...list.slice(0, index), item, ...list.slice(index)];

  const applyStatus = (p: Project, status: ProjectStatus, finishTasks = false) => {
    patch(p.id, (x) => ({
      ...x,
      status,
      tasks: finishTasks ? x.tasks.map((t) => (t.done ? t : { ...t, done: true, doneOn: today })) : x.tasks,
    }));
    audit(`set the project to ${STATUS_LABEL[status].toLowerCase()}:`, p.name, "Tasks", "/app/projects?view=projects");
    setNotice(`${p.name} is now ${STATUS_LABEL[status].toLowerCase()}.`);
  };

  /** Appends a task to a project; the built-in "General tasks" project is created the first time it is needed. */
  const addTaskTo = (projectId: string, v: TaskFormValues) => {
    const task: Task = { id: rid("t"), title: v.title, assignee: v.assignee, dueOn: v.dueOn || null, repeat: v.repeat as Task["repeat"], done: false, doneOn: null, followUpId: null };
    setProjects((all) => {
      const base = projectId === GENERAL_PROJECT_ID && !all.some(isGeneral) ? [...all, generalProject(today)] : all;
      return base.map((p) => (p.id === projectId ? { ...p, tasks: [...p.tasks, task] } : p));
    });
  };

  const installRoutine = (routine: Parameters<typeof addRoutine>[1]) => {
    const before = projects;
    const r = addRoutine(before, routine, today, () => rid("t"));
    if (r.added === 0) { setNotice(`${routine.name} is already on your list.`); return; }
    setProjects(r.projects);
    audit("added the routine", routine.name, "Tasks", "/app/projects");
    setNotice(`${routine.name} added: ${r.added} repeating ${r.added === 1 ? "task" : "tasks"} on your list.`, () => setProjects(before));
    setRoutinesOpen(false);
  };

  const actions: ProjectActions = {
    onEdit: (p) => setFormFor(p),
    onDelete: (p) => setDeleting(p),
    onStatus: (p, status) => {
      if (status === p.status) return;
      if (status === "completed" && p.tasks.some((t) => !t.done)) setCompleting(p);
      else applyStatus(p, status);
    },
    onReport: (p, format) => downloadReport([p], today, format, `status-${slug(p.name)}-${today}`, filePdf),
    onToggleTask: (p, t: Task) => {
      if (t.done) {
        patch(p.id, (x) => ({ ...x, tasks: reopenTask(x.tasks, t.id) }));
        audit("reopened the task", t.title, "Tasks", "/app/projects");
        setNotice(`"${t.title}" reopened.`);
        return;
      }
      const tasks = completeTask(p.tasks, t.id, today, rid("t"));
      patch(p.id, (x) => ({ ...x, tasks }));
      audit("completed the task", t.title, "Tasks", "/app/projects");
      setNotice(tasks.length > p.tasks.length ? `"${t.title}" done. The next one is scheduled.` : `"${t.title}" done.`);
    },
    onAddTask: (p, v: TaskFormValues) => {
      addTaskTo(p.id, v);
      audit("added the task", `${v.title} to ${p.name}`, "Tasks", "/app/projects");
      setNotice(`"${v.title}" added to ${p.name}.`);
    },
    onEditTask: (p, t, v) => {
      patch(p.id, (x) => ({
        ...x,
        tasks: x.tasks.map((y) =>
          y.id === t.id ? { ...y, title: v.title, assignee: v.assignee, dueOn: v.dueOn || null, repeat: v.repeat as Task["repeat"], anchorDay: undefined } : y,
        ),
      }));
      setNotice(`"${v.title}" updated.`);
    },
    onAddMilestone: (p, title, dueOn) => {
      const r = addMilestone(p, { title, dueOn }, rid("m"));
      if ("error" in r) return r.error;
      patch(p.id, () => r.project);
      audit("added the milestone", `${title.trim()} to ${p.name}`, "Tasks", "/app/projects?view=projects");
      setNotice(`Milestone "${title.trim()}" added to ${p.name}.`);
      return null;
    },
    onToggleMilestone: (p, id) => patch(p.id, (x) => toggleMilestone(x, id, today)),
    onRemoveMilestone: (p, id) => patch(p.id, (x) => removeMilestone(x, id)),
    onAddUpdate: (p, text) => {
      patch(p.id, (x) => addUpdate(x, { text, by: me, on: today }, rid("u")));
      audit("posted an update on", p.name, "Tasks", "/app/projects?view=projects");
      setNotice(`Update posted to ${p.name}.`);
    },
    onBulkTasks: (items, mode) => {
      const ids = new Set(items.map((i) => i.task.id));
      const before = projects;
      setProjects((all) => all.map((p) => {
        const mine = items.filter((i) => i.project.id === p.id);
        if (mine.length === 0) return p;
        if (mode === "remove") { return { ...p, tasks: p.tasks.filter((t) => !ids.has(t.id)) }; }
        let tasks = p.tasks;
        for (const { task } of mine) {
          const cur = tasks.find((t) => t.id === task.id);
          if (cur && !cur.done) { tasks = completeTask(tasks, task.id, today, rid("t")); }
        }
        return { ...p, tasks };
      }));
      audit(mode === "done" ? "completed" : "removed", `${items.length} tasks`, "Tasks", "/app/projects");
      setNotice(mode === "done" ? `${items.length} tasks done.` : `${items.length} tasks removed.`, () => setProjects(before));
    },
    onRemoveTask: (p, t) => {
      const index = p.tasks.findIndex((y) => y.id === t.id);
      patch(p.id, (x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }));
      setNotice(`"${t.title}" removed.`, () => patch(p.id, (x) => ({ ...x, tasks: restoreAt(x.tasks, t, index) })));
    },
  };

  const saveForm = (formValues: ProjectFormValues, templateTasks: TemplateTask[]) => {
    const { linkKind, linkName, ...rest } = formValues;
    const values = { ...rest, linked: linkKind === "none" ? null : { kind: linkKind, name: linkName } };
    const status = values.status as ProjectStatus;
    if (formFor && formFor !== "new") {
      patch(formFor.id, (x) => ({ ...x, ...values, status }));
      audit("edited the project", values.name, "Tasks", "/app/projects?view=projects");
      setNotice(`${values.name} updated.`);
    } else {
      const id = rid("p");
      const tasks = buildTasks(templateTasks, values.startOn, () => rid("t"));
      setProjects((all) => [...all, { ...values, status, id, tasks }]);
      if (tasks.length > 0) setOpen((o) => ({ ...o, [id]: true }));
      audit("created the project", values.name, "Tasks", "/app/projects?view=projects");
      fileInEFiles(values.name, [
        values.name, "Project record", "",
        ...[["Client", values.client], ["Status", status], ["Start", values.startOn], ["Due", values.dueOn], ["Description", values.description]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
        ...(tasks.length > 0 ? ["", "Tasks:", ...tasks.map((t) => `- ${t.title}`)] : []),
      ].join("\n") + "\n", "other");
      setNotice(tasks.length > 0 ? `${values.name} created with ${plural(tasks.length, "task")}.` : `${values.name} created.`);
    }
  };

  const deleteProject = (p: Project) => {
    const index = projects.findIndex((x) => x.id === p.id);
    setProjects((all) => all.filter((x) => x.id !== p.id));
    audit("deleted the project", p.name, "Tasks", "/app/projects?view=projects");
    setNotice(`${p.name} deleted.`, () => setProjects((all) => restoreAt(all, p, index)));
  };

  const realProjects = useMemo(() => projects.filter((p) => !isGeneral(p)), [projects]);
  const summary = useMemo(() => summarize(projects, today), [projects, today]);
  const alerts = useMemo(() => taskAlerts(realProjects, today), [realProjects, today]);
  const q = query.trim().toLowerCase();
  const filtered = statusFilter !== "all" || overdueOnly || q !== "";
  const clearFilters = () => { setQuery(""); setStatusFilter("all"); setOverdueOnly(false); };
  const visible = useMemo(
    () =>
      sortProjects(realProjects, sort, today)
        .filter((p) => statusFilter === "all" || p.status === statusFilter)
        .filter((p) => !overdueOnly || (isLive(p) && overdueTasks(p, today).length > 0))
        .filter((p) => !q || [p.name, p.client, p.description].some((f) => f.toLowerCase().includes(q))),
    [realProjects, sort, today, statusFilter, overdueOnly, q],
  );

  const showProject = (id: string) => {
    // The card might be filtered out; clear filters so it can be found, then open its tasks.
    clearFilters();
    setView("projects");
    setOpen((o) => ({ ...o, [id]: true }));
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  };

  const shownAlerts = showAllAlerts ? alerts : alerts.slice(0, ATTENTION_LIMIT);
  const openTaskCount = (p: Project) => p.tasks.filter((t) => !t.done).length;

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Tasks" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
          <p className="text-sm text-muted-foreground">Everything on your plate, including repeating chores. Group work into projects when it needs steps and a deadline.</p>
        </div>
        <div className="flex gap-2">
          {view === "projects" && (
            <><DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={visible.length === 0} title={filtered ? "Only the projects matching your filters are included" : undefined}>
                  <Download /> {filtered ? `Report for ${plural(visible.length, "project")}` : "Status report"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={async () => setNotice((await saveToDocuments("Status report", textToPdf(projectsReport(visible, today)), `status-report-${today}.pdf`)).message)}><Save /> Save to E-Files</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => sendFile({ title: "Status report", fileName: `status-report-${today}.pdf`, data: textToPdf(projectsReport(visible, today)), alternatives: [{ label: "CSV", fileName: `status-report-${today}.csv`, data: projectsReportCsv(visible, today) }] })}><Send /> Send by email</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => downloadReport(visible, today, "pdf", `status-report-${today}`, filePdf)}>Download as PDF</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => downloadReport(visible, today, "txt", `status-report-${today}`)}>Download as TXT</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => downloadReport(visible, today, "csv", `status-report-${today}`)}>Download as CSV</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => downloadReport(visible, today, "xlsx", `status-report-${today}`)}>Download as Excel / Sheets</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>{sendDialog}</>
          )}
          {view === "tasks" && <Button variant="outline" onClick={() => setRoutinesOpen(true)}><Repeat /> Recurring routines</Button>}
          <Button variant={view === "tasks" ? "outline" : "default"} onClick={() => setFormFor("new")}><Plus /> New project</Button>
        </div>
      </div>

      <div role="tablist" aria-label="Tasks and projects" className="flex gap-5 border-b">
        {([["tasks", "Tasks"], ["projects", "Projects"]] as const).map(([id, name]) => (
          <button
            key={id} type="button" role="tab" id={`tasks-tab-${id}`} aria-selected={view === id} aria-controls="tasks-panel" tabIndex={view === id ? 0 : -1}
            onClick={() => setView(id)} onKeyDown={(e) => onTabKeyDown(e, (n) => setView(n === 0 ? "tasks" : "projects"))}
            className={cn(
              "-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              view === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {name}
          </button>
        ))}
      </div>

      {preview && (
        <PreviewNote>{preview}</PreviewNote>
      )}
      <div role="status" aria-live="polite" className={notice ? "sticky top-2 z-20 flex items-start justify-between gap-3 rounded-xl border bg-card px-4 py-2.5 text-sm shadow-float" : "sr-only"}>
        <span key={notice?.n}>{notice?.text}</span>
        {notice && (
          <span className="flex shrink-0 items-center gap-3">
            {notice.undo && (
              <button
                type="button"
                onClick={() => { notice.undo?.(); setNoticeState(null); }}
                className="rounded font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Undo
              </button>
            )}
            <button type="button" aria-label="Dismiss message" onClick={() => setNoticeState(null)} className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden />
            </button>
          </span>
        )}
      </div>

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryTile icon={FolderKanban} label="Active projects" value={summary.activeProjects} tone="text-primary" pressed={view === "projects" && statusFilter === "active"}
          onClick={() => { setView("projects"); setOverdueOnly(false); setStatusFilter("active"); }} />
        <SummaryTile icon={ListTodo} label="Open tasks" value={summary.openTasks} tone="text-sky-600" onClick={() => { setTaskFilter("all"); clearFilters(); }} />
        <SummaryTile icon={AlertTriangle} label="Overdue tasks" value={summary.overdueTasks} tone="text-red-600" pressed={view === "tasks" ? taskFilter === "overdue" : overdueOnly}
          onClick={() => { if (view === "tasks") setTaskFilter("overdue"); else { setStatusFilter("all"); setOverdueOnly(true); } }} />
        <SummaryTile icon={CheckCircle2} label="Done this month" value={summary.completedThisMonth} tone="text-emerald-600" />
      </section>

      <div role="tabpanel" id="tasks-panel" aria-labelledby={`tasks-tab-${view}`} className="space-y-5">
      {view === "tasks" ? (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search task, assignee or project" aria-label="Search tasks" className="px-9" />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <TasksView
            projects={projects} today={today} query={q} filter={taskFilter} onFilter={setTaskFilter} showDone={showDone} onShowDone={setShowDone}
            actions={actions}
            onAdd={(v, projectId) => {
              addTaskTo(projectId ?? GENERAL_PROJECT_ID, v);
              const name = projectId ? projects.find((p) => p.id === projectId)?.name : null;
              audit("added the task", name ? `${v.title} to ${name}` : v.title, "Tasks", "/app/projects");
              setNotice(name ? `"${v.title}" added to ${name}.` : `"${v.title}" added.`);
            }}
            onOpenProject={showProject}
          />
        </>
      ) : (
      <>
      <section aria-labelledby="slipping-heading" className="rounded-2xl border bg-card p-4 shadow-panel">
        <h2 id="slipping-heading" className="flex items-center gap-2 text-base font-semibold"><AlertTriangle className="size-4 text-amber-600" aria-hidden /> Needs attention</h2>
        {alerts.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No overdue tasks and nothing due in the next three days.</p>
        ) : (
          <>
            <ul className="mt-2 divide-y">
              {shownAlerts.map((a) => {
                const project = projects.find((p) => p.id === a.projectId);
                return (
                  <li key={a.task.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <span className="font-medium">{a.task.title}</span>{" "}
                      <span className="text-muted-foreground">
                        · <button type="button" onClick={() => showProject(a.projectId)} className="rounded underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{a.projectName}</button>
                        {a.task.assignee && ` · ${a.task.assignee}`}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge variant={TASK_BADGE[a.state]}>
                        {a.state === "overdue" ? `${-a.daysLeft} day${a.daysLeft === -1 ? "" : "s"} overdue` : a.state === "due_today" ? "due today" : `due ${formatDayLong(a.task.dueOn!)}`}
                      </Badge>
                      {project && (
                        <Button size="sm" variant="outline" className="h-7" aria-label={`Mark ${a.task.title} done`} onClick={() => actions.onToggleTask(project, a.task)}>
                          <CheckCircle2 /> Done
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            {alerts.length > ATTENTION_LIMIT && (
              <button type="button" onClick={() => setShowAllAlerts((v) => !v)} className="mt-2 rounded text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {showAllAlerts ? "Show fewer" : `Show all ${alerts.length}`}
              </button>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="all-projects-heading" className="space-y-3">
        <h2 id="all-projects-heading" className="text-base font-semibold">
          {filtered ? `Projects (${visible.length} of ${realProjects.length})` : `Projects (${realProjects.length})`}
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, client or description" aria-label="Search projects" className="px-9" />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <div className="sm:w-56">
            <Select value={sort} onValueChange={(v) => setSort(v as ProjectSort)}>
              <SelectTrigger aria-label="Sort projects"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABEL) as ProjectSort[]).map((k) => <SelectItem key={k} value={k}>Sort: {SORT_LABEL[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:w-52">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {PROJECT_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {overdueOnly && (
          <p className="text-sm text-muted-foreground">Showing projects with overdue tasks. <button type="button" onClick={() => setOverdueOnly(false)} className="font-medium text-primary underline-offset-2 hover:underline">Show all</button></p>
        )}

        {visible.length === 0 ? (
          realProjects.length === 0 ? (
            <EmptyState icon={FolderKanban} title="Start your first project" description="Group the tasks for a bigger piece of work, give it a due date, and see at a glance whether it is on track." points={["Start from a checklist, or add your own project type", "An owner, milestones and a log of updates", "A status report you can download"]}>
              <Button onClick={() => setFormFor("new")}><Plus /> Create your first project</Button>
            </EmptyState>
          ) : (
            <div className="space-y-3 rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">
              <p>No projects match these filters.</p>
              {filtered && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
            </div>
          )
        ) : (
          <ul className="space-y-3">
            {visible.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                today={today}
                actions={actions}
                open={!!open[p.id]}
                onOpenChange={(o) => setOpen((prev) => ({ ...prev, [p.id]: o }))}
              />
            ))}
          </ul>
        )}
      </section>

      </>
      )}
      </div>

      <RoutinesDialog open={routinesOpen} projects={projects} onClose={() => setRoutinesOpen(false)} onAdd={installRoutine} />
      <ProjectFormDialog
        open={formFor !== null}
        draft={draft}
        project={formFor && formFor !== "new" ? formFor : undefined}
        today={today}
        onOpenChange={(o) => !o && setFormFor(null)}
        onSubmit={saveForm}
      />

      <ConfirmDialog open={!!deleting} title="Delete project?" description={<>
            {deleting?.name}{deleting && deleting.tasks.length > 0 ? ` and its ${plural(deleting.tasks.length, "task")} will be removed.` : " will be removed."} You can undo this right after.
          </>} confirmLabel="Delete" onCancel={() => setDeleting(null)} onConfirm={() => {
                if (deleting) deleteProject(deleting);
                setDeleting(null);
              }} />

      <Dialog open={!!completing} onOpenChange={(o) => !o && setCompleting(null)}>
        <DialogContent variant="alert">
          <DialogTitle>Complete project?</DialogTitle>
          <DialogDescription className="mt-1">
            {completing?.name} still has {completing ? plural(openTaskCount(completing), "open task") : ""}.
          </DialogDescription>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setCompleting(null)}>Cancel</Button>
            <Button variant="outline" onClick={() => { if (completing) applyStatus(completing, "completed"); setCompleting(null); }}>Keep tasks open</Button>
            <Button onClick={() => { if (completing) applyStatus(completing, "completed", true); setCompleting(null); }}>Mark tasks done</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
