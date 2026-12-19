"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Minus, Package, PackageX, Plus, Save, Search, Send, ShoppingCart, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAudit } from "@/components/audit/use-audit";
import { downloadText } from "@/components/import/csv-source";
import { EmptyState } from "@/components/modules/empty-state";
import { useToday } from "@/components/modules/use-today";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { useSaveToDocuments } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { Button } from "@/components/ui/button";
import { ActionsMenu } from "@/components/ui/split-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviewNote } from "@/components/ui/preview-note";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { textToPdf } from "@/lib/forms/pdf";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { MAX_COUNT, adjust, filterSupplies, isLow, isOut, reorderCsv, reorderGroups, reorderText, suppliesToCsv, summarize, supplyFromForm, toBuy, validateSupply, type SupplyForm } from "@/lib/supplies/logic";
import { SUPPLY_CATEGORIES, type Supply } from "@/lib/supplies/types";

const rid = () => `su-${Math.random().toString(36).slice(2, 10)}`;
const BLANK: SupplyForm = { name: "", category: "Consumables", onHand: "0", reorderAt: "0", restockTo: "", location: "", supplier: "", note: "" };
const toForm = (s: Supply): SupplyForm => ({ name: s.name, category: s.category, onHand: String(s.onHand), reorderAt: String(s.reorderAt), restockTo: s.restockTo ? String(s.restockTo) : "", location: s.location, supplier: s.supplier, note: s.note });

