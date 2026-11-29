"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSearch, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDayLong } from "@/lib/dates";
import { historySummary, kindLabel, manualEvent, timeline } from "@/lib/equipment/history";
import { HISTORY_KINDS, type AssetEvent, type Equipment, type HistoryKind } from "@/lib/equipment/types";
import { formatMoney } from "@/lib/invoices/logic";

const MANUAL_KINDS = HISTORY_KINDS.filter((k) => ["service", "inspection", "repair", "note"].includes(k.value));
const LABEL = (k: string) => (k === "added" ? "Added" : k === "purchased" ? "Purchased" : k === "warranty" ? "Warranty" : kindLabel(k as HistoryKind));

/**
 * One item's story: when it was bought and added, every service, inspection and repair with what it cost, where it has been kept and
 * who has had it, with a form to add a line (a job done last month, a repair). Changes to where it is kept, who has it and its status
 * are written here by themselves when the item is edited.
 */
export function EquipmentHistory({ item, today, onAdd, onClose, onSave }: { item: Equipment | null; today: string; onAdd: (id: string, e: AssetEvent) => void; onClose: () => void; /** Files the history as a PDF and says what happened. */ onSave?: (item: Equipment) => Promise<string> }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [on, setOn] = useState(today);
  const [kind, setKind] = useState<HistoryKind>("service");
  const [text, setText] = useState("");
  const [cost, setCost] = useState("");
  const [error, setError] = useState("");

  const lines = item ? timeline(item, today) : [];
  const sum = item ? historySummary(item) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    const ev = manualEvent(`h-${Math.random().toString(36).slice(2, 10)}`, { on, kind, text, cost });
    if (!ev) { setError(!text.trim() ? "Say what happened." : "Use a real date."); return; }
    if (cost.trim() && ev.cost === null) { setError("Enter the cost as a number, like 250."); return; }
    setError(""); onAdd(item.id, ev); setText(""); setCost("");
  };

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        <DialogTitle>History: {item?.name}</DialogTitle>
        <DialogDescription className="mt-1">Everything that has happened to this item, newest first.</DialogDescription>
        {item && sum && (
          <>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-sm" aria-label="Summary">
              <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Last service</dt><dd className="font-medium" data-testid="history-last">{sum.lastService ? formatDayLong(sum.lastService) : "None yet"}</dd></div>
              <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Services logged</dt><dd className="font-medium">{sum.services}</dd></div>
              <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Spent on upkeep</dt><dd className="font-medium" data-testid="history-spent">{sum.spent > 0 ? formatMoney(sum.spent * 100) : "Not recorded"}</dd></div>
            </dl>

            <form onSubmit={submit} noValidate className="mt-4 grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[8rem_9rem_1fr_6rem_auto] sm:items-end" aria-label="Add to the history">
              <div className="space-y-1"><Label htmlFor="hist-on">Date</Label><Input id="hist-on" type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} /></div>
              <div className="space-y-1">
                <Label htmlFor="hist-kind">What</Label>
                <Select value={kind} onValueChange={(v) => setKind(v as HistoryKind)}>
                  <SelectTrigger id="hist-kind"><SelectValue /></SelectTrigger>
                  <SelectContent>{MANUAL_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label htmlFor="hist-text">Details</Label><Input id="hist-text" value={text} maxLength={300} placeholder="Oil change, new brake pads" onChange={(e) => setText(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="hist-cost">Cost ($)</Label><Input id="hist-cost" inputMode="decimal" value={cost} placeholder="Optional" onChange={(e) => setCost(e.target.value)} /></div>
              <Button type="submit">Add</Button>
              {error && <p role="alert" className="text-xs text-destructive sm:col-span-5">{error}</p>}
            </form>

            <ol className="mt-4 max-h-80 divide-y overflow-y-auto rounded-xl border" aria-label="History">
              {lines.map((l) => (
                <li key={l.key} data-testid="history-line" className="flex items-start gap-3 px-3 py-2.5">
                  <span className="w-28 shrink-0 text-xs text-muted-foreground">{formatDayLong(l.on)}</span>
                  <span className="min-w-0 flex-1 text-sm">{l.text}</span>
                  {l.cost !== null && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{formatMoney(l.cost * 100)}</span>}
                  <Badge variant="muted" className="shrink-0">{LABEL(l.kind)}</Badge>
                </li>
              ))}
            </ol>

            {onSave && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" disabled={saving} onClick={async () => { setSaving(true); setSaved(await onSave(item)); setSaving(false); }}><Save /> {saving ? "Saving…" : "Save history"}</Button>
                <p role="status" aria-live="polite" className={saved ? "text-xs text-muted-foreground" : "sr-only"}>{saved}</p>
              </div>
            )}

            <p className="mt-3 text-xs text-muted-foreground">
              <Link href={`/app?q=${encodeURIComponent(item.name)}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><FileSearch className="size-3.5" aria-hidden /> Find documents for {item.name}</Link>
              {" "}(manuals, receipts, registration, inspection reports).
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
