"use client";

import { PreviewNote } from "@/components/ui/preview-note";
import Link from "next/link";
import { useMemo, useState } from "react";
import { onTabKeyDown } from "@/components/ui/tab-keys";
import { CalendarPlus, ChevronLeft, ChevronRight, Save, Send, X } from "lucide-react";
import { downloadText } from "@/components/import/csv-source";
import { toIcs } from "@/lib/ics";
import { useSendDocument } from "@/components/send-document";
import { useSaveToDocuments } from "@/components/save-to-documents";
import { textToPdf } from "@/lib/forms/pdf";
import { useToday } from "@/components/modules/use-today";
import { Button } from "@/components/ui/button";
import { ActionsMenu } from "@/components/ui/split-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { agenda, agendaText, buildEvents, byDay, EVENT_KINDS, monthGrid, monthLabel, monthOf, nextMonth, type CalendarEvent, type EventKind } from "@/lib/calendar/logic";
import { saveReminders, useReminders } from "@/lib/reminders/storage";
import { clearReminder, setReminderOn } from "@/lib/reminders/logic";
import { Input } from "@/components/ui/input";
import { CalendarFeedCard } from "@/components/calendar/calendar-feed-card";
import { useCalendarSources } from "@/lib/calendar/sources";
import { addDays, addMonths, formatDayLong, formatDayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { areaLabel } from "@/lib/modules/area-label";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CALENDAR_VIEWS = ["month", "week", "agenda", "next"] as const;

const KIND_STYLE: Record<EventKind, string> = {
  Invoices: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
  Licenses: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-100",
  Tasks: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  Vendors: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  Equipment: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-100",
  Documents: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100",
  Reminders: "bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100",
};
const LATE_STYLE = "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100";
const pill = (e: CalendarEvent) => (e.late ? LATE_STYLE : KIND_STYLE[e.kind]);

function EventRow({ e, testId, onRemove }: { e: CalendarEvent; testId: string; onRemove?: (e: CalendarEvent) => void }) {
  return (
    <li data-testid={testId} className="flex items-center gap-3 py-2">
      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", pill(e))}>{e.late ? "Late" : areaLabel(e.kind)}</span>
      <Link href={e.href} className="min-w-0 flex-1 rounded-md text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
        <span className="block truncate font-medium">{e.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{e.detail}</span>
      </Link>
      {e.kind === "Reminders" && onRemove && (
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove reminder ${e.title}`} title="Remove reminder" onClick={() => onRemove(e)}><X /></Button>
      )}
    </li>
  );
}

/** Every date from every service on one calendar: invoices due, licenses expiring, tasks, vendor documents and your reminders. */
export function CalendarPage({ preview, live = false }: { preview?: string; live?: boolean }) {
  const today = useToday();
  const sources = useCalendarSources(today, live);
  const [view, setView] = useState<"month" | "week" | "agenda" | "next">("month");
  const [month, setMonth] = useState<string | null>(null);
  const [kind, setKind] = useState<"all" | EventKind>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const reminders = useReminders();
  const saveToDocuments = useSaveToDocuments("Calendar", "/app/calendar");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Calendar", "/app/calendar");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const [window, setWindow] = useState<30 | 60 | 90>(60);

  const removeReminder = (e: CalendarEvent) => {
    const r = reminders.find((x) => x.id === e.id);
    if (!r) return;
    saveReminders(clearReminder(reminders, r.id));
    setNotice({ text: `Reminder removed: ${r.text}`, undo: () => { saveReminders(setReminderOn(reminders, { id: r.id, text: r.text, area: r.area, href: r.href }, r.on)); setNotice(null); } });
  };
  const addReminder = (text: string, day: string) => {
    const id = `rem-note-${Math.random().toString(36).slice(2, 8)}`;
    saveReminders(setReminderOn(reminders, { id, text, area: "Tasks", href: "/app/calendar" }, day));
    setNotice({ text: `Reminder added for ${formatDayShort(day)}: ${text}`, undo: () => { saveReminders(clearReminder(reminders, id)); setNotice(null); } });
  };

  const all = useMemo(() => (today ? buildEvents(sources, today) : []), [sources, today]);
  const events = useMemo(() => (kind === "all" ? all : all.filter((e) => e.kind === kind)), [all, kind]);
  const days = useMemo(() => byDay(events), [events]);

  if (!today) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const shownMonth = month ?? monthOf(today);
  const grid = monthGrid(shownMonth);
  const chosen = selected ?? today;
  const weekStart = addDays(chosen, -new Date(`${chosen}T00:00:00Z`).getUTCDay());
  const chosenEvents = days.get(chosen) ?? [];
  const upcoming = agenda(events, today, window);
  const late = upcoming.filter((e) => e.late);
  const ahead = upcoming.filter((e) => !e.late);
  const next = nextMonth(events, today);
  const nextEnd = addDays(addMonths(next.month, 1), -1);

  return (
    <div className="space-y-5">
      {notice && (
        <p role="status" aria-live="polite" className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm shadow-panel">
          <span className="min-w-0 flex-1 truncate">{notice.text}</span>
          {notice.undo && <Button type="button" size="sm" variant="outline" onClick={notice.undo}>Undo</Button>}
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Dismiss" onClick={() => setNotice(null)}><X /></Button>
        </p>
      )}
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Calendar" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted-foreground">Everything with a date, from every service, in one place.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as "all" | EventKind)}>
            <SelectTrigger aria-label="Show on the calendar" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everything</SelectItem>
              {EVENT_KINDS.map((k) => <SelectItem key={k} value={k}>{areaLabel(k)}</SelectItem>)}
            </SelectContent>
          </Select>
          {view === "agenda" && (
            <Select value={String(window)} onValueChange={(v) => setWindow(Number(v) as 30 | 60 | 90)}>
              <SelectTrigger aria-label="Agenda length" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>{[30, 60, 90].map((n) => <SelectItem key={n} value={String(n)}>Next {n} days</SelectItem>)}</SelectContent>
            </Select>
          )}
          <ActionsMenu actions={[
            { label: "Save", icon: <Save />, disabled: events.length === 0, onSelect: async () => setNotice({ text: (await saveToDocuments(`Calendar, next ${window} days`, textToPdf(agendaText(events, today, window)), `calendar-next-${window}-days-${today}.pdf`)).message }) },
            { label: "Send", icon: <Send />, disabled: events.length === 0, onSelect: () => sendFile({ title: `Calendar, next ${window} days`, fileName: `calendar-next-${window}-days-${today}.pdf`, data: textToPdf(agendaText(events, today, window)) }) },
            { label: "Download .ics", icon: <CalendarPlus />, disabled: events.length === 0, onSelect: () => downloadText(toIcs(events.filter((e) => !e.late).map((e) => ({ uid: e.id, day: e.day, summary: e.title, description: e.detail })), today), `adflo-calendar-${today}.ics`, "text/calendar") },
          ]} />
          {sendDialog}
          <div role="tablist" aria-label="Calendar view" className="flex rounded-[10px] border bg-card p-0.5">
            {CALENDAR_VIEWS.map((v) => (
              <button
                key={v} type="button" role="tab" aria-selected={view === v} tabIndex={view === v ? 0 : -1} onClick={() => setView(v)}
                onKeyDown={(e) => onTabKeyDown(e, (n) => setView(CALENDAR_VIEWS[n]))}
                className={cn("rounded-lg px-3 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", view === v ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {{ month: "Month", week: "Week", agenda: "Agenda", next: "Next month" }[v]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {preview && <PreviewNote>{preview}</PreviewNote>}

      {view === "next" ? (
        <section aria-label="Next month" className="space-y-5">
          <div className="rounded-2xl border bg-card p-4 shadow-panel" data-testid="next-month-summary">
            <h2 className="text-lg font-semibold">{next.label}</h2>
            <p className="text-sm text-muted-foreground">
              {next.total === 0 ? "Nothing is due yet." : `${next.total} ${next.total === 1 ? "item" : "items"} coming up, by week.`}
            </p>
            {next.total > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Items by kind">
                {EVENT_KINDS.filter((k) => next.byKind[k]).map((k) => (
                  <li key={k} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", KIND_STYLE[k])}>{areaLabel(k)} {next.byKind[k]}</li>
                ))}
              </ul>
            )}
          </div>
          {next.total === 0 ? (
            <div className="rounded-2xl border bg-card p-8 text-center shadow-panel" data-testid="next-month-empty">
              <h2 className="text-lg font-semibold">Nothing due in {next.label}</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Invoices due, licenses expiring, tasks, vendor documents and reminders dated next month show here as you add them.</p>
            </div>
          ) : (
            next.weeks.map((w) => (
              <div key={w.start} className="rounded-2xl border bg-card p-4 shadow-panel" data-testid="next-month-week">
                <h2 className="text-base font-semibold">{formatDayShort(w.start < next.month ? next.month : w.start)} to {formatDayShort(w.end > nextEnd ? nextEnd : w.end)}</h2>
                {[...byDay(w.events)].map(([day, list]) => (
                  <div key={day} className="mt-2">
                    <h3 className="text-xs font-medium text-muted-foreground">{formatDayLong(day)}</h3>
                    <ul className="divide-y">{list.map((e) => <EventRow key={e.id} e={e} testId="next-month-event" onRemove={removeReminder} />)}</ul>
                  </div>
                ))}
              </div>
            ))
          )}
        </section>
      ) : view === "week" ? (
        <section aria-label="Week" className="space-y-3" data-testid="week-view">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{formatDayShort(weekStart)} to {formatDayShort(addDays(weekStart, 6))}</h2>
            <div className="flex items-center gap-1">
              <Button type="button" size="icon-sm" variant="outline" aria-label="Previous week" onClick={() => setSelected(addDays(weekStart, -7))}><ChevronLeft /></Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setSelected(null)}>This week</Button>
              <Button type="button" size="icon-sm" variant="outline" aria-label="Next week" onClick={() => setSelected(addDays(weekStart, 7))}><ChevronRight /></Button>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((day) => {
              const list = days.get(day) ?? [];
              return (
                <div key={day} data-testid="week-day" className={cn("rounded-xl border bg-card p-2 shadow-panel", day === today && "ring-2 ring-primary/40")}>
                  <h3 className="text-xs font-semibold text-muted-foreground">{formatDayShort(day)}{day === today ? " · Today" : ""}</h3>
                  {list.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">Nothing due</p> : <ul className="mt-1 divide-y">{list.map((e) => <EventRow key={e.id} e={e} testId="week-event" onRemove={removeReminder} />)}</ul>}
                </div>
              );
            })}
          </div>
        </section>
      ) : view === "month" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-label="Month" className="rounded-2xl border bg-card p-3 shadow-panel sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold" data-testid="calendar-month">{monthLabel(shownMonth)}</h2>
              <div className="flex items-center gap-1">
                <Button type="button" size="icon-sm" variant="outline" aria-label="Previous month" onClick={() => setMonth(addMonths(shownMonth, -1))}><ChevronLeft /></Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setMonth(null); setSelected(null); }}>Today</Button>
                <Button type="button" size="icon-sm" variant="outline" aria-label="Next month" onClick={() => setMonth(addMonths(shownMonth, 1))}><ChevronRight /></Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border text-xs">
              {WEEKDAYS.map((d) => <div key={d} className="bg-muted px-1 py-1.5 text-center font-medium text-muted-foreground">{d}</div>)}
              {grid.flat().map(({ day, inMonth }) => {
                const list = days.get(day) ?? [];
                const isToday = day === today;
                return (
                  <button
                    key={day} type="button" onClick={() => setSelected(day)} data-testid="calendar-day" data-day={day}
                    aria-pressed={chosen === day}
                    aria-label={`${formatDayLong(day)}, ${list.length === 0 ? "nothing due" : `${list.length} ${list.length === 1 ? "item" : "items"}`}`}
                    className={cn("flex min-h-16 flex-col gap-1 bg-card p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-24 sm:p-1.5", !inMonth && "bg-muted/40 text-muted-foreground", chosen === day && "ring-2 ring-inset ring-primary")}
                  >
                    <span className={cn("grid size-6 place-items-center rounded-full text-xs font-medium", isToday && "bg-primary text-primary-foreground")}>{Number(day.slice(8))}</span>
                    <span className="hidden flex-col gap-0.5 sm:flex">
                      {list.slice(0, 2).map((e) => <span key={e.id} data-testid="calendar-pill" className={cn("truncate rounded px-1 py-0.5 text-xs leading-tight", pill(e))}>{e.title}</span>)}
                      {list.length > 2 && <span className="px-1 text-xs text-muted-foreground">+{list.length - 2} more</span>}
                    </span>
                    {list.length > 0 && <span className="flex gap-0.5 sm:hidden" aria-hidden>{list.slice(0, 4).map((e) => <span key={e.id} className={cn("size-1.5 rounded-full", e.late ? "bg-red-500" : "bg-primary")} />)}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          <aside aria-label="Selected day" className="rounded-2xl border bg-card p-4 shadow-panel">
            <h2 className="text-base font-semibold" data-testid="calendar-selected">{chosen === today ? "Today" : formatDayLong(chosen)}</h2>
            {chosen === today && <p className="text-xs text-muted-foreground">{formatDayLong(today)}</p>}
            {chosenEvents.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nothing is due on this day.</p>
            ) : (
              <ul className="mt-2 divide-y">{chosenEvents.map((e) => <EventRow key={e.id} e={e} testId="calendar-day-event" onRemove={removeReminder} />)}</ul>
            )}
            <form
              className="mt-3 flex gap-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const text = note.trim();
                if (!text) return;
                addReminder(text, chosen);
                setNote("");
              }}
            >
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a reminder for this day" aria-label="Add a reminder for this day" maxLength={160} className="h-9" />
              <Button type="submit" size="sm" disabled={!note.trim()}>Add</Button>
            </form>
          </aside>
        </div>
      ) : (
        <section aria-label="Agenda" className="space-y-5">
          {upcoming.length === 0 ? (
            <div className="rounded-2xl border bg-card p-8 text-center shadow-panel" data-testid="agenda-empty">
              <h2 className="text-lg font-semibold">Nothing coming up</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Invoices due, licenses expiring, tasks and reminders for the next {window} days show here.</p>
            </div>
          ) : (
            <>
              {late.length > 0 && (
                <div className="rounded-2xl border border-red-200 bg-card p-4 shadow-panel">
                  <h2 className="text-base font-semibold text-red-700">Late</h2>
                  <ul className="mt-1 divide-y">{late.map((e) => <EventRow key={e.id} e={e} testId="agenda-event" onRemove={removeReminder} />)}</ul>
                </div>
              )}
              {[...byDay(ahead)].map(([day, list]) => (
                <div key={day} className="rounded-2xl border bg-card p-4 shadow-panel">
                  <h2 className="text-base font-semibold">{day === today ? `Today, ${formatDayLong(day)}` : formatDayLong(day)}</h2>
                  <ul className="mt-1 divide-y">{list.map((e) => <EventRow key={e.id} e={e} testId="agenda-event" onRemove={removeReminder} />)}</ul>
                </div>
              ))}
            </>
          )}
        </section>
      )}

      <CalendarFeedCard />
    </div>
  );
}
