"use client";

import { useCallback, useState } from "react";
import { Send } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { useIsPreview } from "@/components/save-to-documents";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { AuditArea } from "@/lib/audit/logic";
import { attachmentName, parseRecipients, sendProblem } from "@/lib/mail/send-document";

/** A file ready to email: what it is called, its bytes (or CSV and other text), and optionally who it usually goes to. */
export interface Outgoing {
  title: string; fileName: string; data: Uint8Array | string; to?: string; note?: string;
  /** Other forms of the same thing (for example the spreadsheet beside the PDF). When given, the person picks which one to attach; the first is the one named above. */
  /** Runs after the email was sent (for example to mark an invoice as sent). */
  onSent?: () => void;
  alternatives?: { label: string; fileName: string; data: Uint8Array | string }[];
}

/**
 * Returns `{ send, dialog }`. Call `send(file)` from a Send button and render `dialog` once on the page. The dialog asks who to send
 * it to, then emails it as an attachment in the business's name with replies to the person sending. The preview has no email, so it says so.
 */
export function useSendDocument(area: AuditArea, href: string) {
  const preview = useIsPreview();
  const audit = useAudit();
  const [item, setItem] = useState<Outgoing | null>(null);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const send = useCallback((f: Outgoing) => { setItem(f); setPick(0); setTo(f.to ?? ""); setNote(f.note ?? ""); setError(""); setDone(""); setBusy(false); }, []);
  const close = () => setItem(null);

  const formats = item ? [{ label: attachmentName(item.fileName)?.name.split(".").pop()?.toUpperCase() ?? "File", fileName: item.fileName, data: item.data }, ...(item.alternatives ?? [])] : [];
  const chosen = formats[pick] ?? formats[0];

  async function submit() {
    if (!item || !chosen) return;
    const blob = new Blob([chosen.data as BlobPart], { type: attachmentName(chosen.fileName)?.contentType ?? "application/octet-stream" });
    const problem = sendProblem({ to, fileName: chosen.fileName, size: blob.size });
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.set("to", to); form.set("note", note); form.set("title", item.title);
      form.set("file", new File([blob], chosen.fileName, { type: blob.type }));
      const res = await fetch("/api/send-document", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; sentTo?: number } | null;
      if (!res.ok || !body?.ok) { setError(body?.error ?? "The email could not be sent. Download the file and send it yourself."); setBusy(false); return; }
      const names = parseRecipients(to).ok.join(", ");
      audit("emailed", `${item.title} to ${names}`, area, href);
      item.onSent?.();
      setDone(`Sent to ${names}. Replies come to your email.`);
    } catch {
      setError("The email could not be sent. Check your connection and try again.");
    }
    setBusy(false);
  }

  const dialog = item && (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent variant="alert" data-testid="send-dialog">
        <DialogTitle className="flex items-center gap-2"><Send className="size-5 text-brand-purple" aria-hidden /> Send by email</DialogTitle>
        <DialogDescription className="mt-1 break-words">Emails “{item.title}” ({chosen?.fileName}) as an attachment, in your business&apos;s name. Replies come to your own email.</DialogDescription>
        {preview ? (
          <>
            <p className="mt-4 text-sm text-muted-foreground" role="status">Sending needs a connected workspace. In the preview, download the file and send it from your own email.</p>
            <div className="mt-4 flex justify-end"><Button variant="outline" onClick={close}>Close</Button></div>
          </>
        ) : done ? (
          <>
            <p className="mt-4 text-sm" role="status">{done}</p>
            <div className="mt-4 flex justify-end"><Button onClick={close}>Done</Button></div>
          </>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            {formats.length > 1 && (
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Attach as</legend>
                <div className="flex flex-wrap gap-4 text-sm">
                  {formats.map((f, i) => (
                    <label key={f.fileName} className="flex items-center gap-2"><input type="radio" name="send-format" checked={pick === i} onChange={() => setPick(i)} /> {f.label}</label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="space-y-1.5">
              <label htmlFor="send-to" className="text-sm font-medium">Send to</label>
              <Input id="send-to" autoComplete="off" placeholder="name@example.com (up to 5, separated by commas)" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="send-note" className="text-sm font-medium">Add a note <span className="font-normal text-muted-foreground">(optional)</span></label>
              <textarea id="send-note" placeholder="Optional message" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-input field-glass px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30" />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={close}>Cancel</Button>
              <Button type="submit" disabled={busy}><Send /> {busy ? "Sending…" : "Send"}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
  return { send, dialog };
}
