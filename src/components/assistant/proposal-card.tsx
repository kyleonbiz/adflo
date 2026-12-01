"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AnyProposal } from "@/lib/assistant/proposal";

export type ProposalState =
  | { status: "pending" }
  | { status: "approved"; text: string; undone: boolean; /** Cannot be taken back (an email that went out). */ noUndo?: boolean }
  /** An email is on its way: the card cannot be approved again meanwhile. */
  | { status: "sending" }
  | { status: "rejected" }
  /** `needsBusinessName`: only the invoice's From name is missing, so the card asks for it right here. */
  | { status: "failed"; error: string; needsBusinessName?: boolean };

/**
 * A change Addy proposes, in plain words. Nothing is saved until Approve. Reject drops it; Edit opens the service's own
 * form with the details filled in. After Approve, Undo removes what was added.
 */
export function ProposalCard({ proposal, state, expired, onApprove, onReject, onUndo, preview }: {
  proposal: AnyProposal; state: ProposalState; expired: boolean; onApprove: (businessName?: string) => void; onReject: () => void; onUndo: () => void;
  /** For a card that sends something out: who it goes to, worked out from the owner's records when they press the first button. */
  preview?: () => { ok: true; text: string } | { ok: false; error: string };
}) {
  const [name, setName] = useState("");
  const [short, setShort] = useState(false);
  const [sure, setSure] = useState(false);
  const destructive = "destructive" in proposal && proposal.destructive;
  const outward = "outward" in proposal && proposal.outward;
  const [confirm, setConfirm] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div role="group" aria-label={`Proposal: ${proposal.title}`} className="space-y-2 rounded-xl border bg-card p-3 text-foreground" data-testid="proposal-card">
      <p className="text-sm font-medium">{proposal.title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        {proposal.lines.map((l) => (<div key={l.label} className="contents"><dt className="text-muted-foreground">{l.label}</dt><dd>{l.value}</dd></div>))}
      </dl>
      {state.status === "pending" && (
        expired
          ? <p className="text-xs text-muted-foreground">This proposal expired. Ask Addy again.</p>
          : (
            <div className="flex flex-wrap items-center gap-2">
              {outward
                ? (confirm === null
                  ? <Button type="button" size="sm" className="h-8" onClick={() => { const p = preview?.(); if (!p) { setProblem("I cannot check who this goes to, so I will not send it."); return; } if (p.ok) { setProblem(null); setConfirm(p.text); } else setProblem(p.error); }}>Send email…</Button>
                  : <Button type="button" size="sm" variant="destructive" className="h-8" onClick={() => onApprove()}>Yes, send it</Button>)
                : destructive && !sure
                ? <Button type="button" size="sm" variant="destructive" className="h-8" onClick={() => setSure(true)}>Delete…</Button>
                : <Button type="button" size="sm" variant={destructive ? "destructive" : "default"} className="h-8" onClick={() => onApprove()}>{destructive ? "Yes, delete it" : "Approve"}</Button>}
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={onReject}>Reject</Button>
              <Link href={proposal.href} className="inline-flex h-8 items-center rounded-lg border bg-card px-2.5 text-xs font-medium hover:bg-accent">{"action" in proposal ? "Open" : "Edit"}</Link>
              <span className="text-xs text-muted-foreground">{outward ? "Nothing is sent until you confirm." : destructive ? "You can Undo right after." : "Nothing is changed until you approve."}</span>
              {outward && confirm !== null && <p role="status" className="basis-full text-xs font-medium" data-testid="send-confirm">{confirm}</p>}
              {problem && <p role="alert" className="basis-full text-xs text-destructive">{problem}</p>}
            </div>
          )
      )}
      {state.status === "approved" && (
        <div className="flex items-center gap-2 text-xs" data-testid="proposal-approved">
          <span>{state.undone ? "Undone. Nothing was kept." : state.text}</span>
          {!state.undone && !state.noUndo && <Button type="button" size="sm" variant="outline" className="h-7" onClick={onUndo}>Undo</Button>}
        </div>
      )}
      {state.status === "sending" && <p role="status" className="text-xs text-muted-foreground" data-testid="proposal-sending">Sending…</p>}
      {state.status === "rejected" && <p className="text-xs text-muted-foreground" data-testid="proposal-rejected">Rejected. Nothing was saved.</p>}
      {state.status === "failed" && (
        <div className="space-y-2">
          <p role="alert" className="text-xs text-destructive">{state.error}</p>
          {state.needsBusinessName && (
            <div className="space-y-1">
              <label className="block text-xs font-medium" htmlFor={`biz-${proposal.id}`}>Your business name</label>
              <div className="flex flex-wrap gap-2">
                <input
                  id={`biz-${proposal.id}`} value={name} maxLength={120} autoComplete="organization"
                  onChange={(e) => { setName(e.target.value); setShort(false); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (name.trim().length < 2) setShort(true); else onApprove(name.trim()); } }}
                  aria-invalid={short} aria-describedby={short ? `biz-err-${proposal.id}` : undefined}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-card px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button type="button" size="sm" className="h-8" onClick={() => { if (name.trim().length < 2) setShort(true); else onApprove(name.trim()); }}>Approve</Button>
              </div>
              {short && <p id={`biz-err-${proposal.id}`} className="text-xs text-destructive">Enter your business name (at least 2 characters).</p>}
            </div>
          )}
          <div className="flex gap-2">
            <Link href={proposal.href} className="inline-flex h-8 items-center rounded-lg border bg-card px-2.5 text-xs font-medium hover:bg-accent">Edit</Link>
            <Button type="button" size="sm" variant="outline" className="h-8" onClick={onReject}>Reject</Button>
          </div>
        </div>
      )}
    </div>
  );
}