function SupplyDialog({ open, item, draft, onClose, onSave }: { open: boolean; item: Supply | null; draft?: Record<string, string>; onClose: () => void; onSave: (v: SupplyForm) => void }) {
  const [form, setForm] = useState<SupplyForm>(BLANK);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<string | null>(null);
  const key = open ? (item?.id ?? "new") : null;
  if (key !== seen) { setSeen(key); if (key) { setForm(item ? toForm(item) : { ...BLANK, ...(draft ?? {}) }); setErrors({}); } }
  const set = <K extends keyof SupplyForm>(k: K, v: SupplyForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const field = (id: keyof SupplyForm, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`su-${id}`}>{label}</Label>
      <Input id={`su-${id}`} value={form[id]} onChange={(e) => set(id, e.target.value)} aria-invalid={!!errors[id]} aria-describedby={errors[id] ? `su-${id}-err` : undefined} {...props} />
      {errors[id] && <p id={`su-${id}-err`} role="alert" className="text-xs text-destructive">{errors[id]}</p>}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        <DialogTitle>{item ? "Edit supply" : "Add a supply"}</DialogTitle>
        <DialogDescription className="mt-1">How much you have and when to reorder. Individual tools and vehicles belong in Equipment.</DialogDescription>
        <form noValidate className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const errs = validateSupply(form); setErrors(errs); if (Object.keys(errs).length === 0) onSave(form); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("name", "Item", { maxLength: 120, autoComplete: "off", placeholder: "e.g. Wire nuts, nitrile gloves" })}
            <div className="space-y-1.5">
              <Label htmlFor="su-category">Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger id="su-category"><SelectValue /></SelectTrigger>
                <SelectContent>{SUPPLY_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {field("onHand", "Quantity", { inputMode: "numeric", placeholder: "e.g. 12" })}
            {field("reorderAt", "Reorder at", { inputMode: "numeric", placeholder: "e.g. 5" })}
            {field("restockTo", "Restock to (optional)", { inputMode: "numeric", placeholder: "How many to have after buying" })}
            {field("location", "Location", { maxLength: 120, placeholder: "e.g. Truck 2, shop shelf B" })}
            {field("supplier", "Supplier", { maxLength: 120, placeholder: "e.g. Home Depot" })}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="su-note">Note</Label>
            <textarea id="su-note" placeholder="Anything worth remembering" value={form.note} maxLength={1000} onChange={(e) => set("note", e.target.value)} rows={2} className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{item ? "Save changes" : "Add supply"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The count for one supply: type a number (saved on Enter or when you click away), or use minus and plus around it. */
function QuantityInput({ name, value, onCommit }: { name: string; value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    const text = (draft ?? "").trim();
    setDraft(null);
    if (/^\d{1,7}$/.test(text)) onCommit(Math.min(MAX_COUNT, Number(text)));
  };
  return (
    <label className="block text-center">
      <span className="sr-only">Quantity</span>
      <input data-testid="supply-count" aria-label={`Quantity of ${name}`} inputMode="numeric" maxLength={7}
        value={draft ?? String(value)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
        onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); else if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
        className="w-16 rounded-md border bg-background px-1 py-0.5 text-center text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring" />
    </label>
  );
}

/** What the business keeps on hand and runs out of, with a reorder level for each and a ready-made reorder list. It tracks no costs or stock value. */
export function SuppliesPage({ preview, startNew, draft: draftFields }: { preview?: string; startNew?: boolean; draft?: Record<string, string> }) {
  const today = useToday();
  const loading = useRecordsLoading();
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Supplies", "/app/supplies");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Supplies", "/app/supplies");
  const [saved, setSaved] = useRecordsState<Supply>("supplies");
  const list = useMemo(() => saved ?? [], [saved]);
  const latest = useRef(list);
  useEffect(() => { latest.current = list; }, [list]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [show, setShow] = useState<"all" | "low" | "out">("all");
  const [location, setLocation] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Supply | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Supply | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  if (!today || loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;

  const say = (text: string, before?: Supply[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const summary = summarize(list);
  const visible = filterSupplies(list, { query, category, show }).filter((x) => !location || x.location === location);
  const chosen = visible.filter((x) => picked.has(x.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const tally = (key: (x: Supply) => string) => [...list.reduce((m, x) => { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); return m; }, new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const categories = tally((x) => x.category);
  const locations = tally((x) => x.location).slice(0, 6);
  const box = "size-4 shrink-0 rounded-[3px] border-border accent-[var(--primary)]";
  const rail = (id: "all" | "low" | "out", label: string, n: number, Icon: typeof Package) => (
    <button type="button" aria-pressed={show === id} onClick={() => { setShow(id); setPicked(new Set()); }}
      className={cn("flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", show === id ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}>
      <Icon className="size-4" aria-hidden /> <span className="flex-1 text-left">{label}</span>
      <span className={cn("text-xs tabular-nums", id !== "all" && n > 0 && "font-semibold text-foreground")}>{n > 0 ? n : ""}</span>
    </button>
  );
  const chip = (label: string, n: number, on: boolean, click: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={() => { click(); setPicked(new Set()); }}
      className={cn("flex h-8 w-full items-center gap-3 rounded-md px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span><span className="text-xs tabular-nums">{n}</span>
    </button>
  );
  const removeMany = (items: Supply[]) => {
    const before = latest.current; const gone = new Set(items.map((x) => x.id));
    setSaved(before.filter((x) => !gone.has(x.id)));
    audit("deleted", `supplies: ${items.length} items`, "Supplies", "/app/supplies");
    say(`${items.length} item${items.length === 1 ? "" : "s"} deleted.`, before);
    setPicked(new Set());
  };

  const bump = (s: Supply, delta: number) => {
    const next = adjust(s, delta, today);
    if (next.onHand === s.onHand) return;
    setSaved(latest.current.map((x) => (x.id === s.id ? next : x)));
    if (isLow(next) && !isLow(s)) say(`${s.name} is running low: ${next.onHand} left.`);
  };
  /** After a purchase: bring these items up to their restock level in one go. */
  const restock = (items: Supply[], label: string) => {
    const before = latest.current;
    const buy = new Map(items.map((x) => [x.id, toBuy(x)]));
    setSaved(before.map((x) => (buy.has(x.id) ? adjust(x, buy.get(x.id) ?? 0, today) : x)));
    audit("restocked", `supplies: ${label}`, "Supplies", "/app/supplies");
    say(`${label} restocked.`, before);
  };
  const save = (v: SupplyForm) => {
    const item = editing && editing !== "new" ? editing : null;
    const next = supplyFromForm(v, item?.id ?? rid(), today, item ?? undefined);
    const cur = latest.current;
    setSaved(item ? cur.map((x) => (x.id === item.id ? next : x)) : [next, ...cur]);
    audit(item ? "updated" : "added", `supply: ${next.name}`, "Supplies", "/app/supplies");
    say(`${next.name} ${item ? "updated" : "added"}.`);
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Supplies" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Supplies</h1>
          <p className="text-sm text-muted-foreground">What you keep on hand and run out of, with a reorder level for each, so a reorder list is always ready.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Export CSV", icon: <Download />, disabled: list.length === 0, onSelect: () => downloadText(suppliesToCsv(list), `supplies-${today}.csv`, "text/csv") },
            { label: "Save reorder list", icon: <Save />, disabled: summary.low === 0, onSelect: async () => say((await saveToDocuments("Supplies to reorder", textToPdf(reorderText(list, today)), `supplies-to-reorder-${today}.pdf`)).message) },
            { label: "Send reorder list", icon: <Send />, disabled: summary.low === 0, onSelect: () => sendFile({ title: "Supplies to reorder", fileName: `supplies-to-reorder-${today}.pdf`, data: textToPdf(reorderText(list, today)), alternatives: [{ label: "CSV", fileName: `supplies-to-reorder-${today}.csv`, data: reorderCsv(list) }] }) },
          ]} />
        </div>
      </div>
      {sendDialog}

      {preview && <PreviewNote>{preview}</PreviewNote>}
      <p role="status" aria-live="polite" className={notice ? "flex items-center gap-2 text-sm text-muted-foreground" : "sr-only"}>
        {notice?.text}
        {notice?.undo && <Button size="sm" variant="outline" className="h-7" onClick={notice.undo}>Undo</Button>}
      </p>

      {list.length === 0 ? (
        <EmptyState icon={Package} title="List what you keep on hand" description="Add the things you run out of, say how many you have and when to reorder, and AdFlo keeps the reorder list for you."
          points={["Tap minus as you use things and plus as you restock", "See what is running low or out", "Send the reorder list to whoever buys, as a PDF or spreadsheet"]}>
          <Button onClick={() => setEditing("new")}><Plus /> Add supply</Button>
        </EmptyState>
      ) : (
        <section aria-label="Supplies" className="flex flex-col overflow-hidden rounded-xl border bg-card md:flex-row">
          {/* Folder rail */}
          <aside className="shrink-0 space-y-4 border-b p-3 md:w-60 md:border-b-0 md:border-r">
            <Button className="w-full justify-start" onClick={() => setEditing("new")}><Plus /> Add supply</Button>
            <div className="space-y-0.5">
              {rail("all", "All supplies", summary.count, Package)}
              {rail("low", "Running low", summary.low, ShoppingCart)}
              {rail("out", "Out", summary.out, PackageX)}
            </div>
            {categories.length > 0 && (
              <div className="space-y-1 border-t pt-3">
                <p className="px-3 text-xs text-muted-foreground">Categories</p>
                {categories.map(([c, n]) => chip(c, n, category === c, () => setCategory(category === c ? "all" : c)))}
              </div>
            )}
            {locations.length > 0 && (
              <div className="space-y-1 border-t pt-3">
                <p className="px-3 text-xs text-muted-foreground">Locations</p>
                {locations.map(([l, n]) => chip(l, n, location === l, () => setLocation(location === l ? "" : l)))}
              </div>
            )}
          </aside>

          <div className="min-w-0 flex-1">
            <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-2">
              <input type="checkbox" className={box} aria-label="Select all" checked={visible.length > 0 && chosen.length === visible.length} onChange={() => setPicked(chosen.length === visible.length ? new Set() : new Set(visible.map((x) => x.id)))} />
              {chosen.length > 0 && (
                <>
                  <span className="text-xs tabular-nums text-muted-foreground">{chosen.length} selected</span>
                  {chosen.some(isLow) && <Button size="sm" onClick={() => { restock(chosen.filter(isLow), `${chosen.filter(isLow).length} item${chosen.filter(isLow).length === 1 ? "" : "s"}`); setPicked(new Set()); }}><Check /> Restocked</Button>}
                  <Button size="sm" variant="ghost" onClick={() => removeMany(chosen)}><Trash2 /> Delete</Button>
                </>
              )}
              <div className="relative ml-auto w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search supplies" aria-label="Search supplies" className="h-8 w-full rounded-md bg-muted pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">{visible.length === 0 ? "0" : `1–${visible.length}`} of {list.length}</span>
            </div>

            {show === "low" && summary.low > 0 && (
              <div data-testid="to-buy" className="space-y-2 border-b bg-muted/30 px-4 py-3">
                <p className="text-sm font-medium">To buy</p>
                {reorderGroups(list).map((g) => (
                  <div key={g.supplier || "none"} className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm"><span className="font-medium">{g.supplier || "No supplier set"}</span> <span className="text-muted-foreground">{g.items.map((i) => `${i.name} × ${i.buy}`).join(", ")}</span></p>
                    <Button size="sm" variant="outline" className="shrink-0" onClick={() => restock(g.items, g.supplier || "Items")}><Check /> Restocked</Button>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">Built from your counts. Tap Restocked after buying and each count goes back up to its restock level. Save or send the list from Share and export.</p>
              </div>
            )}

            {visible.length === 0 ? (
              <p className="px-4 py-16 text-center text-sm text-muted-foreground">No supplies match.</p>
            ) : (
              <ul>
                {visible.map((s) => {
                  const flag = isOut(s) ? "Out" : isLow(s) ? "Running low" : "";
                  return (
                    <li key={s.id} data-testid="supply-row" className={cn("group flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 transition-colors last:border-b-0 hover:bg-muted/50", picked.has(s.id) && "bg-accent hover:bg-accent")}>
                      <input type="checkbox" className={box} aria-label={`Select ${s.name}`} checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
                      <button type="button" onClick={() => setEditing(s)} className="flex min-w-0 flex-1 basis-56 items-center gap-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Edit ${s.name}`}>
                        <span className={cn("w-40 shrink-0 truncate sm:w-48", flag && "font-semibold")}>{s.name}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {flag && <span className={cn("mr-2 font-medium", isOut(s) ? "text-red-700" : "text-amber-800")}>{flag}</span>}
                          {[s.category, s.reorderAt > 0 ? `reorder at ${s.reorderAt}` : "no reorder level", isLow(s) && `buy ${toBuy(s)}`, s.location, s.supplier].filter(Boolean).join(" · ")}
                        </span>
                      </button>
                      <div className="flex items-center gap-1">
                        <Button size="icon-sm" variant="outline" aria-label={`Use one ${s.name}`} disabled={s.onHand === 0} onClick={() => bump(s, -1)}><Minus /></Button>
                        <QuantityInput name={s.name} value={s.onHand} onCommit={(n) => bump(s, n - s.onHand)} />
                        <Button size="icon-sm" variant="outline" aria-label={`Add one ${s.name}`} onClick={() => bump(s, 1)}><Plus /></Button>
                      </div>
                      <div className="flex items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setDeleting(s)}><Trash2 /></Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      <SupplyDialog open={editing !== null} item={editing && editing !== "new" ? editing : null} draft={editing === "new" ? draftFields : undefined} onClose={() => setEditing(null)} onSave={save} />
      <ConfirmDialog
        open={!!deleting} title="Delete this supply?" description={<>{deleting?.name} will be removed from the list.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) { const before = latest.current; setSaved(before.filter((e) => e.id !== deleting.id)); audit("deleted", `supply: ${deleting.name}`, "Supplies", "/app/supplies"); say(`${deleting.name} deleted.`, before); } setDeleting(null); }}
      />
    </div>
  );
}
