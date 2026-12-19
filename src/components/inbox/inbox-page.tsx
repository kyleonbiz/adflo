"use client";

import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowLeft, Check, Copy, FileDown, FolderInput, Inbox, Mail, Mails, Paperclip, RefreshCw, Reply, Search, Send, Unplug, X } from "lucide-react";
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

type Folder = "waiting" | "replied" | "filed" | "dismissed" | "all";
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
  const [tab, setTab] = useState<Folder>("waiting");
  const [sender, setSender] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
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
  const inFolder = (f: Folder) => items.filter((i) => (f === "waiting" ? i.status === "new" : f === "filed" ? i.status === "filed" : f === "dismissed" ? i.status === "dismissed" : f === "replied" ? !!i.repliedAt : true));
  const senders = [...items.reduce((m, i) => { const k = i.fromEmail; if (k) m.set(k, { name: i.fromName || i.fromEmail, n: (m.get(k)?.n ?? 0) + 1 }); return m; }, new Map<string, { name: string; n: number }>())].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name)).slice(0, 6);

  const q = query.trim().toLowerCase();
  const base = inFolder(tab).filter((i) => !sender || i.fromEmail === sender);
  const shown = base.filter((i) => !q || [i.fromName, i.fromEmail, i.subject, i.body, ...i.attachments.map((a) => a.name)].some((x) => x.toLowerCase().includes(q)));
  const connected = !!(data?.ready && data.mailbox && !data.mailbox.needsReconnect);
  const who = (i: Item) => i.fromName || i.fromEmail || "Unknown sender";
  const shortDate = (iso: string) => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { timeStyle: "short" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
  const chosen = shown.filter((i) => picked.has(i.id) && i.status === "new");
  const selectable = shown.filter((i) => i.status === "new");
  const allChosen = selectable.length > 0 && chosen.length === selectable.length;
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const current = open ? items.find((i) => i.id === open) ?? null : null;
  async function fileMany(list: Item[]) { for (const i of list) { if (i.attachments.some((a) => a.available)) await file(i); } setPicked(new Set()); }
  async function dismissMany(list: Item[]) { for (const i of list) await dismiss(i); setPicked(new Set()); }
  const rail = (id: Folder, label: string, n: number, Icon: typeof Inbox) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setOpen(null); setPicked(new Set()); }}
      className={cn("flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", tab === id ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}>
      <Icon className="size-4" aria-hidden /> <span className="flex-1 text-left">{label}</span>
      <span className={cn("text-xs tabular-nums", id === "waiting" && n > 0 && "font-semibold text-foreground")}>{n > 0 ? n : ""}</span>
    </button>
  );
  const box = "size-4 shrink-0 rounded-[3px] border-border accent-[var(--primary)]";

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

      <section aria-label="Your email" className="flex flex-col overflow-hidden rounded-xl border bg-card md:flex-row">
        {/* Folder rail */}
        <aside className="shrink-0 space-y-4 border-b p-3 md:w-60 md:border-b-0 md:border-r">
          {connected && <Button variant="outline" className="w-full justify-start" disabled={busy === "sync"} onClick={() => void checkNow()}><RefreshCw className={cn(busy === "sync" && "animate-spin")} /> {busy === "sync" ? "Checking…" : "Check now"}</Button>}
          <div role="tablist" aria-label="Inbox folders" className="space-y-0.5">
            {rail("waiting", "Waiting", waiting.length, Inbox)}
            {rail("replied", "Replied", inFolder("replied").length, Reply)}
            {rail("filed", "Filed in E-Files", inFolder("filed").length, FolderInput)}
            {rail("dismissed", "Dismissed", inFolder("dismissed").length, Archive)}
            {rail("all", "All mail", items.length, Mails)}
          </div>
          {data?.ready && senders.length > 0 && (
            <div className="space-y-1 border-t pt-3">
              <p className="px-3 text-xs text-muted-foreground">Senders</p>
              {senders.map(([email, v]) => (
                <button key={email} type="button" aria-pressed={sender === email} onClick={() => { setSender(sender === email ? null : email); setOpen(null); setPicked(new Set()); }}
                  className={cn("flex h-8 w-full items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", sender === email ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}>
                  <span className="min-w-0 flex-1 truncate text-left" title={email}>{v.name}</span>
                  <span className="text-xs tabular-nums">{v.n}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-2 border-t px-3 pt-3">
            {connected && data?.ready && data.mailbox ? (
              <>
                <p className="text-xs text-muted-foreground">Connected email</p>
                <code data-testid="inbox-mailbox" className="block break-all text-sm">{data.mailbox.email}</code>
                <p className="flex items-center gap-1.5 text-xs text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />{data.mailbox.label} connected</p>
                {data.canReplace && <button type="button" onClick={() => setDisconnecting(true)} className="flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><Unplug className="size-3.5" aria-hidden /> Disconnect</button>}
              </>
            ) : (
              <>
                <p className="text-sm font-medium">{data?.ready && data.mailbox ? "Reconnect your email" : "Connect your email"}</p>
                <p className="text-xs text-muted-foreground">{data?.ready && data.mailbox ? `Access to ${data.mailbox.email} ended. Connect it again to keep new documents coming in.` : "Use the email address you already have. Documents people send to it show up here, and you reply from the same address."}</p>
                {data?.ready && data.canReplace && data.connectable.map((c) => <Button key={c.provider} asChild size="sm" className="w-full"><a href={`/api/inbox/mailbox/connect?provider=${c.provider}`} data-testid={`connect-${c.provider}`}><Mail /> Connect {c.label}</a></Button>)}
                {data?.ready && data.connectable.length === 0 && <p className="text-xs text-muted-foreground">Connecting an email address is not switched on yet. You can use the private address below in the meantime.</p>}
                {data?.ready && !data.canReplace && <p className="text-xs text-muted-foreground">Ask an owner or admin to connect the business email.</p>}
              </>
            )}
          </div>
          <details className="border-t px-3 pt-3 text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground">{data?.ready && data.mailbox ? "Private forwarding address" : "Or use a private forwarding address"}</summary>
            <div className="mt-3 space-y-2">
              <code data-testid="inbox-address" className="block break-all rounded-md bg-muted px-2.5 py-1.5 text-xs">{address}</code>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" disabled={!data?.ready} onClick={async () => { try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setNotice(`Copy this address: ${address}`); } }}>
                  {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
                </Button>
                {data?.ready && data.canReplace && <Button size="sm" variant="ghost" onClick={() => setReplacing(true)}><RefreshCw /> Replace</Button>}
              </div>
              <p className="text-xs text-muted-foreground">Forward mail to it, or give it to someone who should send documents without using your own address. PDFs, Word, Excel, PowerPoint, CSV, text and photos are kept. Anyone who has the address can send to it, so replace it if it leaks.</p>
              {connected && <p className="text-xs text-muted-foreground">AdFlo never changes, moves or deletes anything in your mailbox, and only mail that arrives after you connected is brought in.</p>}
            </div>
          </details>
        </aside>

        {/* Message list or reading pane */}
        <div className="min-w-0 flex-1">
          {data?.ready ? (current ? (
            <div>
              <div className="flex items-center gap-1 border-b px-3 py-2">
                <Button size="icon-sm" variant="ghost" aria-label="Back to the list" onClick={() => setOpen(null)}><ArrowLeft /></Button>
                {current.status === "new" ? (
                  <>
                    <Button size="sm" disabled={busy === current.id || !current.attachments.some((a) => a.available)} onClick={() => void file(current).then(() => setOpen(null))}><FolderInput /> {busy === current.id ? "Filing…" : "File in E-Files"}</Button>
                    <Button size="sm" variant="ghost" disabled={busy === current.id} onClick={() => void dismiss(current).then(() => setOpen(null))}><X /> Dismiss</Button>
                  </>
                ) : <span className="px-2 text-sm text-muted-foreground">{current.status === "filed" ? "Filed in E-Files" : "Dismissed"}</span>}
              </div>
              <div data-testid="inbox-item" className="space-y-4 px-6 py-5">
                <div>
                  <h2 className="break-words text-xl">{current.subject || "(no subject)"}</h2>
                  <p className="mt-1 break-words text-sm"><span className="font-medium">{who(current)}</span> <span className="text-muted-foreground">{current.fromName && current.fromEmail ? `<${current.fromEmail}>` : ""} · {when(current.receivedAt)}</span></p>
                </div>
                {current.body && <p className="max-h-80 overflow-auto whitespace-pre-wrap break-words text-sm">{current.body}</p>}
                {current.attachments.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {current.attachments.map((a, n) => (
                      <li key={`${a.name}-${n}`}>
                        <a className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-sm hover:bg-muted" href={`/api/inbox/${current.id}/file?n=${n}`} download={a.name}><FileDown className="size-4" aria-hidden /> {a.name} <span className="text-xs text-muted-foreground">{size(a.size)}</span></a>
                      </li>
                    ))}
                  </ul>
                )}
                {current.skipped.length > 0 && <p className="text-xs text-muted-foreground">Not kept: {current.skipped.join(", ")}.</p>}
                {current.canReply && (
                  replyTo === current.id ? (
                    <div className="space-y-2 rounded-lg border p-3">
                      <label className="text-xs text-muted-foreground" htmlFor={`reply-${current.id}`}>Reply to {current.fromEmail}, from {data.mailbox?.email}</label>
                      <textarea id={`reply-${current.id}`} value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={5000} rows={4} className="w-full resize-y bg-transparent text-sm outline-none" />
                      <div className="flex gap-2">
                        <Button size="sm" disabled={busy === current.id || !replyText.trim()} onClick={() => void sendReply(current)}><Send /> {busy === current.id ? "Sending…" : "Send reply"}</Button>
                        <Button size="sm" variant="ghost" onClick={() => { setReplyTo(null); setReplyText(""); }}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Button size="sm" variant="outline" onClick={() => { setReplyTo(current.id); setReplyText(""); }}><Reply /> Reply</Button>
                      {current.repliedAt && <span className="text-xs text-muted-foreground">Replied {when(current.repliedAt)}</span>}
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            <div>
              {/* Toolbar */}
              <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-2">
                {selectable.length > 0 && <input type="checkbox" className={box} aria-label="Select all" checked={allChosen} onChange={() => setPicked(allChosen ? new Set() : new Set(selectable.map((i) => i.id)))} />}
                {chosen.length > 0 ? (
                  <>
                    <span className="text-xs tabular-nums text-muted-foreground">{chosen.length} selected</span>
                    <Button size="sm" disabled={!!busy} onClick={() => void fileMany(chosen)}><FolderInput /> File in E-Files</Button>
                    <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void dismissMany(chosen)}><X /> Dismiss</Button>
                  </>
                ) : (
                  null
                )}
                <div className="relative ml-auto w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search mail" aria-label="Search mail" className="h-8 w-full rounded-md bg-muted pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" />
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">{shown.length === 0 ? "0" : `1–${shown.length}`} of {base.length}</span>
              </div>
              {shown.length === 0 && (
                <p className="px-4 py-16 text-center text-sm text-muted-foreground" data-testid={tab === "waiting" && !q && !sender ? "inbox-empty" : undefined}>
                  {q || sender ? "No messages match." : { waiting: "Nothing is waiting. Documents emailed to your address appear here.", replied: "You have not replied to anything yet.", filed: "Nothing has been filed from here yet.", dismissed: "Nothing dismissed.", all: "No mail yet." }[tab]}
                </p>
              )}
              <ul>
                {shown.map((i) => {
                  const snippet = i.body.replace(/\s+/g, " ").trim().slice(0, 140);
                  const unread = i.status === "new";
                  return (
                    <li key={i.id} data-testid="inbox-item" className={cn("group relative flex items-center gap-3 border-b px-4 transition-colors last:border-b-0", unread ? "bg-card hover:bg-muted/60" : "bg-muted/40 text-muted-foreground", picked.has(i.id) && "bg-accent hover:bg-accent")}>
                      {unread ? <input type="checkbox" className={box} aria-label={`Select ${i.subject || "message"}`} checked={picked.has(i.id)} onChange={() => toggle(i.id)} /> : <span className="size-4 shrink-0" aria-hidden />}
                      <button type="button" onClick={() => setOpen(i.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                        <span className={cn("w-36 shrink-0 truncate sm:w-48", unread && "font-semibold")}>{who(i)}</span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className={cn(unread && "font-semibold")}>{i.subject || "(no subject)"}</span>
                          {snippet && <span className="text-muted-foreground"> – {snippet}</span>}
                        </span>
                        {i.attachments.length > 0 && <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex" title={i.attachments.map((a) => a.name).join(", ")}><Paperclip className="size-3.5" aria-hidden />{i.attachments.length}<span className="sr-only"> attachment{i.attachments.length === 1 ? "" : "s"}</span></span>}
                        <span className={cn("w-20 shrink-0 text-right text-xs tabular-nums", unread ? "font-semibold text-foreground" : "")}>{unread ? shortDate(i.receivedAt) : `${i.status === "filed" ? "Filed" : "Dismissed"}`}</span>
                      </button>
                      {unread && (
                        <span className="absolute inset-y-0 right-3 hidden items-center gap-1 bg-inherit pl-4 group-focus-within:flex group-hover:flex">
                          <Button size="icon-sm" variant="ghost" aria-label={`File ${i.subject || "message"} in E-Files`} title="File in E-Files" disabled={busy === i.id || !i.attachments.some((a) => a.available)} onClick={() => void file(i)}><FolderInput /></Button>
                          <Button size="icon-sm" variant="ghost" aria-label={`Dismiss ${i.subject || "message"}`} title="Dismiss" disabled={busy === i.id} onClick={() => void dismiss(i)}><X /></Button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )) : (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">{preview ? "Documents sent to your business will show up here once an email is connected." : ""}</p>
          )}
        </div>
      </section>

      <ConfirmDialog open={disconnecting} title="Disconnect your email?" destructive confirmLabel="Disconnect" description="AdFlo stops checking this mailbox and forgets its saved access. Messages already in the Inbox stay, and nothing in your mailbox is touched." onConfirm={() => void disconnect()} onCancel={() => setDisconnecting(false)} />
      <ConfirmDialog open={replacing} title="Replace the inbox address?" destructive={false} confirmLabel="Replace" description="The current address stops working at once. Anyone who has it will need the new one. Messages already waiting stay." onConfirm={() => void replace()} onCancel={() => setReplacing(false)} />
    </div>
  );
}
