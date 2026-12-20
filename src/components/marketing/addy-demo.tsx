"use client";

import { useState } from "react";
import { Check, FileText, RotateCcw, Sparkles } from "lucide-react";

const PROMPT = "Invoice Acme Roofing $1,200 for the deck repair, due Friday.";

type Stage = "ask" | "review" | "done";

/** A scripted walk-through of Addy preparing an invoice and the owner approving it. Sample data only: nothing is sent or saved. */
export function AddyDemo() {
  const [stage, setStage] = useState<Stage>("ask");
  const step = stage === "ask" ? 1 : stage === "review" ? 2 : 3;
  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-foreground/10 bg-white shadow-sm" aria-labelledby="addy-demo-title">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/60 px-5 py-3">
        <h3 id="addy-demo-title" className="font-semibold">See Addy create an invoice</h3>
        <ol className="flex items-center gap-2 text-xs text-muted-foreground" aria-label="Demo steps">
          {["Ask", "Review", "Approve"].map((label, n) => (
            <li key={label} aria-current={n + 1 === step ? "step" : undefined} className={`rounded-full border px-2.5 py-0.5 ${n + 1 === step ? "border-primary bg-primary/5 font-semibold text-primary" : n + 1 < step ? "text-foreground/70" : ""}`}>
              {n + 1}. {label}
            </li>
          ))}
        </ol>
      </div>
      <div className="grid gap-5 p-5 md:grid-cols-2">
        <div className="space-y-3 text-sm">
          <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-white">{PROMPT}</div>
          {stage !== "ask" && (
            <div className="flex max-w-[90%] gap-2">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Sparkles className="size-4" aria-hidden="true" /></span>
              <div className="rounded-2xl rounded-bl-sm border bg-white px-4 py-2.5 text-foreground/85">
                {stage === "review"
                  ? "I’ve filled in a draft invoice for Acme Roofing. Nothing is saved yet. Check it, then approve."
                  : "Done. The invoice is saved and its due date is on your calendar. I can’t send it for you, so that’s still yours to do."}
              </div>
            </div>
          )}
          {stage === "ask" && <p className="text-muted-foreground">Ask in plain language, the way you would tell a coworker.</p>}
        </div>
        <div className="rounded-xl border bg-muted/40 p-4 text-sm" aria-live="polite">
          {stage === "ask" ? (
            <p className="flex h-full min-h-32 items-center justify-center text-center text-muted-foreground">The draft appears here for your review.</p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-primary" aria-hidden="true" />Invoice</p>
                <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${stage === "done" ? "border-green-600/30 bg-green-50 text-green-700" : "border-amber-500/40 bg-amber-50 text-amber-800"}`}>{stage === "done" ? "Saved" : "Draft, awaiting approval"}</span>
              </div>
              <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-y-1.5">
                <dt className="text-muted-foreground">Customer</dt><dd>Acme Roofing</dd>
                <dt className="text-muted-foreground">Description</dt><dd>Deck repair</dd>
                <dt className="text-muted-foreground">Amount</dt><dd className="font-semibold">$1,200.00</dd>
                <dt className="text-muted-foreground">Due</dt><dd>Friday</dd>
              </dl>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3">
        {stage === "ask" && <button type="button" onClick={() => setStage("review")} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]">Send to Addy</button>}
        {stage === "review" && (
          <>
            <button type="button" onClick={() => setStage("done")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1757c2]"><Check className="size-4" aria-hidden="true" />Approve</button>
            <button type="button" onClick={() => setStage("ask")} className="rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:border-foreground/30">Discard</button>
          </>
        )}
        {stage === "done" && <button type="button" onClick={() => setStage("ask")} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:border-foreground/30"><RotateCcw className="size-4" aria-hidden="true" />Replay</button>}
        <p className="text-xs text-muted-foreground">Sample data. Nothing is saved or sent.</p>
      </div>
    </div>
  );
}
