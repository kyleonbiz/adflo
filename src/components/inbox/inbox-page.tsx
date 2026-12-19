"use client";

import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, FileDown, FolderInput, Mail, Paperclip, RefreshCw, Reply, Send, Unplug, X } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PreviewNote } from "@/components/ui/preview-note";
import { Skeleton } from "@/components/ui/skeleton";
import { createHttpApi } from "@/lib/dms/client/http-api";
import { toDmsError } from "@/lib/dms/errors";
import { DEFAULT_INBOX_DOMAIN } from "@/lib/inbox/logic";

interface Item {
  id: string; receivedAt: string; fromEmail: string; fromName: string; subject: string; body: string; status: "new" | "filed" | "dismissed";
  attachments: { name: string; size: number; type: string; available: boolean }[]; skipped: string[]; canReply: boolean; repliedAt: string | null;
}
interface Mailbox { provider: "google" | "microsoft"; label: string; email: string; needsReconnect: boolean }
type Loaded = { ready: false } | { ready: true; address: string; canReplace: boolean; mailbox: Mailbox | null; connectable: { provider: string; label: string }[]; items: Item[] };

const FLAGS: Record<string, string> = {
  connected: "Your email is connected. Documents sent to it will show up here.",
  declined: "The connection was cancelled. Nothing was changed.",
  forbidden: "Only owners and admins can connect an email address.",
  unavailable: "Connecting email is not switched on yet.",
  failed: "The connection did not finish. Try again.",
};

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
  const [disconnecting, setDisconnecting] = useState(false);
  const [tab, setTab] = useState<"waiting" | "handled">("waiting");
  const [open, setOpen] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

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
  // Back from the provider's consent screen: say how it went, then tidy the address bar.
  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get("mailbox");
    if (!flag) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (flag === "connected") setNotice(FLAGS.connected); else setError(FLAGS[flag] ?? FLAGS.failed);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  // New mail is looked for while the page is open (the server checks the mailbox at most once a minute).
  useEffect(() => {
    if (preview) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => clearInterval(t);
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

  async function checkNow() {
    setBusy("sync"); setError(""); setNotice("");
    if (await post2("/api/inbox/mailbox", { action: "sync" }, (n) => setNotice(n === 0 ? "Nothing new." : `${n} new message${n === 1 ? "" : "s"}.`))) await load();
    setBusy(null);
  }
  async function disconnect() {
    setDisconnecting(false); setError("");
    if (await post2("/api/inbox/mailbox", { action: "disconnect" })) { setNotice("Your email was disconnected. Messages already here stay."); await load(); }
  }
  async function sendReply(item: Item) {
    setBusy(item.id); setError(""); setNotice("");
    if (await post2("/api/inbox/reply", { id: item.id, text: replyText })) { setNotice(`Reply sent to ${item.fromEmail}.`); setReplyTo(null); setReplyText(""); await load(); }
    setBusy(null);
  }
  async function post2(url: string, payload: unknown, onAdded?: (n: number) => void): Promise<boolean> {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; added?: number } | null;
    if (!res.ok || !body?.ok) { setError(body?.error ?? "That did not work. Try again."); return false; }
    onAdded?.(body.added ?? 0);
    return true;
  }

  const address = data?.ready ? data.address : `your-address@${DEFAULT_INBOX_DOMAIN}`;
  const items = data?.ready ? data.items : [];
  const waiting = items.filter((i) => i.status === "new");
  const handled = items.filter((i) => i.status !== "new");

  const shown = tab === "waiting" ? waiting : handled;
  const connected = !!(data?.ready && data.mailbox && !data.mailbox.needsReconnect);
  const sender = (i: Item) => i.fromName || i.fromEmail || "Unknown sender";
  const shortDate = (iso: string) => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { timeStyle: "short" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
  const tabBtn = (id: "waiting" | "handled", label: string, n: number) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
      className={cn("-mb-px border-b-2 px-0.5 py-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", tab === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
      {label} <span className="ml-1 text-xs tabular-nums text-muted-foreground">{n}</span>
    </button>
  );

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Inbox" }]} />
      <div className="border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="text-sm text-muted-foreground">Documents emailed to your business land here. Nothing goes into E-Files until you file it.</p>
      </div>
      {preview && <PreviewNote>{preview}</PreviewNote>}

      <p role="status" aria-live="polite" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>{notice}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {!preview && data === null && <div aria-busy="true" className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
      {!preview && data && !data.ready && !error && <p className="text-sm text-muted-foreground">The inbox is not switched on for this workspace yet.</p>}

      <section aria-label="Your email" className="overflow-hidden rounded-xl border bg-card">
        {/* Account bar, like the top of a mailbox */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5">
          {connected && data?.ready && data.mailbox ? (
            <>
              <Mail className="size-4 text-muted-foreground" aria-hidden />
              <code data-testid="inbox-mailbox" className="break-all text-sm">{data.mailbox.email}</code>
              <span className="flex items-center gap-1.5 text-xs text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />{data.mailbox.label} connected</span>
              <div className="ml-auto flex items-center gap-1">
                <Button size="sm" variant="ghost" disabled={busy === "sync"} onClick={() => void checkNow()}><RefreshCw /> {busy === "sync" ? "Checking…" : "Check now"}</Button>
                {data.canReplace && <Button size="sm" variant="ghost" onClick={() => setDisconnecting(true)}><Unplug /> Disconnect</Button>}
              </div>
            </>
          ) : (
            <>
              <Mail className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm font-medium">{data?.ready && data.mailbox ? "Reconnect your email" : "Connect your email"}</span>
              {data?.ready && data.canReplace && data.connectable.length > 0 && (
                <div className="ml-auto flex flex-wrap gap-2">
                  {data.connectable.map((c) => <Button key={c.provider} asChild size="sm"><a href={`/api/inbox/mailbox/connect?provider=${c.provider}`} data-testid={`connect-${c.provider}`}><Mail /> Connect {c.label}</a></Button>)}
                </div>
              )}
            </>
          )}
        </div>
        {!connected && (
          <div className="space-y-1 border-b px-4 py-3 text-sm text-muted-foreground">
            <p>{data?.ready && data.mailbox ? `Access to ${data.mailbox.email} ended. Connect it again to keep new documents coming in.` : "Use the email address you already have. Documents people send to it show up here, and you reply from the same address."}</p>
            {data?.ready && data.connectable.length === 0 && <p className="text-xs">Connecting an email address is not switched on yet. You can use the private address below in the meantime.</p>}
            {data?.ready && !data.canReplace && <p className="text-xs">Ask an owner or admin to connect the business email.</p>}
          </div>
        )}

        {data?.ready && (
          <>
            <div role="tablist" aria-label="Inbox folders" className="flex gap-5 border-b px-4">
              {tabBtn("waiting", "Waiting", waiting.length)}
              {tabBtn("handled", "Handled", handled.length)}
            </div>

            {shown.length === 0 && (
              <p className="px-4 py-12 text-center text-sm text-muted-foreground" data-testid={tab === "waiting" ? "inbox-empty" : undefined}>
                {tab === "waiting" ? "Nothing is waiting. Documents emailed to your address appear here." : "Nothing handled yet."}
              </p>
            )}
            <ul className="divide-y">
              {shown.map((i) => {
                const isOpen = tab === "waiting" && open === i.id;
                const snippet = i.body.replace(/\s+/g, " ").trim().slice(0, 140);
                return (
                  <li key={i.id} data-testid="inbox-item" className={cn(isOpen && "bg-muted/30")}>
                    <button type="button" aria-expanded={isOpen} disabled={tab === "handled"} onClick={() => setOpen(isOpen ? null : i.id)}
                      className={cn("flex w-full items-center gap-4 px-4 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", tab === "waiting" ? "hover:bg-muted/50" : "cursor-default text-muted-foreground")}>
                      <span className={cn("w-40 shrink-0 truncate sm:w-52", tab === "waiting" && "font-semibold")}>{sender(i)}</span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className={cn(tab === "waiting" && "font-semibold")}>{i.subject || "(no subject)"}</span>
                        {snippet && <span className="text-muted-foreground"> – {snippet}</span>}
                      </span>
                      {i.attachments.length > 0 && <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-label={`${i.attachments.length} attachment${i.attachments.length === 1 ? "" : "s"}`} />}
                      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{tab === "handled" ? (i.status === "filed" ? "Filed" : "Dismissed") : shortDate(i.receivedAt)}</span>
                    </button>
                    {isOpen && (
                      <div className="space-y-4 px-4 pb-5 pt-2 sm:pl-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-lg">{i.subject || "(no subject)"}</p>
                            <p className="break-words text-xs text-muted-foreground">{i.fromName ? `${i.fromName} <${i.fromEmail}>` : i.fromEmail || "Unknown sender"} · {when(i.receivedAt)}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" disabled={busy === i.id || !i.attachments.some((a) => a.available)} onClick={() => void file(i)}><FolderInput /> {busy === i.id ? "Filing…" : "File in E-Files"}</Button>
                            <Button size="sm" variant="outline" disabled={busy === i.id} onClick={() => void dismiss(i)}><X /> Dismiss</Button>
                          </div>
                        </div>
                        {i.body && <p className="max-h-60 overflow-auto whitespace-pre-wrap break-words text-sm">{i.body}</p>}
                        {i.attachments.length > 0 && (
                          <ul className="flex flex-wrap gap-2">
                            {i.attachments.map((a, n) => (
                              <li key={`${a.name}-${n}`}>
                                <a className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm hover:bg-muted" href={`/api/inbox/${i.id}/file?n=${n}`} download={a.name}><FileDown className="size-4" aria-hidden /> {a.name} <span className="text-xs text-muted-foreground">{size(a.size)}</span></a>
                              </li>
                            ))}
                          </ul>
                        )}
                        {i.skipped.length > 0 && <p className="text-xs text-muted-foreground">Not kept: {i.skipped.join(", ")}.</p>}
                        {i.canReply && (
                          replyTo === i.id ? (
                            <div className="space-y-2 rounded-lg border bg-card p-3">
                              <label className="text-xs text-muted-foreground" htmlFor={`reply-${i.id}`}>Reply to {i.fromEmail}, from {data.mailbox?.email}</label>
                              <textarea id={`reply-${i.id}`} value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={5000} rows={4} className="w-full resize-y bg-transparent text-sm outline-none" />
                              <div className="flex gap-2">
                                <Button size="sm" disabled={busy === i.id || !replyText.trim()} onClick={() => void sendReply(i)}><Send /> {busy === i.id ? "Sending…" : "Send reply"}</Button>
                                <Button size="sm" variant="ghost" onClick={() => { setReplyTo(null); setReplyText(""); }}>Cancel</Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-3">
                              <Button size="sm" variant="outline" onClick={() => { setReplyTo(i.id); setReplyText(""); }}><Reply /> Reply</Button>
                              {i.repliedAt && <span className="text-xs text-muted-foreground">Replied {when(i.repliedAt)}</span>}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <details className="border-t px-4 py-2.5 text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground">{data?.ready && data.mailbox ? "Private forwarding address" : "Or use a private forwarding address"}</summary>
          <div className="mt-3 space-y-2 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <code data-testid="inbox-address" className="break-all rounded-md bg-muted px-3 py-1.5 text-sm">{address}</code>
              <Button size="sm" variant="outline" disabled={!data?.ready} onClick={async () => { try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setNotice(`Copy this address: ${address}`); } }}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
              {data?.ready && data.canReplace && <Button size="sm" variant="ghost" onClick={() => setReplacing(true)}><RefreshCw /> Replace address</Button>}
            </div>
            <p className="text-xs text-muted-foreground">Forward mail to it, or give it to someone who should send documents without using your own address. PDFs, Word, Excel, PowerPoint, CSV, text and photos are kept. Anyone who has the address can send to it, so replace it if it leaks.</p>
            {connected && <p className="text-xs text-muted-foreground">AdFlo never changes, moves or deletes anything in your mailbox, and only mail that arrives after you connected is brought in.</p>}
          </div>
        </details>
      </section>

      <ConfirmDialog open={disconnecting} title="Disconnect your email?" destructive confirmLabel="Disconnect" description="AdFlo stops checking this mailbox and forgets its saved access. Messages already in the Inbox stay, and nothing in your mailbox is touched." onConfirm={() => void disconnect()} onCancel={() => setDisconnecting(false)} />
      <ConfirmDialog open={replacing} title="Replace the inbox address?" destructive={false} confirmLabel="Replace" description="The current address stops working at once. Anyone who has it will need the new one. Messages already waiting stay." onConfirm={() => void replace()} onCancel={() => setReplacing(false)} />
    </div>
  );
}
