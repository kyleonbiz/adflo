"use client";

import { OPEN_ADDY } from "@/components/assistant/addy-widget";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, Download, FileSpreadsheet, MessageCircle, Package, Plus, Save, Search, Send, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAudit } from "@/components/audit/use-audit";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { EmptyState } from "@/components/modules/empty-state";
import { useToday } from "@/components/modules/use-today";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { useSaveToDocuments } from "@/components/save-to-documents";
import { useSendDocument } from "@/components/send-document";
import { Button } from "@/components/ui/button";
import { ActionsMenu } from "@/components/ui/split-button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviewNote } from "@/components/ui/preview-note";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { textToPdf } from "@/lib/forms/pdf";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";
import { adjust, filterSupplies, isLow, isOut, reorderCsv, reorderGroups, reorderText, suppliesToCsv, summarize, supplyFromForm, toBuy, validateSupply, type SupplyForm } from "@/lib/supplies/logic";
import { SUPPLY_CATEGORIES, type Supply } from "@/lib/supplies/types";

type SortKey = "name" | "onHand" | "reorderAt" | "category" | "location";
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
        <DialogTitle>{item ? "Edit inventory item" : "Add inventory"}</DialogTitle>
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
            <Button type="submit">{item ? "Save changes" : "Add inventory"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "name", dir: "asc" });
  const [searchOpen, setSearchOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Supply | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Supply | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  if (!today || loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-14" /><Skeleton className="h-40" /></div>;

  const say = (text: string, before?: Supply[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const summary = summarize(list);
  const visible = filterSupplies(list, { query, category, show }).filter((x) => !location || x.location === location);
  const chosen = visible.filter((x) => picked.has(x.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const tally = (key: (x: Supply) => string) => [...list.reduce((m, x) => { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); return m; }, new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const categories = tally((x) => x.category);
  const locations = tally((x) => x.location).slice(0, 6);
  const box = "size-4 shrink-0 rounded-[3px] border-border accent-[var(--primary)]";
  const sorted = [...visible].sort((x, y) => {
    const dir = sort.dir === "asc" ? 1 : -1;
    const a = x[sort.key]; const b = y[sort.key];
    return (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b))) * dir;
  });
  const head = (key: SortKey, label: string, extra?: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("px-3 py-2 text-left font-medium", extra)}>
      <button type="button" onClick={() => setSort((c) => ({ key, dir: c.key === key && c.dir === "asc" ? "desc" : "asc" }))} className="inline-flex items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {label}
        {sort.key === key ? (sort.dir === "asc" ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />) : <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden />}
      </button>
    </th>
  );
  const filterCount = (show !== "all" ? 1 : 0) + (category !== "all" ? 1 : 0) + (location ? 1 : 0) + (query.trim() ? 1 : 0);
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

  const allSelected = sorted.length > 0 && chosen.length === sorted.length;
  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Inventory" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
          <p className="text-sm text-muted-foreground">What you keep on hand and run out of, with a reorder level for each, so a reorder list is always ready.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Export CSV", icon: <Download />, disabled: list.length === 0, onSelect: () => downloadText(suppliesToCsv(list), `inventory-${today}.csv`, "text/csv") },
            { label: "Export Excel / Sheets", icon: <FileSpreadsheet />, disabled: list.length === 0, onSelect: () => void downloadXlsxFromCsv(suppliesToCsv(list), `inventory-${today}.xlsx`) },
            { label: "Save reorder list", icon: <Save />, disabled: summary.low === 0, onSelect: async () => say((await saveToDocuments("Inventory to reorder", textToPdf(reorderText(list, today)), `inventory-to-reorder-${today}.pdf`)).message) },
            { label: "Send reorder list", icon: <Send />, disabled: summary.low === 0, onSelect: () => sendFile({ title: "Inventory to reorder", fileName: `inventory-to-reorder-${today}.pdf`, data: textToPdf(reorderText(list, today)), alternatives: [{ label: "CSV", fileName: `inventory-to-reorder-${today}.csv`, data: reorderCsv(list) }] }) },
          ]} />
          <Button variant="outline" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_ADDY, { detail: { ask: "What inventory is running low?" } }))}><MessageCircle /> Ask</Button>
          <Button onClick={() => setEditing("new")}><Plus /> Add inventory</Button>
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
          points={["Use Quick actions to count things down as you use them and up as you restock", "See what is running low or out", "Send the reorder list to whoever buys, as a PDF or spreadsheet"]}>
          <Button onClick={() => setEditing("new")}><Plus /> Add inventory</Button>
        </EmptyState>
      ) : (
        <section aria-label="Inventory" className="space-y-3">
          <div className="overflow-hidden rounded-md border-2 border-primary bg-muted/40">
            <button type="button" aria-expanded={searchOpen} onClick={() => setSearchOpen((o) => !o)} className="flex h-14 w-full items-center justify-center gap-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Search className="size-4" aria-hidden /> {searchOpen ? "Hide search" : "Click here to search"}
              {filterCount > 0 && <span className="font-normal text-muted-foreground">({filterCount} applied)</span>}
              <ChevronDown className={cn("size-4 transition-transform", searchOpen && "rotate-180")} aria-hidden />
            </button>
            {searchOpen && (
              <div className="grid gap-3 border-t border-primary/30 bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input value={query} onChange={(e) => { setQuery(e.target.value); setPicked(new Set()); }} placeholder="Search inventory" aria-label="Search inventory" />
                <Select value={show} onValueChange={(v) => { setShow(v as "all" | "low" | "out"); setPicked(new Set()); }}>
                  <SelectTrigger aria-label="Filter by stock"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All items ({summary.count})</SelectItem>
                    <SelectItem value="low">Running low ({summary.low})</SelectItem>
                    <SelectItem value="out">Out ({summary.out})</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={category} onValueChange={(v) => { setCategory(v); setPicked(new Set()); }}>
                  <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {categories.map(([c, n]) => <SelectItem key={c} value={c}>{c} ({n})</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={location || "all"} onValueChange={(v) => { setLocation(v === "all" ? "" : v); setPicked(new Set()); }}>
                  <SelectTrigger aria-label="Filter by location"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All locations</SelectItem>
                    {locations.map(([l, n]) => <SelectItem key={l} value={l}>{l} ({n})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 border bg-card text-sm" role="toolbar" aria-label="Bulk actions">
            <span className="bg-muted px-4 py-2.5 text-muted-foreground">Bulk actions</span>
            <Button size="sm" variant="ghost" className="text-primary" disabled={!chosen.some(isLow)} onClick={() => { restock(chosen.filter(isLow), `${chosen.filter(isLow).length} item${chosen.filter(isLow).length === 1 ? "" : "s"}`); setPicked(new Set()); }}><Check /> Restocked</Button>
            <Button size="sm" variant="ghost" className="text-primary" disabled={chosen.length === 0} onClick={() => removeMany(chosen)}><Trash2 /> Delete</Button>
          </div>
          <p className="text-sm tabular-nums">{chosen.length} selected</p>

          {show === "low" && summary.low > 0 && (
            <div data-testid="to-buy" className="space-y-2 rounded-md border bg-muted/30 px-4 py-3">
              <p className="text-sm font-medium">To buy</p>
              {reorderGroups(list).map((g) => (
                <div key={g.supplier || "none"} className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm"><span className="font-medium">{g.supplier || "No supplier set"}</span> <span className="text-muted-foreground">{g.items.map((i) => `${i.name} × ${i.buy}`).join(", ")}</span></p>
                  <Button size="sm" variant="outline" className="shrink-0" onClick={() => restock(g.items, g.supplier || "Items")}><Check /> Restocked</Button>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">Built from your counts. Select Restocked after buying and each count goes back up to its restock level. Save or send the list from Share and export.</p>
            </div>
          )}

          {sorted.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-16 text-center text-sm text-muted-foreground">No inventory matches.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/60">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2"><input type="checkbox" className={box} aria-label="Select all" checked={allSelected} onChange={() => setPicked(allSelected ? new Set() : new Set(sorted.map((x) => x.id)))} /></th>
                    {head("name", "Name")}{head("onHand", "Quantity")}{head("reorderAt", "Reorder", "hidden md:table-cell")}{head("category", "Category", "hidden md:table-cell")}{head("location", "Location", "hidden md:table-cell")}
                    <th scope="col" className="px-1 py-2 md:w-32 md:px-3"><span className="sr-only">Quick actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s) => {
                    const flag = isOut(s) ? "Out" : isLow(s) ? "Running low" : "";
                    return (
                      <tr key={s.id} data-testid="supply-row" className={cn("border-b align-top last:border-b-0 hover:bg-muted/40", picked.has(s.id) && "bg-accent hover:bg-accent")}>
                        <td className="px-3 py-3"><input type="checkbox" className={box} aria-label={`Select ${s.name}`} checked={picked.has(s.id)} onChange={() => toggle(s.id)} /></td>
                        <td className="px-3 py-3">
                          <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} className="rounded text-left text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{s.name}</button>
                          {flag && <p className={cn("text-xs", isOut(s) ? "text-red-700" : "text-amber-800")}>{flag}{isLow(s) && ` · buy ${toBuy(s)}`}</p>}
                          <p className="text-xs text-muted-foreground md:hidden">{[s.category, s.location, s.reorderAt > 0 && `reorder at ${s.reorderAt}`].filter(Boolean).join(" · ")}</p>
                        </td>
                        <td className={cn("px-3 py-3 tabular-nums", isLow(s) && "font-medium text-red-600")} data-testid="supply-count">{s.onHand}</td>
                        <td className="hidden px-3 py-3 tabular-nums md:table-cell">{s.reorderAt}</td>
                        <td className="hidden px-3 py-3 md:table-cell">{s.category}</td>
                        <td className="hidden px-3 py-3 md:table-cell">{s.location}</td>
                        <td className="px-1 py-3 text-right md:px-3">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="link" size="sm" aria-label={`Quick actions for ${s.name}`}><span className="hidden md:inline">Quick actions</span><span className="md:hidden">Actions</span> <ChevronDown className="size-3.5" aria-hidden /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setEditing(s)}>Edit</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => bump(s, 1)}>Add one</DropdownMenuItem>
                              <DropdownMenuItem disabled={s.onHand === 0} onSelect={() => bump(s, -1)}>Use one</DropdownMenuItem>
                              {isLow(s) && <DropdownMenuItem onSelect={() => restock([s], s.name)}>Restocked</DropdownMenuItem>}
                              <DropdownMenuItem onSelect={() => setDeleting(s)}>Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <SupplyDialog open={editing !== null} item={editing && editing !== "new" ? editing : null} draft={editing === "new" ? draftFields : undefined} onClose={() => setEditing(null)} onSave={save} />
      <ConfirmDialog
        open={!!deleting} title="Delete this item?" description={<>{deleting?.name} will be removed from the list.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) { const before = latest.current; setSaved(before.filter((e) => e.id !== deleting.id)); audit("deleted", `supply: ${deleting.name}`, "Supplies", "/app/supplies"); say(`${deleting.name} deleted.`, before); } setDeleting(null); }}
      />
    </div>
  );
}
