"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Minus, Package, Pencil, Plus, Save, Search, Send, Trash2 } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { downloadText } from "@/components/import/csv-source";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { useSaveToDocuments } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { Badge } from "@/components/ui/badge";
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
    <label className="block min-w-16 text-center leading-tight">
      <span className="block text-[11px] text-muted-foreground">Quantity</span>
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
  const [editing, setEditing] = useState<Supply | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Supply | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  if (!today || loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;

  const say = (text: string, before?: Supply[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const summary = summarize(list);
  const visible = filterSupplies(list, { query, category, show });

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
          <Button onClick={() => setEditing("new")}><Plus /> Add supply</Button>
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
        <>
          <section aria-label="Summary" className="grid gap-3 sm:grid-cols-3">
            <SummaryTile label="Supplies" value={summary.count} tone="text-primary" onClick={() => setShow("all")} pressed={show === "all"} />
            <SummaryTile label="Running low" value={summary.low} tone="text-amber-600" onClick={() => setShow("low")} pressed={show === "low"} />
            <SummaryTile label="Out" value={summary.out} tone="text-red-600" onClick={() => setShow("out")} pressed={show === "out"} />
          </section>

          {summary.low > 0 && (
            <section aria-label="To buy" className="space-y-3" data-testid="to-buy">
              <h2 className="text-sm font-medium">To buy <span className="ml-1 text-xs font-normal tabular-nums text-muted-foreground">{summary.low}</span></h2>
              <div className="divide-y rounded-xl border bg-card">
                {reorderGroups(list).map((g) => (
                  <div key={g.supplier || "none"} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">{g.supplier || "No supplier set"}</p>
                      <Button size="sm" variant="outline" onClick={() => restock(g.items, g.supplier || "Items")}><Check /> Restocked</Button>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{g.items.map((i) => `${i.name} × ${i.buy}`).join(", ")}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Built from your counts. Tap Restocked after buying and each count goes back up to its restock level. Save or send the list from the buttons above.</p>
            </section>
          )}

          <section aria-label="Supplies list" className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search item, location or supplier" aria-label="Search supplies" className="pl-9" />
              </div>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Filter by category" className="sm:w-52"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Every category</SelectItem>{SUPPLY_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={show} onValueChange={(v) => setShow(v as typeof show)}>
                <SelectTrigger aria-label="Filter by stock" className="sm:w-44"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="low">Running low</SelectItem><SelectItem value="out">Out</SelectItem></SelectContent>
              </Select>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">No supplies match these filters.</div>
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {visible.map((s) => (
                  <li key={s.id} data-testid="supply-row" className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{s.name}</span>
                        <Badge variant="muted">{s.category}</Badge>
                        {isOut(s) ? <Badge variant="danger">Out</Badge> : isLow(s) && <Badge variant="warning">Running low</Badge>}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">
                        {[s.reorderAt > 0 ? `Reorder at ${s.reorderAt}` : "No reorder level", isLow(s) && `buy ${toBuy(s)}`, s.location, s.supplier].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="icon-sm" variant="outline" aria-label={`Use one ${s.name}`} disabled={s.onHand === 0} onClick={() => bump(s, -1)}><Minus /></Button>
                      <QuantityInput name={s.name} value={s.onHand} onCommit={(n) => bump(s, n - s.onHand)} />
                      {isLow(s) && <Button size="sm" variant="ghost" aria-label={`Restocked ${s.name}`} onClick={() => restock([s], s.name)}>Restocked</Button>}
                      <Button size="icon-sm" variant="outline" aria-label={`Add one ${s.name}`} onClick={() => bump(s, 1)}><Plus /></Button>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setDeleting(s)}><Trash2 /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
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
