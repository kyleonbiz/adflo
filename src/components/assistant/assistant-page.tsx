"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send, Sparkles } from "lucide-react";
import { useToday } from "@/components/modules/use-today";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAudit } from "@/components/audit/use-audit";
import { parseDirect, runDirect, type DirectAction, type DirectResult } from "@/lib/assistant/direct";
import { greeting, respond, type Link as ChatLink, type Turn } from "@/lib/assistant/engine";
import { starterForms } from "@/lib/forms/starter-forms";
import { useDashboardSources } from "@/lib/records/sources";
import { emptySources } from "@/lib/reporting/logic";
import { datasetToXlsx } from "@/lib/datasets/xlsx";
import { toCsv } from "@/lib/csv";
import { downloadBlob } from "@/components/reporting/materials";
import { saveReminders, useReminders } from "@/lib/reminders/storage";
import { newTodoId } from "@/lib/todos/logic";
import { saveTodos, useTodos } from "@/lib/todos/storage";
import { ProposalCard, type ProposalState } from "@/components/assistant/proposal-card";
import { applyProposal, type AnyProposal } from "@/lib/assistant/proposal";
import { applyChange, previewOutward, type ChangeProposal, type ChangeService } from "@/lib/assistant/change";
import { invoiceMailto } from "@/lib/invoices/share";
import { publicOrigin } from "@/lib/public-origin";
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

