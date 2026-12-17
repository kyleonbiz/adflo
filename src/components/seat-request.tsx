"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Ask for more seats. It opens a support request (category "request") that AdFlo staff handle: they add the seats to the
 * subscription, and the seat limit follows. The member sees the reply under Support like any other request.
 */
export function SeatRequest({ seatsUsed, seatsLimit }: { seatsUsed?: number; seatsLimit?: number | null }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState("1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1 || n > 100) { setError("Enter a whole number of seats from 1 to 100."); return; }
    setBusy(true); setError("");
    const have = seatsLimit != null ? ` The workspace has ${seatsUsed ?? 0} of ${seatsLimit} seats in use.` : "";
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subject: `Add ${n} seat${n === 1 ? "" : "s"}`, category: "request",
          body: `Please add ${n} seat${n === 1 ? "" : "s"} to our plan ($10 per seat per month).${have}${note.trim() ? `\n\n${note.trim()}` : ""}`,
        }),
      });
      if (res.ok) { setSent(true); setOpen(false); setNote(""); }
      else { const body = await res.json().catch(() => null); setError(body?.error?.message ?? "Could not send the request. Try again, or email support@adflo.pro."); }
    } catch { setError("Could not reach the server. Try again."); }
    setBusy(false);
  }

  if (sent) return <p role="status" className="mt-3 text-sm text-emerald-700">Seat request sent. We will confirm by email and under Support. Extra seats are $10 a month each.</p>;
  if (!open) return <div className="mt-3"><Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>Request more seats</Button></div>;
  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border bg-muted/30 p-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="seat-count">How many more seats?</Label>
        <Input id="seat-count" placeholder="e.g. 2" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className="w-24" aria-invalid={!!error} />
        <p className="text-xs text-muted-foreground">Each extra seat is $10 a month, added to your next invoice.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="seat-note">Anything we should know? (optional)</Label>
        <Input id="seat-note" placeholder="e.g. Hiring two new crew members" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>Send request</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>Cancel</Button>
      </div>
    </form>
  );
}
