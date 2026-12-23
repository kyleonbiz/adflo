"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { useToday } from "@/components/modules/use-today";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAudit } from "@/components/audit/use-audit";
import { parseDirect, runDirect, type DirectAction, type DirectResult } from "@/lib/assistant/direct";
import { greeting, respond, type Link as ChatLink, type Turn } from "@/lib/assistant/engine";
import { starterForms } from "@/lib/forms/starter-forms";
import { useDashboardSources } from "@/lib/records/sources";
import { useStoredRecords } from "@/lib/records/storage";
import type { Person } from "@/lib/people/types";
import type { PaperworkDoc } from "@/lib/paperwork/types";
import { emptySources } from "@/lib/reporting/logic";
import { datasetToXlsx } from "@/lib/datasets/xlsx";
import { toCsv } from "@/lib/csv";
import { downloadBlob } from "@/components/reporting/materials";
import { saveReminders, useReminders } from "@/lib/reminders/storage";
import { newTodoId } from "@/lib/todos/logic";
import { saveTodos, useTodos } from "@/lib/todos/storage";
import { ProposalCard, type ProposalState } from "@/components/assistant/proposal-card";
import { applyProposal, type AnyProposal } from "@/lib/assistant/proposal";
import { applyChange, type ChangeProposal, type RecordService } from "@/lib/assistant/change";
import { createTask, type TaskInput } from "@/lib/assistant/make-task";
import type { Equipment } from "@/lib/equipment/types";
import type { License } from "@/lib/licenses/types";
import type { Project } from "@/lib/projects/types";
import type { Contact } from "@/lib/contacts/types";
import type { Invoice } from "@/lib/invoices/types";
import type { Vendor } from "@/lib/vendors/types";
import { fallbackSender } from "@/lib/invoices/sender";
import { invoiceRuleTurn } from "@/lib/assistant/invoice-rule";
import { partyRuleTurn } from "@/lib/assistant/party-rule";
import { recordRuleTurn } from "@/lib/assistant/record-rule";
import { buildSnapshot } from "@/lib/assistant/snapshot";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { useSetupConfig } from "@/lib/setup/storage";
import { emptyConfig } from "@/lib/setup/types";
import { cn } from "@/lib/utils";

/** The clock, read when someone acts or the card draws; a function so the lint rule for pure renders sees no direct call. */
const nowMs = () => Date.now();
const newProposalId = () => `p-${Math.random().toString(36).slice(2, 10)}`;