function Chat({ today }: { today: string }) {
  const stored = useSetupConfig();
  const todos = useTodos();
  const reminders = useReminders();
  const audit = useAudit();
  const live = useDashboardSources(today);
  /** Undo for the actions Addy took itself, by turn number; `undone` marks the ones already used. */
  const [undoers, setUndoers] = useState<Record<number, () => void>>({});
  const [undone, setUndone] = useState<Set<number>>(new Set());
  const [turns, setTurns] = useState<Turn[]>(() => [greeting(stored ?? emptyConfig())]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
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
  const AREA = { contacts: "Contacts", vendors: "Vendors", invoices: "Invoices", licenses: "Licenses", equipment: "Equipment", projects: "Tasks" } as const;
  type Row = { id: string };
  const setters = { invoices: setInvoices, licenses: setLicenses, equipment: setEquipment, contacts: setContacts, vendors: setVendors, projects: setProjects } as unknown as Record<ChangeService, (f: (prev: Row[] | null) => Row[]) => void>;
  /** Puts `to` in place of the record with this id; a null `to` removes it, and a missing record is added back (that is how Undo restores a delete). */
  const put = (service: ChangeService, id: string, to: Row | null) => setters[service]((prev) => {
    const list = prev ?? [];
    if (to === null) return list.filter((x) => x.id !== id);
    return list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? to : x)) : [...list, to];
  });
  /** A change to a record that exists: found by name now, written like the module's own button would, and put back by Undo. */
  /** Emails the invoice from AdFlo. The server finds the invoice and its client address itself. If email is not switched on, it opens the owner's own mail app instead, like the Invoices page does. Nothing is saved unless the email goes out (or the mail app opens). */
  const sendInvoiceEmail = async (p: ChangeProposal, r: Extract<ReturnType<typeof applyChange>, { ok: true }>) => {
    if (!r.email) return;
    setP(p.id, { status: "sending" });
    let via: "server" | "mail-app" = "server";
    try {
      const res = await fetch("/api/invoices/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoiceId: r.email.invoiceId }) });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: { code?: string; message?: string } } | null;
      if (res.ok && body?.ok) via = "server";
      else if (res.status === 503 || body?.error?.code === "unavailable") via = "mail-app";
      else { setP(p.id, { status: "failed", error: body?.error?.message ?? "The email could not be sent. Nothing was sent." }); return; }
    } catch {
      setP(p.id, { status: "failed", error: "I could not reach the server, so I cannot tell whether it went out. Check your sent invoices before trying again." });
      return;
    }
    if (via === "mail-app") window.location.assign(invoiceMailto(r.before as Invoice, publicOrigin()));
    put(r.service, r.id, r.after as Row | null);
    audit(via === "server" ? "emailed (approved Addy's proposal)" : "opened an email for (approved Addy's proposal)", `invoice ${r.email.number} to ${r.email.to}`, "Invoices", "/app/invoices");
    setP(p.id, { status: "approved", noUndo: true, undone: false, text: via === "server" ? `${r.email.number} emailed to ${r.email.to}. It cannot be unsent.` : `Email is not switched on for this workspace, so I opened your email app with ${r.email.number} ready for ${r.email.to}. Press Send there.` });
  };
  const approveChange = (p: ChangeProposal) => {
    const r = applyChange(p, {
      today, now: nowMs(), invoices: invoices ?? [], licenses: licenses ?? [], equipment: equipment ?? [], contacts: contacts ?? [], vendors: vendors ?? [], projects: projects ?? [],
      newId: (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`,
    });
    if (!r.ok) { setP(p.id, { status: "failed", error: r.error }); return; }
    if (r.email) { void sendInvoiceEmail(p, r); return; }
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

  const addRules = (input: string) => {
    setTurns((t) => [...t, ...respond(stored ?? emptyConfig(), input).turns]);
  };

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

  const send = async (input: string) => {
    const message = input.trim();
    if (!message || busy) return;
    setText("");
    const direct = parseDirect(message, today);
    if (direct) { countQuickAction(); runLocally(message, direct); return; }
    // "Invoice Acme $1,200 due Friday": read by fixed rules into a proposal to approve, so it works with or without the AI model.
    const invoice = invoiceRuleTurn(message, today, nowMs(), newProposalId);
    if (invoice) { countQuickAction(); setTurns((t) => [...t, { role: "user", text: message }, invoice]); return; }
    // "Add Jane Roe as a lead" / "add Ridgeline Supply as a vendor": the same, for contacts and vendors.
    const party = partyRuleTurn(message, nowMs(), newProposalId);
    if (party) { countQuickAction(); setTurns((t) => [...t, { role: "user", text: message }, party]); return; }
    // "Start a project called…", "add my contractor license, expires March 3", "add a truck: …": opens that form with the details in.
    const record = recordRuleTurn(message, today);
    if (record) { countQuickAction(); setTurns((t) => [...t, { role: "user", text: message }, record]); return; }
    // Rules first: plain requests (open a form, what is left, help) are answered here at no cost. Only the rest goes to the model.
    const rule = respond(stored ?? emptyConfig(), message);
    if (rule.matched || llm === false) { if (rule.matched) countQuickAction(); setTurns((t) => [...t, ...rule.turns]); return; }

    const next: Turn[] = [...turns, { role: "user", text: message }];
    setTurns(next);
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.map((t) => ({ role: t.role, content: t.text })), config: stored ?? emptyConfig(), today, snapshot: loadingRecords ? null : buildSnapshot({ ...live, contacts: contacts ?? live.contacts }, today) }),
      });
      if (res.status === 501) {
        setLlm(false);
        setTurns(turns);
        addRules(message);
        return;
      }
      const body = (await res.json().catch(() => null)) as { ok: boolean; data?: { text: string; links: ChatLink[]; proposals?: AnyProposal[] }; error?: { message: string } } | null;
      if (!res.ok || !body?.ok || !body.data) {
        setTurns([...next, { role: "assistant", text: body?.error?.message ?? "Something went wrong. Please try again." }]);
        return;
      }
      setLlm(true);
      setTurns([...next, { role: "assistant", text: body.data.text, links: body.data.links, proposals: body.data.proposals }]);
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
    <section aria-label="Conversation with Addy" className="flex flex-col rounded-2xl border bg-card shadow-panel">
      <ol aria-live="polite" aria-label="Conversation" className="max-h-[60vh] min-h-72 space-y-3 overflow-y-auto p-4" data-testid="assistant-log">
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
                  onApprove={(name) => approve(p, name)} onReject={() => reject(p)} onUndo={() => undoProposals.current[p.id]?.()}
                  preview={"outward" in p && p.outward ? () => previewOutward(p, { invoices: invoices ?? [] }) : undefined} />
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
        <div ref={end} />
      </ol>
      <div className="space-y-3 border-t p-4">
        {fresh && (
          <ul className="flex flex-wrap gap-2" aria-label="Things to try">
            {["Add a license renewal", "What is due this week?", "Draft an invoice"].map((c) => (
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
          <span data-testid="assistant-mode">{llm === null ? "Addy answers with built-in rules unless the AI model is switched on for your plan." : llm ? "Answering with the AI model." : "Answering with built-in rules."}</span>
          {!fresh && <button type="button" onClick={reset} className="rounded font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">New chat</button>}
        </div>
      </div>
    </section>
  );
}

/** Tells the server a quick (rules-based) action ran, for the usage counter. Fire and forget: it never affects the answer. */
const countQuickAction = () => { void fetch("/api/usage", { method: "POST" }).catch(() => {}); };

/** Q&A and in-module assistant. Uses Claude through /api/assistant when an API key is set; otherwise the built-in rules answer. Claude only proposes: nothing is saved until the owner approves, and account setup stays manual in Settings. */
export function AssistantPage() {
  const today = useToday();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><Sparkles className="size-6 text-primary" aria-hidden /> Addy</h1>
        <p className="text-sm text-muted-foreground">Addy answers questions about AdFlo and your records, and prepares drafts in your services for you to review. You set up your account yourself in Settings.</p>
      </div>
      {today ? <Chat today={today} /> : <Skeleton className="h-96 rounded-2xl" aria-busy="true" />}
    </div>
  );
}
