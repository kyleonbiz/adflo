"use client";

import { useState } from "react";
import { ClipboardList, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDayLong } from "@/lib/dates";
import { fileLines, fileSummary, manualRecord, recordKindLabel, recordProblem } from "@/lib/people/records";
import { RECORD_KINDS, type Person, type PersonRecord, type RecordKind } from "@/lib/people/types";

const rid = () => `pr-${Math.random().toString(36).slice(2, 10)}`;
const LINE_LABEL = (k: string) => (k === "joined" ? "Started" : k === "left" ? "Left" : recordKindLabel(k));

/**
 * One person's personnel file: reviews, training, safety talks and incidents, warnings and recognition, time off and notes, each with a
 * date, newest first, plus when the next review is due. An administrative log only: pay, tax and medical details stay out of it.
 */
export function PersonRecords({ person, today, onAdd, onSave }: {
  person: Person;
  today: string;
  onAdd: (personId: string, record: PersonRecord, nextReviewOn?: string) => void;
  /** Files the personnel file as a PDF and says what happened. */
  onSave?: (person: Person) => Promise<string>;
}) {
  const [on, setOn] = useState(today);
  const [kind, setKind] = useState<RecordKind>("review");
  const [text, setText] = useState("");
  const [nextReviewOn, setNextReviewOn] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");

  const sum = fileSummary(person, today);
  const lines = fileLines(person);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = { on, kind, text, nextReviewOn: kind === "review" ? nextReviewOn : "" };
    const problem = recordProblem(input);
    const rec = problem ? null : manualRecord(rid(), input);
    if (!rec) { setError(problem ?? "Say what happened."); return; }
    setError(""); onAdd(person.id, rec, input.nextReviewOn || undefined); setText(""); setNextReviewOn("");
  };

  return (
    <section aria-label="Personnel file" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList className="size-4 text-primary" aria-hidden /> Personnel file</h3>
        {onSave && (
          <Button type="button" size="sm" variant="outline" disabled={saving} onClick={async () => { setSaving(true); setSaved(await onSave(person)); setSaving(false); }}>
            <Save /> {saving ? "Saving…" : "Save file"}
          </Button>
        )}
      </div>
      <p role="status" aria-live="polite" className={saved ? "text-xs text-muted-foreground" : "sr-only"}>{saved}</p>

      <dl className="grid grid-cols-3 gap-3 text-sm" aria-label="File summary">
        <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Last review</dt><dd className="font-medium" data-testid="file-last-review">{sum.lastReview ? formatDayLong(sum.lastReview) : "None yet"}</dd></div>
        <div className="rounded-xl border bg-background p-3">
          <dt className="text-xs text-muted-foreground">Next review due</dt>
          <dd className="font-medium" data-testid="file-next-review">
            {sum.nextReview ? formatDayLong(sum.nextReview) : "Not set"}
            {sum.state && <Badge className="ml-2" variant={sum.state === "overdue" ? "danger" : "warning"}>{sum.state === "overdue" ? "Overdue" : "Due soon"}</Badge>}
          </dd>
        </div>
        <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Entries</dt><dd className="font-medium">{sum.entries}</dd></div>
      </dl>

      <form onSubmit={submit} noValidate className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[8rem_9rem_1fr] sm:items-end" aria-label="Add to the file">
        <div className="space-y-1"><Label htmlFor="rec-on">Date</Label><Input id="rec-on" type="date" value={on} onChange={(e) => setOn(e.target.value)} /></div>
        <div className="space-y-1">
          <Label htmlFor="rec-kind">What</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as RecordKind)}>
            <SelectTrigger id="rec-kind"><SelectValue /></SelectTrigger>
            <SelectContent>{RECORD_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label htmlFor="rec-text">Details</Label><Input id="rec-text" value={text} maxLength={500} placeholder="e.g. Annual review, ladder safety talk, first aid refresher" onChange={(e) => setText(e.target.value)} /></div>
        {kind === "review" && (
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="rec-next">Next review due (optional)</Label><Input id="rec-next" type="date" value={nextReviewOn} onChange={(e) => setNextReviewOn(e.target.value)} /></div>
        )}
        <div className={kind === "review" ? "flex justify-end" : "flex justify-end sm:col-span-3"}><Button type="submit">Add to file</Button></div>
        {error && <p role="alert" className="text-xs text-destructive sm:col-span-3">{error}</p>}
      </form>
      <p className="text-xs text-muted-foreground">Keep this to dates and short notes. Pay, tax, medical and other private details stay out of AdFlo.</p>

      {lines.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nothing in {person.name}&apos;s file yet.</p>
      ) : (
        <ol className="max-h-72 divide-y overflow-y-auto rounded-xl border" aria-label="Personnel file entries">
          {lines.map((l) => (
            <li key={l.key} data-testid="file-line" className="flex items-start gap-3 px-3 py-2.5">
              <span className="w-28 shrink-0 text-xs text-muted-foreground">{formatDayLong(l.on)}</span>
              <span className="min-w-0 flex-1 text-sm">{l.auto ? LINE_LABEL(l.kind) : l.text}</span>
              {!l.auto && <Badge variant="muted" className="shrink-0">{LINE_LABEL(l.kind)}</Badge>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