/** Addy's conversation. `compact` fills its parent (the corner chat) instead of sizing itself (Addy's own page). */
export function AddyChat({ today, prefill, compact = false }: { today: string; prefill?: string; compact?: boolean }) {
  const stored = useSetupConfig();
  const todos = useTodos();
  const reminders = useReminders();
  const audit = useAudit();
  const live = useDashboardSources(today);
  const people = useStoredRecords<Person>("people");
  const paperwork = useStoredRecords<PaperworkDoc>("paperwork");
  /** Undo for the actions Addy took itself, by turn number; `undone` marks the ones already used. */
  const [undoers, setUndoers] = useState<Record<number, () => void>>({});
  const [undone, setUndone] = useState<Set<number>>(new Set());
  const [turns, setTurns] = useState<Turn[]>(() => [greeting(stored ?? emptyConfig())]);
  const [text, setText] = useState(prefill ?? "");
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [turns]);

  const [busy, setBusy] = useState(false);

  // Proposals from Claude: nothing is saved until Approve, and each one can be approved once.
  const loadingRecords = useRecordsLoading();
  const [contacts, setContacts] = useRecordsState<Contact>("contacts");
  const [vendors, setVendors] = useRecordsState<Vendor>("vendors");
  const [invoices, setInvoices] = useRecordsState<Invoice>("invoices");
  const [licenses, setLicenses] = useRecordsState<License>("licenses");
  const [equipment, setEquipment] = useRecordsState<Equipment>("equipment");
  const [projects, setProjects] = useRecordsState<Project>("projects");
  const [pstate, setPstate] = useState<Record<string, ProposalState>>({});
  const setP = (id: string, s: ProposalState) => setPstate((cur) => ({ ...cur, [id]: s }));
  const AREA = { contacts: "Contacts", vendors: "Vendors", invoices: "Invoices", licenses: "Licenses", equipment: "Equipment", projects: "Tasks", calendar: "Calendar" } as const;
  type Row = { id: string };
  const setters = { invoices: setInvoices, licenses: setLicenses, equipment: setEquipment, contacts: setContacts, vendors: setVendors, projects: setProjects } as unknown as Record<RecordService, (f: (prev: Row[] | null) => Row[]) => void>;
  /** Puts `to` in place of the record with this id; a null `to` removes it, and a missing record is added back (that is how Undo restores a delete). */
  const put = (service: RecordService, id: string, to: Row | null) => setters[service]((prev) => {
    const list = prev ?? [];
    if (to === null) return list.filter((x) => x.id !== id);
    return list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? to : x)) : [...list, to];
  });
  /** A change to a record that exists: found by name now, written like the module's own button would, and put back by Undo. */
  const approveChange = (p: ChangeProposal) => {
    const r = applyChange(p, {
      today, now: nowMs(), invoices: invoices ?? [], licenses: licenses ?? [], equipment: equipment ?? [], contacts: contacts ?? [], vendors: vendors ?? [], projects: projects ?? [], reminders,
      newId: (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`,
    });
    if (!r.ok) { setP(p.id, { status: "failed", error: r.error }); return; }
    if (r.service === "calendar") {
      // The calendar's own events are reminders, kept in their own list rather than with the records.
      saveReminders(r.reminders.after);
      audit(r.audit.verb, r.audit.what, r.audit.area, r.audit.href);
      setP(p.id, { status: "approved", text: r.text, undone: false });
      undoProposals.current[p.id] = () => {
        saveReminders(r.reminders.before);
        audit("undid Addy's proposal:", p.title, r.audit.area, r.audit.href);
        setP(p.id, { status: "approved", text: r.text, undone: true });
      };
      return;
    }
    put(r.service, r.id, r.after as Row | null);
    audit(r.audit.verb, r.audit.what, r.audit.area, r.audit.href);
    setP(p.id, { status: "approved", text: r.text, undone: false });
    undoProposals.current[p.id] = () => {
      put(r.service, r.id, r.before as Row);
      audit("undid Addy's proposal:", p.title, r.audit.area, r.audit.href);
      setP(p.id, { status: "approved", text: r.text, undone: true });
    };
  };
  const approve = (p: AnyProposal, businessName?: string) => {
    if (pstate[p.id] && pstate[p.id].status !== "pending" && pstate[p.id].status !== "failed") return;
    if (loadingRecords) { setP(p.id, { status: "failed", error: "Your records are still loading. Try again in a moment." }); return; }
    if ("action" in p) { approveChange(p); return; }
    const r = applyProposal(p, {
      today, now: nowMs(), contacts: contacts ?? [], vendors: vendors ?? [], invoices: invoices ?? [],
      // From details when there is no earlier invoice: remembered, from setup, or the name just typed into the card.
      sender: fallbackSender(stored?.business.name) ?? (businessName && businessName.trim().length >= 2 ? { name: businessName.trim().slice(0, 120), address: "", phone: "", email: "", paymentMethods: [] } : null),
      newId: (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`,
    });
    if (!r.ok) { setP(p.id, { status: "failed", error: r.error, needsBusinessName: r.needs === "businessName" }); return; }
    if (r.kind === "contacts") setContacts((prev) => [...(prev ?? []), r.record]);
    else if (r.kind === "vendors") setVendors((prev) => [...(prev ?? []), r.record]);
    else setInvoices((prev) => [...(prev ?? []), r.record]);
    audit(r.audit.verb, r.audit.what, r.audit.area, r.audit.href);
    setP(p.id, { status: "approved", text: r.text, undone: false });
    undoProposals.current[p.id] = () => {
      const id = r.record.id;
      if (r.kind === "contacts") setContacts((prev) => (prev ?? []).filter((x) => x.id !== id));
      else if (r.kind === "vendors") setVendors((prev) => (prev ?? []).filter((x) => x.id !== id));
      else setInvoices((prev) => (prev ?? []).filter((x) => x.id !== id));
      audit("undid Addy's proposal:", p.title, r.audit.area, r.audit.href);
      setP(p.id, { status: "approved", text: r.text, undone: true });
    };
  };
  const reject = (p: AnyProposal) => {
    audit("rejected Addy's proposal:", p.title, AREA[p.service], `/app/${p.service}`);
    setP(p.id, { status: "rejected" });
  };
  const undoProposals = useRef<Record<string, () => void>>({});
  /** null until the first message; false when the server has no AI key, so the built-in rules answer. */
  const [llm, setLlm] = useState<boolean | null>(null);
  /** True while the AI model is failing (down, key rejected, no credit): Addy is answering with her built-in rules, and the footer says so. */
  const [degraded, setDegraded] = useState(false);

  /** The few things Addy does itself (to-do, reminder, tick off). Handled here so they work whether or not the AI model is on. */
  const runLocally = (message: string, action: DirectAction) => {
    const r: DirectResult = runDirect(action, { todos, reminders, today, newId: newTodoId, sources: { ...emptySources(), ...live, forms: starterForms() } });
    if (r.todos) saveTodos(r.todos);
    if (r.reminders) saveReminders(r.reminders);
    if (r.todos || r.reminders) {
      if (action.kind === "todo") audit("asked Addy to add", `"${action.title}" to today's to-do list`, "Tasks", "/app/overview");
      else if (action.kind === "remind") audit("asked Addy to set a reminder:", action.title, "Tasks", "/app/calendar");
      else if (action.kind === "done") audit("asked Addy to tick off", action.query, "Tasks", "/app/overview");
    }
    const at = turns.length + 1; // the user's message comes first, then this reply
    const back = r.undo;
    if (back) {
      setUndoers((u) => ({
        ...u,
        [at]: () => {
          if (back.todos) saveTodos(back.todos);
          if (back.reminders) saveReminders(back.reminders);
          setUndone((s) => new Set(s).add(at));
        },
      }));
    }
    setTurns((t) => [...t, { role: "user", text: message }, { role: "assistant", text: r.text, links: r.link ? [r.link] : undefined, download: r.download }]);
  };

  /** The built-in rules: the safety net for when the AI model is not available (no key, not in the plan, over the month's limit, or down). They read a fixed set of plain requests, so they are not how Addy normally talks. */
  const answerWithRules = (message: string, note?: string) => {
    const direct = parseDirect(message, today);
    if (direct) { countQuickAction(); runLocally(message, direct); }
    else {
      const invoice = invoiceRuleTurn(message, today, nowMs(), newProposalId);
      const party = invoice ? null : partyRuleTurn(message, nowMs(), newProposalId);
      const record = invoice || party ? null : recordRuleTurn(message, today);
      const made = invoice ?? party ?? record;
      if (made) { countQuickAction(); setTurns((t) => [...t, { role: "user", text: message }, made]); }
      else {
        const rule = respond(stored ?? emptyConfig(), message);
        if (rule.matched) countQuickAction();
        setTurns((t) => [...t, ...rule.turns]);
      }
    }
    // The notice goes right after the owner's message, ahead of the answer, so the conversation reads in order.
    if (note) setTurns((t) => { const at = t.map((x) => x.role).lastIndexOf("user") + 1; return [...t.slice(0, at), { role: "assistant", text: note }, ...t.slice(at)]; });
  };

  /** To-dos, reminders, tick-offs and reports the model asked for. They run here, on the owner's own lists, and one Undo puts the lists back. */
  const runQuick = (actions: DirectAction[], at: number, tasks: TaskInput[] = []) => {
    let nextTodos = todos;
    let nextReminders = reminders;
    const lines: string[] = [];
    let link: ChatLink | undefined;
    let download: DirectResult["download"];
    for (const action of actions) {
      const r = runDirect(action, { todos: nextTodos, reminders: nextReminders, today, newId: newTodoId, sources: { ...emptySources(), ...live, forms: starterForms() } });
      const changed = !!(r.todos || r.reminders);
      if (r.todos) nextTodos = r.todos;
      if (r.reminders) nextReminders = r.reminders;
      if (changed) {
        if (action.kind === "todo") audit("asked Addy to add", `"${action.title}" to today's to-do list`, "Tasks", "/app/overview");
        else if (action.kind === "remind") audit("asked Addy to set a reminder:", action.title, "Tasks", "/app/calendar");
        else if (action.kind === "done") audit("asked Addy to tick off", action.query, "Tasks", "/app/overview");
      }
      // What the model says covers what it did. Add the app's own words only for a report, or when nothing changed (too far away, no match).
      if (action.kind === "report" || !changed) lines.push(r.text);
      if (r.link) link = r.link;
      if (r.download) download = r.download;
    }
    // Tasks for the Tasks module: created right away, the way the Tasks page's own form would, and put back by the same Undo.
    const startProjects = projects ?? []; // null only means nothing has been saved yet
    let nextProjects = startProjects;
    for (const t of tasks) {
      if (loadingRecords) { lines.push("Your records are still loading, so I could not create the task. Try again in a moment."); continue; }
      const made = createTask(nextProjects, t, today, () => `t-${Math.random().toString(36).slice(2, 10)}`);
      if (made.ok) { nextProjects = made.projects; audit("asked Addy to create the task", made.title, "Tasks", "/app/projects"); }
      else lines.push(made.error);
    }
    const before = { todos, reminders, projects: startProjects };
    if (nextTodos !== todos) saveTodos(nextTodos);
    if (nextReminders !== reminders) saveReminders(nextReminders);
    if (nextProjects !== startProjects) setProjects(nextProjects);
    if (nextTodos !== todos || nextReminders !== reminders || nextProjects !== startProjects) {
      setUndoers((u) => ({
        ...u,
        [at]: () => {
          if (nextTodos !== before.todos) saveTodos(before.todos);
          if (nextReminders !== before.reminders) saveReminders(before.reminders);
          if (nextProjects !== before.projects) setProjects(before.projects);
          setUndone((x) => new Set(x).add(at));
        },
      }));
    }
    return { lines, link, download };
  };

  const send = async (input: string) => {
    const message = input.trim();
    if (!message || busy) return;
    setText("");
    // Normally every message goes to the AI model, so the owner can just talk. Only when the model is known to be unavailable do the built-in rules answer.
    if (llm === false) { answerWithRules(message); return; }

    const next: Turn[] = [...turns, { role: "user", text: message }];
    setTurns(next);
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.map((t) => ({ role: t.role, content: t.text })), config: stored ?? emptyConfig(), today, snapshot: loadingRecords ? null : buildSnapshot({ ...live, contacts: contacts ?? live.contacts, people: people ?? [], paperwork: paperwork ?? [] }, today) }),
      });
      if (res.status === 501) {
        // Not switched on for this server or plan: use the rules from now on.
        setLlm(false);
        setTurns(turns);
        answerWithRules(message);
        return;
      }
      const body = (await res.json().catch(() => null)) as { ok: boolean; data?: { text: string; links: ChatLink[]; proposals?: AnyProposal[]; actions?: DirectAction[]; tasks?: TaskInput[] }; error?: { code?: string; message: string } } | null;
      if ((res.status === 503 && body?.error?.code === "ai_unavailable") || (res.status === 429 && body?.error?.code !== "rate_limited")) {
        // The model is down, or this month's AI actions are used up: answer this one with the rules and say so. Try the model again next time.
        setTurns(turns);
        const first = !degraded; // say it once, not after every reply
        setDegraded(true);
        answerWithRules(message, first ? (res.status === 429 ? `${body?.error?.message ?? "Your AI actions are used up for now."} I will use my built-in rules until then.` : "I could not reach the AI model just now, so I am using my built-in answers. Simple requests like invoices, contacts, to-dos and reminders still work.") : undefined);
        return;
      }
      if (!res.ok || !body?.ok || !body.data) {
        setTurns([...next, { role: "assistant", text: body?.error?.message ?? "Something went wrong. Please try again." }]);
        return;
      }
      setLlm(true);
      setDegraded(false);
      const at = next.length; // the reply's place in the conversation, for its Undo
      const quick = body.data.actions?.length || body.data.tasks?.length ? runQuick(body.data.actions ?? [], at, body.data.tasks ?? []) : null;
      const links = [...(body.data.links ?? []), ...(quick?.link ? [quick.link] : [])];
      setTurns([...next, { role: "assistant", text: [body.data.text, ...(quick?.lines ?? [])].filter(Boolean).join("\n\n"), links: links.length ? links : undefined, proposals: body.data.proposals, download: quick?.download }]);
    } catch {
      setTurns([...next, { role: "assistant", text: "I could not reach the server. Check your connection and try again." }]);
    } finally {
      setBusy(false);
    }
  };
  const last = turns[turns.length - 1];
  const fresh = turns.length === 1;
  const reset = () => { setTurns([greeting(stored ?? emptyConfig())]); setUndoers({}); setUndone(new Set()); setText(""); };

  return (
    <section aria-label="Conversation with Addy" className={cn("flex flex-col bg-card", compact ? "h-full min-h-0" : "rounded-2xl border shadow-panel")}>
      <ol aria-live="polite" aria-label="Conversation" className={cn("space-y-3 overflow-y-auto", compact ? "min-h-0 flex-1 p-3" : "max-h-[60vh] min-h-72 p-4")} data-testid="assistant-log">
        {turns.map((t, i) => (
          <li key={i} className={cn("flex", t.role === "user" && "justify-end")}>
            <div className={cn("max-w-[85%] space-y-2 rounded-2xl px-4 py-2.5 text-sm", t.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
              <p className="whitespace-pre-line">{t.text}</p>
              {undoers[i] && (
                undone.has(i)
                  ? <p className="text-xs text-muted-foreground" data-testid="undone">Undone.</p>
                  : <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => undoers[i]?.()}>Undo</Button>
              )}
              {t.download && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => downloadBlob(toCsv([t.download!.headers, ...t.download!.rows]), `${t.download!.name}.csv`, "text/csv")}>Save as CSV</Button>
                  <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => downloadBlob(datasetToXlsx({ name: t.download!.name, columns: t.download!.headers.map((name) => ({ name, type: "text" as const, required: false })), rows: t.download!.rows }), `${t.download!.name}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>Save as Excel</Button>
                </div>
              )}
              {t.proposals?.map((p) => (
                <ProposalCard key={p.id} proposal={p} state={pstate[p.id] ?? { status: "pending" }} expired={nowMs() > p.expiresAt}
                  onApprove={(name) => approve(p, name)} onReject={() => reject(p)} onUndo={() => undoProposals.current[p.id]?.()} />
              ))}
              {t.links && t.links.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {t.links.map((l) => <li key={l.href}><Link href={l.href} className="inline-flex h-8 items-center rounded-lg border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-accent">{l.label}</Link></li>)}
                </ul>
              )}
            </div>
          </li>
        ))}
        {busy && <li className="text-xs text-muted-foreground" role="status">Thinking…</li>}
        <li ref={end} aria-hidden="true" className="h-0" />
      </ol>
      <div className={cn("space-y-3 border-t", compact ? "p-3" : "p-4")}>
        {fresh && !(last?.role === "assistant" && last.chips) && (
          <ul className="flex flex-wrap gap-2" aria-label="Things to try">
            {["What needs my attention today?", "What is due this week?", "Who owes me money?"].map((c) => (
              <li key={c}><button type="button" onClick={() => void send(c)} className="h-8 rounded-full border bg-card px-3 text-xs font-medium text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">{c}</button></li>
            ))}
          </ul>
        )}
        {last?.role === "assistant" && last.chips && (
          <ul className="flex flex-wrap gap-2" aria-label="Suggested replies">
            {last.chips.map((c) => <li key={c}><button type="button" onClick={() => void send(c)} className="h-8 rounded-full border bg-card px-3 text-xs font-medium text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">{c}</button></li>)}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="flex gap-2">
          <Input aria-label="Message Addy" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Type a message" />
          <Button type="submit" disabled={!text.trim() || busy}><Send /> <span className="sr-only sm:not-sr-only">Send</span></Button>
        </form>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span data-testid="assistant-mode">{llm === false ? "Answering with built-in rules; the AI model is not switched on for your plan." : degraded ? "The AI model is unavailable right now, so Addy is using built-in rules. Simple requests still work." : "Ask in your own words. Anything that changes your records waits for your Approve."}</span>
          {!fresh && <button type="button" onClick={reset} className="rounded font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">New chat</button>}
        </div>
      </div>
    </section>
  );
}

/** Tells the server a quick (rules-based) action ran, for the usage counter. Fire and forget: it never affects the answer. */
const countQuickAction = () => { void fetch("/api/usage", { method: "POST" }).catch(() => {}); };

/** Q&A and in-module assistant. Uses Claude through /api/assistant when an API key is set; otherwise the built-in rules answer. Claude only proposes: nothing is saved until the owner approves, and account setup stays manual in Settings. */
export function AssistantPage({ prefill }: { prefill?: string }) {
  const today = useToday();
  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Addy" }]} />
      <div className="border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Addy</h1>
        <p className="text-sm text-muted-foreground">Talk to Addy like a colleague who knows AdFlo. Ask how anything works, what is coming up, or tell her what you need done. Anything that changes your records waits for your Approve. You set up your account yourself in Settings.</p>
      </div>
      {today ? <AddyChat today={today} prefill={prefill} /> : <Skeleton className="h-96 rounded-2xl" aria-busy="true" />}
    </div>
  );
}
