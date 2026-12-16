"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, FileDown, FolderInput, Inbox, Mail, RefreshCw, X } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PreviewNote } from "@/components/ui/preview-note";
import { Skeleton } from "@/components/ui/skeleton";
import { createHttpApi } from "@/lib/dms/client/http-api";
import { toDmsError } from "@/lib/dms/errors";
import { DEFAULT_INBOX_DOMAIN } from "@/lib/inbox/logic";

interface Item {
  id: string; receivedAt: string; fromEmail: string; fromName: string; subject: string; body: string; status: "new" | "filed" | "dismissed";
  attachments: { name: string; size: number; type: string; available: boolean }[]; skipped: string[];
}
type Loaded = { ready: false } | { ready: true; address: string; canReplace: boolean; items: Item[] };

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** Documents people email to the business's own address wait here until someone files them in E-Files or dismisses them. */
export function InboxPage({ preview }: { preview?: string }) {
  const audit = useAudit();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [replacing, setReplacing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/inbox", { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as ({ ok: boolean; error?: string } & Partial<Loaded>) | null;
      if (!res.ok || !body?.ok) { setError(body?.error ?? "Could not load the inbox."); setData({ ready: false }); return; }
      setData(body.ready ? (body as unknown as Loaded) : { ready: false });
    } catch { setError("Could not load the inbox."); setData({ ready: false }); }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!preview) void load();
  }, [preview, load]);

  async function post(payload: unknown): Promise<boolean> {
    const res = await fetch("/api/inbox", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !body?.ok) { setError(body?.error ?? "That did not work. Try again."); return false; }
    return true;
  }

  async function file(item: Item) {
    setBusy(item.id); setError(""); setNotice("");
    try {
      const api = createHttpApi("live");
      let n = 0;
      for (const [i, a] of item.attachments.entries()) {
        if (!a.available) continue;
        const res = await fetch(`/api/inbox/${item.id}/file?n=${i}`);
        if (!res.ok) throw new Error(`Could not read ${a.name}.`);
        await api.uploadFile({ file: new File([await res.blob()], a.name, { type: a.type }), folderId: null, category: "other" });
        n++;
      }
      if (!(await post({ action: "handle", id: item.id, status: "filed" }))) return;
      audit("filed in E-Files", `${n} file${n === 1 ? "" : "s"} emailed by ${item.fromName || item.fromEmail}`, "Documents", "/app");
      setNotice(`${n} file${n === 1 ? "" : "s"} filed in E-Files.`);
      await load();
    } catch (e) {
      setError(e instanceof Error && !("code" in e) ? e.message : toDmsError(e).message);
    } finally { setBusy(null); }
  }

  async function dismiss(item: Item) {
    setBusy(item.id); setError(""); setNotice("");
    if (await post({ action: "handle", id: item.id, status: "dismissed" })) { setNotice("Dismissed."); await load(); }
    setBusy(null);
  }

  async function replace() {
    setReplacing(false); setError("");
    if (await post({ action: "replace" })) { setNotice("The address was replaced. The old one no longer works."); await load(); }
  }

  const address = data?.ready ? data.address : `your-address@${DEFAULT_INBOX_DOMAIN}`;
  const items = data?.ready ? data.items : [];
  const waiting = items.filter((i) => i.status === "new");
  const handled = items.filter((i) => i.status !== "new");

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Inbox" }]} />
      <div className="border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="text-sm text-muted-foreground">Documents emailed to your business land here. Nothing goes into E-Files until you file it.</p>
      </div>
      {preview && <PreviewNote>{preview}</PreviewNote>}

      <section aria-label="Your address" className="space-y-2 rounded-2xl border bg-card p-4 shadow-panel">
        <div className="flex items-center gap-2 text-sm font-medium"><Mail className="size-4 text-primary" aria-hidden /> Your inbox address</div>
        <div className="flex flex-wrap items-center gap-2">
          <code data-testid="inbox-address" className="break-all rounded-lg bg-muted px-3 py-2 text-sm">{address}</code>
          <Button size="sm" variant="outline" disabled={!data?.ready} onClick={async () => { try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setNotice(`Copy this address: ${address}`); } }}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
          {data?.ready && data.canReplace && <Button size="sm" variant="ghost" onClick={() => setReplacing(true)}><RefreshCw /> Replace address</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Give it to customers, vendors and your insurer, or forward mail to it. PDFs, Word, Excel, PowerPoint, CSV, text and photos are kept. Anyone who has the address can send to it, so replace it if it leaks.</p>
      </section>

      <p role="status" aria-live="polite" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>{notice}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {!preview && data === null && <div aria-busy="true" className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
      {!preview && data && !data.ready && !error && <p className="text-sm text-muted-foreground">The inbox is not switched on for this workspace yet.</p>}

      {data?.ready && (
        <>
          <section aria-label="Waiting" className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Inbox className="size-4" aria-hidden /> Waiting <Badge variant="muted">{waiting.length}</Badge></h2>
            {waiting.length === 0 && <p className="rounded-2xl border border-dashed bg-card/60 p-8 text-center text-sm text-muted-foreground" data-testid="inbox-empty">Nothing is waiting. Documents emailed to the address above appear here.</p>}
            <ul className="space-y-3">
              {waiting.map((i) => (
                <li key={i.id} data-testid="inbox-item" className="space-y-2 rounded-2xl border bg-card p-4 shadow-panel">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{i.subject || "(no subject)"}</p>
                      <p className="break-words text-xs text-muted-foreground">From {i.fromName ? `${i.fromName} <${i.fromEmail}>` : i.fromEmail || "unknown sender"} · {when(i.receivedAt)}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy === i.id || !i.attachments.some((a) => a.available)} onClick={() => void file(i)}><FolderInput /> {busy === i.id ? "Filing…" : "File in E-Files"}</Button>
                      <Button size="sm" variant="outline" disabled={busy === i.id} onClick={() => void dismiss(i)}><X /> Dismiss</Button>
                    </div>
                  </div>
                  {i.body && <p className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-3 text-sm">{i.body}</p>}
                  {i.attachments.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {i.attachments.map((a, n) => (
                        <li key={`${a.name}-${n}`}>
                          <a className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm hover:bg-muted" href={`/api/inbox/${i.id}/file?n=${n}`} download={a.name}><FileDown className="size-4" aria-hidden /> {a.name} <span className="text-xs text-muted-foreground">{size(a.size)}</span></a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {i.skipped.length > 0 && <p className="text-xs text-muted-foreground">Not kept: {i.skipped.join(", ")}.</p>}
                </li>
              ))}
            </ul>
          </section>
          {handled.length > 0 && (
            <details className="rounded-2xl border bg-card p-4 shadow-panel">
              <summary className="cursor-pointer text-sm font-medium">Handled ({handled.length})</summary>
              <ul className="mt-3 divide-y text-sm">
                {handled.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0 break-words">{i.subject || "(no subject)"} <span className="text-xs text-muted-foreground">· {i.fromName || i.fromEmail} · {when(i.receivedAt)}</span></span>
                    <Badge variant={i.status === "filed" ? "success" : "muted"}>{i.status === "filed" ? "Filed" : "Dismissed"}</Badge>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <ConfirmDialog open={replacing} title="Replace the inbox address?" destructive={false} confirmLabel="Replace" description="The current address stops working at once. Anyone who has it will need the new one. Messages already waiting stay." onConfirm={() => void replace()} onCancel={() => setReplacing(false)} />
    </div>
  );
}
