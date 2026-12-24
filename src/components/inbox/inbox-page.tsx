"use client";

import { replaceSearch } from "@/lib/url-filters";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowLeft, Check, Copy, FileDown, Pencil, FolderInput, Inbox, Mail, Mails, Paperclip, RefreshCw, Reply, Search, Send, Unplug, X } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PreviewNote } from "@/components/ui/preview-note";
import { Skeleton } from "@/components/ui/skeleton";
import { createHttpApi } from "@/lib/dms/client/http-api";
import { toDmsError } from "@/lib/dms/errors";
import { DEFAULT_INBOX_DOMAIN, MAX_RECIPIENTS, parseRecipients } from "@/lib/inbox/logic";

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
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({ to: "", subject: "", text: "" });
  const [composeError, setComposeError] = useState("");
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
    replaceSearch("");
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
      setNotice(`${n} file${n === 1 ? "" : "s"} filed in E-Files`);
      await load();
    } catch (e) {
      setError(e instanceof Error && !("code" in e) ? e.message : toDmsError(e).message);
    } finally { setBusy(null); }
  }

  async function dismiss(item: Item) {
    setBusy(item.id); setError(""); setNotice("");
    if (await post({ action: "handle", id: item.id, status: "dismissed" })) { setNotice("Dismissed"); await load(); }
    setBusy(null);
  }

  async function replace() {
    setReplacing(false); setError("");
    if (await post({ action: "replace" })) { setNotice("The address was replaced. The old one no longer works."); await load(); }
  }

  async function checkNow() {
    setBusy("sync"); setError(""); setNotice("");
    if (await post2("/api/inbox/mailbox", { action: "sync" }, (n) => setNotice(n === 0 ? "Nothing new" : `${n} new message${n === 1 ? "" : "s"}`))) await load();
    setBusy(null);
  }
  async function disconnect() {
    setDisconnecting(false); setError("");
    if (await post2("/api/inbox/mailbox", { action: "disconnect" })) { setNotice("Your email was disconnected. Messages already here stay."); await load(); }
  }
  async function sendReply(item: Item) {
    setBusy(item.id); setError(""); setNotice("");
    if (await post2("/api/inbox/reply", { id: item.id, text: replyText })) { setNotice(`Reply sent to ${item.fromEmail}`); setReplyTo(null); setReplyText(""); await load(); }
    setBusy(null);
  }
  async function sendNewEmail() {
    const { ok, bad } = parseRecipients(draft.to);
    if (ok.length === 0) { setComposeError(bad.length > 0 ? `Check the address: ${bad[0]}` : "Add who it is for"); return; }
    if (bad.length > 0) { setComposeError(`Check the address: ${bad[0]}`); return; }
    if (ok.length > MAX_RECIPIENTS) { setComposeError(`Send to ${MAX_RECIPIENTS} people or fewer at a time`); return; }
    if (!draft.text.trim()) { setComposeError("Write a message first"); return; }
    setBusy("compose"); setComposeError(""); setError(""); setNotice("");
    const res = await fetch("/api/inbox/compose", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    setBusy(null);
    if (!res.ok || !body?.ok) { setComposeError(body?.error ?? "The email was not sent. Try again"); return; }
    audit("sent an email to", ok.join(", "), "Documents", "/app/inbox");
    setNotice(`Email sent to ${ok.length === 1 ? ok[0] : `${ok.length} people`}`);
    setComposing(false); setDraft({ to: "", subject: "", text: "" });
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
  const shown = [...base].sort((x, y) => y.receivedAt.localeCompare(x.receivedAt)).filter((i) => !q || [i.fromName, i.fromEmail, i.subject, i.body, ...i.attachments.map((a) => a.name)].some((x) => x.toLowerCase().includes(q)));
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
  const dayGroup = (iso: string) => { const d = new Date(iso); const t = new Date(); const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); const diff = Math.round((day(t) - day(d)) / 86_400_000); return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : "Earlier"; };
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

      <section aria-label="Your email" className="flex min-h-[34rem] flex-col overflow-hidden rounded-xl border bg-card md:flex-row">
        {/* Folder rail */}
        <aside className="shrink-0 space-y-4 border-b p-3 md:w-60 md:border-b-0 md:border-r">
          {connected && <Button className="w-full justify-start" onClick={() => { setComposeError(""); setComposing(true); }}><Pencil /> Compose</Button>}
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

        {/* List and reading pane, side by side on a wide screen like a mail app */}
        {data?.ready ? (
          <div className="flex min-w-0 flex-1 flex-col 2xl:flex-row">
            <div className={cn("min-w-0 2xl:w-[26rem] 2xl:shrink-0 2xl:border-r", current && "hidden 2xl:block")}>
              <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-2">
                {selectable.length > 0 && <input type="checkbox" className={box} aria-label="Select all" checked={allChosen} onChange={() => setPicked(allChosen ? new Set() : new Set(selectable.map((i) => i.id)))} />}
                {chosen.length > 0 ? (
                  <>
                    <span className="text-xs tabular-nums text-muted-foreground">{chosen.length} selected</span>
                    <Button size="sm" disabled={!!busy} onClick={() => void fileMany(chosen)}><FolderInput /> File</Button>
                    <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void dismissMany(chosen)}><X /> Dismiss</Button>
                  </>
                ) : (
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search mail" aria-label="Search mail" className="h-8 w-full rounded-md bg-muted pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" />
                  </div>
                )}
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">{shown.length === 0 ? "0" : `1–${shown.length}`} of {base.length}</span>
              </div>
              {shown.length === 0 && (
                <div className="px-6 py-16 text-center" data-testid={tab === "waiting" && !q && !sender ? "inbox-empty" : undefined}>
                  <p className="text-sm font-medium">{q || sender ? "No messages match" : tab === "waiting" ? "You are all caught up" : "Nothing here yet"}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{q || sender ? "Try a different search or sender." : { waiting: "Nothing is waiting. Documents emailed to your address appear here.", replied: "Messages you reply to show up here.", filed: "Documents you file from the inbox show up here.", dismissed: "Messages you dismiss show up here.", all: "No mail yet." }[tab]}</p>
                </div>
              )}
              <ul>
                {shown.map((i, idx) => {
                  const snippet = i.body.replace(/\s+/g, " ").trim().slice(0, 140);
                  const unread = i.status === "new";
                  const group = dayGroup(i.receivedAt);
                  const newGroup = idx === 0 || dayGroup(shown[idx - 1].receivedAt) !== group;
                  const active = open === i.id;
                  return (
                    <li key={i.id} data-testid="inbox-item">
                      {newGroup && <p className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">{group}</p>}
                      <div className={cn("group relative flex items-start gap-3 border-b px-4 transition-colors", active ? "bg-accent shadow-[inset_2px_0_0_var(--primary)]" : picked.has(i.id) ? "bg-accent/60" : unread ? "bg-card hover:bg-muted/60" : "bg-muted/30 text-muted-foreground hover:bg-muted/60")}>
                        <input type="checkbox" className={cn(box, "mt-3", !unread && "invisible")} aria-label={`Select ${i.subject || "message"}`} checked={picked.has(i.id)} onChange={() => toggle(i.id)} disabled={!unread} />
                        <button type="button" onClick={() => setOpen(i.id)} className="grid min-w-0 flex-1 grid-cols-[10rem_minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:gap-x-2 2xl:gap-y-0.5">
                          <span className={cn("truncate", unread && "font-semibold")}>{who(i)}</span>
                          <span className="min-w-0 truncate 2xl:col-span-2 2xl:row-start-2 2xl:block">
                            <span className={cn("2xl:block 2xl:truncate", unread && "font-medium")}>{i.subject || "(no subject)"}</span>
                            <span className="text-muted-foreground 2xl:block 2xl:truncate 2xl:text-xs"><span className="2xl:hidden"> – </span>{snippet || "No message text"}</span>
                          </span>
                          <span className="flex items-center gap-2 2xl:col-start-2 2xl:row-start-1">
                            {i.attachments.length > 0 && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label={`${i.attachments.length} attachment${i.attachments.length === 1 ? "" : "s"}`} />}
                            <span className={cn("w-16 text-right text-xs tabular-nums 2xl:w-auto", unread ? "text-foreground" : "text-muted-foreground")}>{unread ? shortDate(i.receivedAt) : i.status === "filed" ? "Filed" : "Dismissed"}</span>
                          </span>
                        </button>
                        {unread && (
                          <span className="absolute bottom-1.5 right-3 hidden items-center gap-1 rounded-md bg-card shadow-sm group-focus-within:flex group-hover:flex">
                            <Button size="icon-sm" variant="ghost" aria-label={`File ${i.subject || "message"} in E-Files`} title="File in E-Files" disabled={busy === i.id || !i.attachments.some((a) => a.available)} onClick={() => void file(i)}><FolderInput /></Button>
                            <Button size="icon-sm" variant="ghost" aria-label={`Dismiss ${i.subject || "message"}`} title="Dismiss" disabled={busy === i.id} onClick={() => void dismiss(i)}><X /></Button>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Reading pane */}
            <div className={cn("min-w-0 flex-1", !current && "hidden 2xl:block")}>
              {current ? (
                <article aria-label={current.subject || "Message"}>
                  <div className="flex flex-wrap items-center gap-1 border-b px-4 py-2">
                    <Button size="icon-sm" variant="ghost" className="2xl:hidden" aria-label="Back to the list" onClick={() => setOpen(null)}><ArrowLeft /></Button>
                    {current.status === "new" ? (
                      <>
                        <Button size="sm" disabled={busy === current.id || !current.attachments.some((a) => a.available)} onClick={() => void file(current).then(() => setOpen(null))}><FolderInput /> {busy === current.id ? "Filing…" : "File in E-Files"}</Button>
                        <Button size="sm" variant="ghost" disabled={busy === current.id} onClick={() => void dismiss(current).then(() => setOpen(null))}><X /> Dismiss</Button>
                      </>
                    ) : <span className="px-2 text-sm text-muted-foreground">{current.status === "filed" ? "Filed in E-Files" : "Dismissed"}</span>}
                    {current.canReply && replyTo !== current.id && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { setReplyTo(current.id); setReplyText(""); }}><Reply /> Reply</Button>}
                  </div>
                  <div className="space-y-5 px-6 py-5">
                    <h2 className="break-words text-xl">{current.subject || "(no subject)"}</h2>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-4 text-sm">
                      <div className="min-w-0">
                        <p className="break-words"><span className="font-medium">{who(current)}</span> {current.fromName && current.fromEmail && <span className="text-muted-foreground">&lt;{current.fromEmail}&gt;</span>}</p>
                        <p className="text-xs text-muted-foreground">to {data.mailbox?.email ?? address}</p>
                      </div>
                      <p className="text-xs tabular-nums text-muted-foreground">{when(current.receivedAt)}</p>
                    </div>
                    {current.body ? <p className="whitespace-pre-wrap break-words text-sm leading-6">{current.body}</p> : <p className="text-sm text-muted-foreground">No message text</p>}
                    {current.attachments.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">{current.attachments.length} attachment{current.attachments.length === 1 ? "" : "s"}</p>
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {current.attachments.map((a, n) => (
                            <li key={`${a.name}-${n}`}>
                              <a className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm transition-colors hover:bg-muted" href={`/api/inbox/${current.id}/file?n=${n}`} download={a.name}>
                                <FileDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{size(a.size)}</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {current.skipped.length > 0 && <p className="text-xs text-muted-foreground">Not kept: {current.skipped.join(", ")}</p>}
                    {current.repliedAt && <p className="text-xs text-muted-foreground">You replied {when(current.repliedAt)}</p>}
                    {current.canReply && replyTo === current.id && (
                      <div className="space-y-2 rounded-lg border p-3 focus-within:ring-2 focus-within:ring-ring">
                        <label className="text-xs text-muted-foreground" htmlFor={`reply-${current.id}`}>Reply to {current.fromEmail}, from {data.mailbox?.email}</label>
                        <textarea id={`reply-${current.id}`} value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={5000} rows={5} autoFocus className="w-full resize-y bg-transparent text-sm outline-none" />
                        <div className="flex gap-2">
                          <Button size="sm" disabled={busy === current.id || !replyText.trim()} onClick={() => void sendReply(current)}><Send /> {busy === current.id ? "Sending…" : "Send"}</Button>
                          <Button size="sm" variant="ghost" onClick={() => { setReplyTo(null); setReplyText(""); }}>Discard</Button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              ) : (
                <div className="flex h-full min-h-72 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
                  <Mail className="size-8" aria-hidden />
                  <p className="text-sm">{waiting.length > 0 ? `Select a message to read. ${waiting.length} waiting.` : "Select a message to read"}</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="flex-1 px-4 py-16 text-center text-sm text-muted-foreground">{preview ? "Documents sent to your business will show up here once an email is connected." : ""}</p>
        )}
      </section>

      <Dialog open={composing} onOpenChange={(o) => { if (!o && busy !== "compose") setComposing(false); }}>
        <DialogContent className="max-w-2xl p-0">
          <div className="border-b px-6 py-4">
            <DialogTitle>New email</DialogTitle>
            <DialogDescription className="mt-1">Sent from {data?.ready && data.mailbox ? data.mailbox.email : "your connected email"}. Plain text, up to {MAX_RECIPIENTS} people, no attachments.</DialogDescription>
          </div>
          <form noValidate className="divide-y" onSubmit={(e) => { e.preventDefault(); void sendNewEmail(); }}>
            <label className="flex items-center gap-3 px-6 py-2 text-sm">
              <span className="w-14 shrink-0 text-muted-foreground">To</span>
              <input value={draft.to} onChange={(e) => { setDraft({ ...draft, to: e.target.value }); setComposeError(""); }} autoFocus placeholder="name@company.com, another@company.com" maxLength={2000} className="h-8 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
            </label>
            <label className="flex items-center gap-3 px-6 py-2 text-sm">
              <span className="w-14 shrink-0 text-muted-foreground">Subject</span>
              <input value={draft.subject} onChange={(e) => { setDraft({ ...draft, subject: e.target.value }); setComposeError(""); }} maxLength={200} className="h-8 min-w-0 flex-1 bg-transparent outline-none" />
            </label>
            <label className="block px-6 py-3">
              <span className="sr-only">Message</span>
              <textarea value={draft.text} onChange={(e) => { setDraft({ ...draft, text: e.target.value }); setComposeError(""); }} rows={10} maxLength={10000} placeholder="Write your message" className="w-full resize-y bg-transparent text-sm leading-6 outline-none placeholder:text-muted-foreground" />
            </label>
            <div className="flex flex-wrap items-center gap-2 px-6 py-3">
              <Button type="submit" disabled={busy === "compose"}><Send /> {busy === "compose" ? "Sending…" : "Send"}</Button>
              <Button type="button" variant="ghost" disabled={busy === "compose"} onClick={() => setComposing(false)}>Discard</Button>
              {composeError && <p role="alert" className="text-sm text-destructive">{composeError}</p>}
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={disconnecting} title="Disconnect your email?" destructive confirmLabel="Disconnect" description="AdFlo stops checking this mailbox and forgets its saved access. Messages already in the Inbox stay, and nothing in your mailbox is touched." onConfirm={() => void disconnect()} onCancel={() => setDisconnecting(false)} />
      <ConfirmDialog open={replacing} title="Replace the inbox address?" destructive={false} confirmLabel="Replace" description="The current address stops working at once. Anyone who has it will need the new one. Messages already waiting stay." onConfirm={() => void replace()} onCancel={() => setReplacing(false)} />
    </div>
  );
}
