"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviewNote } from "@/components/ui/preview-note";
import {
  AGENTS, PLANNED_SEATS, PRIORITIES, STATUSES, STATUS_LABEL, agentById, boardSummary, dueLabel, daysLeft, sortBoard,
  type Agent, type AgentId, type Assignment, type AssignmentInput,
} from "@/lib/control/ai-team";

const FIELD = "h-9 rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30";
const AREA = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30";
const titleOf = (id: string) => (id === "kyle" ? "Kyle" : agentById(id)?.title ?? id);

interface Turn { role: "user" | "assistant"; content: string; proposals?: AssignmentInput[] }

/** The AI operations team: the roster, the assignment board and a conversation with each seat. Owner only. */
export function AiTeamPage({ assignments, today, canEdit, sample, configured, problem }: { assignments: Assignment[]; today: string; canEdit: boolean; sample?: boolean; configured: boolean; problem?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState<AgentId | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<AgentId | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const summary = boardSummary(assignments, today);
  const board = sortBoard(assignments).filter((a) => (filter === "all" || a.agent === filter) && (showDone ? true : a.status !== "done"));

  async function call(url: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const json = await res.json().catch(() => null);
      if (res.ok) { router.refresh(); return true; }
      setMessage(json?.error?.message ?? "Could not save. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(false); }
    return false;
  }

  const counts = (id: AgentId) => assignments.filter((a) => a.agent === id && a.status !== "done").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AI team</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Five seats that plan, analyse and draft for AdFlo. They work from the live revenue figures and the open work below, and they say when a number is missing instead of guessing.
          They cannot spend, send or publish anything: you do that, and anything they propose waits for you.
        </p>
      </div>
      {sample && <PreviewNote>Preview with sample figures. With the database connected, the Owner can ask the team questions and keep the board here.</PreviewNote>}
      {!sample && !configured && <PreviewNote>Set ANTHROPIC_API_KEY on the server to let the seats answer. The board works without it.</PreviewNote>}
      {problem && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">The assignment board could not be read ({problem}). The seats still answer, but nothing can be saved until this is fixed.</p>}
      {message && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{message}</p>}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Board summary">
        {[
          ["Open", summary.open, ""], ["Late", summary.late, summary.late ? "text-red-700" : ""],
          ["Blocked", summary.blocked, summary.blocked ? "text-amber-800" : ""], ["Without a deadline", summary.undated, ""],
        ].map(([label, n, tone]) => (
          <div key={label as string} className="rounded-2xl border bg-card px-4 py-3 shadow-panel">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${tone}`}>{n}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="roster" className="space-y-3">
        <h2 id="roster" className="text-lg font-semibold">The team</h2>
        <ul className="grid gap-3 lg:grid-cols-2" data-testid="roster">
          {AGENTS.map((a) => (
            <li key={a.id} className="rounded-2xl border bg-card p-4 shadow-panel" data-testid="agent-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">{a.team}</p>
                  <h3 className="font-semibold">{a.title}</h3>
                </div>
                <Badge variant={counts(a.id) ? "default" : "muted"}>{counts(a.id)} open</Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{a.purpose}</p>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-medium text-primary">What this seat owns and where it stops</summary>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div><p className="text-xs font-medium text-muted-foreground">Owns</p><ul className="mt-1 list-disc space-y-1 pl-4">{a.owns.map((o) => <li key={o}>{o}</li>)}</ul></div>
                  <div><p className="text-xs font-medium text-muted-foreground">Limits</p><ul className="mt-1 list-disc space-y-1 pl-4">{a.limits.map((o) => <li key={o}>{o}</li>)}</ul></div>
                </div>
                <div className="mt-3"><p className="text-xs font-medium text-muted-foreground">Works with</p>
                  <ul className="mt-1 space-y-1">{Object.entries(a.worksWith).map(([id, why]) => <li key={id}><span className="font-medium">{titleOf(id)}</span>: {why}</li>)}</ul>
                </div>
              </details>
              {canEdit && <div className="mt-3"><Button size="sm" variant={open === a.id ? "secondary" : "outline"} aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? "Close conversation" : `Ask ${a.title}`}</Button></div>}
              {open === a.id && <Conversation agent={a} today={today} configured={configured} saveError={message} onAdd={(p) => call("/api/control/ai-team/assignments", "POST", p)} busy={busy} />}
            </li>
          ))}
        </ul>
        <div className="rounded-2xl border border-dashed p-4">
          <p className="text-sm font-medium">Planned seats</p>
          <p className="text-xs text-muted-foreground">Not active. Each is added when the work before it has produced enough to justify it.</p>
          <ul className="mt-2 divide-y text-sm">{PLANNED_SEATS.map((s) => <li key={s.title} className="py-2"><span className="font-medium">{s.title}</span> <span className="text-muted-foreground">({s.team}): {s.why}</span></li>)}</ul>
        </div>
      </section>

      <section aria-labelledby="board" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="board" className="text-lg font-semibold">Assignment board</h2>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Seat
              <select className={FIELD} value={filter} onChange={(e) => setFilter(e.target.value as AgentId | "all")} aria-label="Filter by seat">
                <option value="all">All seats</option>{AGENTS.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show done</label>
          </div>
        </div>
        {canEdit && <NewAssignment today={today} busy={busy} error={message} onAdd={(p) => call("/api/control/ai-team/assignments", "POST", p)} />}
        {board.length === 0 ? (
          <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">{assignments.length ? "Nothing matches." : "Nothing on the board yet. Hand the Operations Assistant your first priority."}</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card shadow-panel" data-testid="board">
            {board.map((a) => <Row key={a.id} a={a} today={today} canEdit={canEdit} busy={busy} onPatch={(patch) => call(`/api/control/ai-team/assignments/${a.id}`, "PATCH", patch)} onDelete={() => call(`/api/control/ai-team/assignments/${a.id}`, "DELETE")} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function Row({ a, today, canEdit, busy, onPatch, onDelete }: { a: Assignment; today: string; canEdit: boolean; busy: boolean; onPatch: (p: Record<string, unknown>) => Promise<boolean>; onDelete: () => Promise<boolean> }) {
  const [outcome, setOutcome] = useState(a.outcome);
  const d = daysLeft(a, today);
  const tone = a.status === "blocked" ? "warning" : d !== null && d < 0 ? "danger" : a.status === "done" ? "success" : "muted";
  return (
    <li className="space-y-2 px-4 py-3" data-testid="board-row">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{a.title}{a.priority === "high" && <span className="ml-2 text-xs font-semibold text-red-700">High priority</span>}</p>
          <p className="text-xs text-muted-foreground">{titleOf(a.agent)} · from {titleOf(a.from)}</p>
        </div>
        <Badge variant={tone}>{a.status === "done" ? "Done" : a.status === "blocked" ? `Blocked · ${dueLabel(a, today)}` : `${STATUS_LABEL[a.status]} · ${dueLabel(a, today)}`}</Badge>
      </div>
      {a.brief && <details className="text-sm"><summary className="cursor-pointer text-primary">Brief</summary><p className="mt-1 whitespace-pre-wrap text-muted-foreground">{a.brief}</p></details>}
      {a.outcome && a.status === "done" && <p className="whitespace-pre-wrap text-sm"><span className="font-medium">Outcome: </span>{a.outcome}</p>}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <select className={FIELD} value={a.status} disabled={busy} aria-label={`Status of ${a.title}`} onChange={(e) => onPatch({ status: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <input type="date" className={FIELD} defaultValue={a.dueOn ?? ""} disabled={busy} aria-label={`Deadline for ${a.title}`} onChange={(e) => onPatch({ dueOn: e.target.value || null })} />
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onPatch({ priority: a.priority === "high" ? "normal" : "high" })}>{a.priority === "high" ? "Lower priority" : "Make high priority"}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm(`Remove "${a.title}" from the board?`)) void onDelete(); }}>Remove</Button>
        </div>
      )}
      {canEdit && a.status === "done" && (
        <div className="flex gap-2">
          <Input value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What came of it" aria-label={`Outcome of ${a.title}`} maxLength={4000} />
          <Button size="sm" variant="outline" disabled={busy || outcome === a.outcome} onClick={() => onPatch({ outcome })}>Save outcome</Button>
        </div>
      )}
    </li>
  );
}

function NewAssignment({ today, busy, error, onAdd }: { today: string; busy: boolean; error: string; onAdd: (p: AssignmentInput) => Promise<boolean> }) {
  const [f, setF] = useState({ agent: "operations" as AgentId, title: "", brief: "", dueOn: "", priority: "normal" as AssignmentInput["priority"] });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await onAdd({ agent: f.agent, title: f.title, brief: f.brief, dueOn: f.dueOn || null, priority: f.priority, from: "kyle" })) setF({ ...f, title: "", brief: "", dueOn: "" });
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-card p-4 shadow-panel" aria-label="New assignment">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem_9rem]">
        <div className="space-y-1"><Label htmlFor="as-title">Hand off</Label><Input id="as-title" value={f.title} maxLength={140} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="What needs doing" required /></div>
        <div className="space-y-1"><Label htmlFor="as-agent">To</Label>
          <select id="as-agent" className={`${FIELD} w-full`} value={f.agent} onChange={(e) => setF({ ...f, agent: e.target.value as AgentId })}>{AGENTS.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></div>
        <div className="space-y-1"><Label htmlFor="as-due">Deadline</Label><Input id="as-due" type="date" min={today} value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} /></div>
      </div>
      <div className="space-y-1"><Label htmlFor="as-brief">Brief</Label><textarea id="as-brief" className={AREA} rows={3} maxLength={4000} value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} placeholder="Why it matters, what done looks like, what to use" /></div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.priority === "high"} onChange={(e) => setF({ ...f, priority: e.target.checked ? PRIORITIES[1] : PRIORITIES[0] })} />High priority</label>
        <Button type="submit" disabled={busy || !f.title.trim()}>{busy ? "Adding" : "Add to board"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

function Conversation({ agent, today, configured, saveError, onAdd, busy }: { agent: Agent; today: string; configured: boolean; saveError: string; onAdd: (p: AssignmentInput) => Promise<boolean>; busy: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  async function send(content: string) {
    const q = content.trim();
    if (!q || thinking) return;
    const next: Turn[] = [...turns, { role: "user", content: q }];
    setTurns(next); setText(""); setError(""); setThinking(true);
    try {
      const res = await fetch("/api/control/ai-team/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agent: agent.id, messages: next.map((t) => ({ role: t.role, content: t.content })) }) });
      const json = await res.json().catch(() => null);
      if (res.ok) setTurns([...next, { role: "assistant", content: json.data.reply, proposals: json.data.proposals }]);
      else setError(json?.error?.message ?? "No answer. Try again.");
    } catch { setError("Could not reach the server. Try again."); } finally { setThinking(false); setTimeout(() => endRef.current?.scrollIntoView({ block: "nearest" }), 0); }
  }

  async function approve(ti: number, pi: number) {
    const p = turns[ti].proposals?.[pi];
    if (!p) return;
    if (await onAdd(p)) setTurns((ts) => ts.map((t, i) => (i === ti ? { ...t, proposals: t.proposals?.filter((_, j) => j !== pi) } : t)));
  }

  return (
    <div className="mt-4 space-y-3 border-t pt-4" aria-label={`Conversation with ${agent.title}`}>
      {!configured && <p className="text-sm text-muted-foreground">The server has no model key yet, so this seat cannot answer.</p>}
      {turns.length === 0 && (
        <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Start with</p>
          <ul className="space-y-1">{agent.starters.map((s) => <li key={s}><button type="button" className="text-left text-sm text-primary hover:underline" onClick={() => setText(s)}>{s}</button></li>)}</ul></div>
      )}
      <ol className="space-y-3">
        {turns.map((t, i) => (
          <li key={i} className={t.role === "user" ? "ml-8 rounded-xl bg-muted/50 px-3 py-2 text-sm" : "space-y-2 text-sm"}>
            <p className="whitespace-pre-wrap">{t.content}</p>
            {t.proposals?.map((p, j) => (
              <div key={j} className="rounded-xl border bg-card p-3" data-testid="proposal">
                <p className="text-xs text-muted-foreground">Proposed for {titleOf(p.agent)}{p.dueOn ? ` · due ${p.dueOn}` : " · no deadline"}{p.priority === "high" ? " · high priority" : ""}</p>
                <p className="font-medium">{p.title}</p>
                {p.brief && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{p.brief}</p>}
                <Button size="sm" className="mt-2" disabled={busy} onClick={() => approve(i, j)}>{busy ? "Adding" : "Add to board"}</Button>
              </div>
            ))}
          </li>
        ))}
      </ol>
      {thinking && <p role="status" className="text-sm text-muted-foreground">{agent.title} is working on it.</p>}
      {(error || saveError) && <p role="alert" className="text-sm text-destructive">{error || saveError}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="space-y-2">
        <textarea className={AREA} rows={3} value={text} maxLength={6000} aria-label={`Message to ${agent.title}`} placeholder={`Ask the ${agent.title}. Today is ${today}.`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(text); } }} disabled={!configured} />
        <div className="flex justify-between"><span className="text-xs text-muted-foreground">Ctrl or Cmd + Enter to send. Conversations are not saved.</span><Button type="submit" size="sm" disabled={thinking || !text.trim() || !configured}>Send</Button></div>
      </form>
      <div ref={endRef} />
    </div>
  );
}
