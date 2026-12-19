"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CircleDollarSign, Download, FileCheck2, FileSpreadsheet, HandCoins, Paperclip, Pencil, Plus, ReceiptText, Save, Search, Send, Trash2 } from "lucide-react";
import { useAudit } from "@/components/audit/use-audit";
import { downloadText, downloadXlsxFromCsv } from "@/components/import/csv-source";
import { EmptyState } from "@/components/modules/empty-state";
import { SummaryTile } from "@/components/modules/summary-tile";
import { useToday } from "@/components/modules/use-today";
import { RecordBreadcrumb } from "@/components/records/record-layout";
import { useIsPreview, useSaveToDocuments } from "@/components/save-to-documents";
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
import { createHttpApi } from "@/lib/dms/client/http-api";
import { toDmsError } from "@/lib/dms/errors";
import { formatDayLong } from "@/lib/dates";
import { expenseFromForm, expensesText, expensesToCsv, filterExpenses, formatMoney, isToRepay, markRepaid, monthsOf, paidWithLabel, summarize, totalCents, validateExpense, type ExpenseForm } from "@/lib/expenses/logic";
import { EXPENSE_CATEGORIES, PAID_WITH, type Expense } from "@/lib/expenses/types";
import { textToPdf } from "@/lib/forms/pdf";
import { useRecordsLoading, useRecordsState } from "@/lib/records/storage";

const rid = () => `ex-${Math.random().toString(36).slice(2, 10)}`;
const RECEIPT_TYPES = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const slug = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join("-") || "expense";
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" });
const blank = (today: string): ExpenseForm => ({ on: today, vendor: "", amount: "", category: "Materials", paidWith: "card", job: "", note: "" });
const toForm = (x: Expense): ExpenseForm => ({ on: x.on, vendor: x.vendor, amount: (x.amountCents / 100).toFixed(2), category: x.category, paidWith: x.paidWith, job: x.job, note: x.note });

function ExpenseDialog({ open, item, today, draft, onClose, onSave }: { open: boolean; item: Expense | null; today: string; draft?: Record<string, string>; onClose: () => void; onSave: (v: ExpenseForm, receipt: File | null) => void }) {
  const preview = useIsPreview();
  const [form, setForm] = useState<ExpenseForm>(blank(today));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState<string | null>(null);
  const key = open ? (item?.id ?? "new") : null;
  if (key !== seen) { setSeen(key); if (key) { setForm(item ? toForm(item) : { ...blank(today), ...(draft ?? {}) }); setFile(null); setErrors({}); } }
  const set = <K extends keyof ExpenseForm>(k: K, v: ExpenseForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const field = (id: keyof ExpenseForm, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`ex-${id}`}>{label}</Label>
      <Input id={`ex-${id}`} value={form[id]} onChange={(e) => set(id, e.target.value)} aria-invalid={!!errors[id]} aria-describedby={errors[id] ? `ex-${id}-err` : undefined} {...props} />
      {errors[id] && <p id={`ex-${id}-err`} role="alert" className="text-xs text-destructive">{errors[id]}</p>}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        <DialogTitle>{item ? "Edit expense" : "Add an expense"}</DialogTitle>
        <DialogDescription className="mt-1">What was spent, who it was paid to, and the receipt. Your accountant or accounting software does the books.</DialogDescription>
        <form noValidate className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const errs = validateExpense(form, today); setErrors(errs); if (Object.keys(errs).length === 0) onSave(form, file); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("vendor", "Paid to", { maxLength: 120, autoComplete: "off", placeholder: "e.g. Home Depot, Shell, permit office" })}
            {field("amount", "Amount", { inputMode: "decimal", placeholder: "e.g. 42.50" })}
            {field("on", "Date", { type: "date", max: today })}
            <div className="space-y-1.5">
              <Label htmlFor="ex-category">Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger id="ex-category"><SelectValue /></SelectTrigger>
                <SelectContent>{EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-paidWith">Paid with</Label>
              <Select value={form.paidWith} onValueChange={(v) => set("paidWith", v)}>
                <SelectTrigger id="ex-paidWith"><SelectValue /></SelectTrigger>
                <SelectContent>{PAID_WITH.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {field("job", "Job or project", { maxLength: 120, placeholder: "e.g. Smith kitchen remodel (optional)" })}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-note">Note</Label>
            <textarea id="ex-note" placeholder="Anything worth remembering" value={form.note} maxLength={1000} onChange={(e) => set("note", e.target.value)} rows={2} className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-receipt">Receipt {item?.receipt ? <span className="font-normal text-muted-foreground">(attached: {item.receipt.name}. Choose a file to replace it.)</span> : <span className="font-normal text-muted-foreground">(optional: PDF, JPG or PNG)</span>}</Label>
            <input id="ex-receipt" type="file" accept={RECEIPT_TYPES} disabled={preview} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5 file:text-sm disabled:opacity-50" />
            {preview && <p className="text-xs text-muted-foreground">Attaching a receipt needs a connected workspace, where it is filed in E-Files.</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{item ? "Save changes" : "Add expense"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A log of what the business spent and the receipt for each, ready to hand to the accountant. It keeps no books: accounting stays in the accounting software. */
export function ExpensesPage({ preview, startNew, draft: draftFields }: { preview?: string; startNew?: boolean; draft?: Record<string, string> }) {
  const today = useToday();
  const loading = useRecordsLoading();
  const audit = useAudit();
  const saveToDocuments = useSaveToDocuments("Expenses", "/app/expenses");
  const { send: sendFile, dialog: sendDialog } = useSendDocument("Expenses", "/app/expenses");
  const [saved, setSaved] = useRecordsState<Expense>("expenses");
  const list = useMemo(() => saved ?? [], [saved]);
  const latest = useRef(list);
  useEffect(() => { latest.current = list; }, [list]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [show, setShow] = useState<"all" | "missing" | "repay">("all");
  const [month, setMonth] = useState("all");
  const [editing, setEditing] = useState<Expense | "new" | null>(startNew ? "new" : null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);

  if (!today || loading) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-64" /><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;

  const say = (text: string, before?: Expense[]) => setNotice({ text, undo: before ? () => { setSaved(before); setNotice({ text: "Restored." }); } : undefined });
  const summary = summarize(list, today);
  const visible = filterExpenses(list, { query, category, show, month });
  const filtered = visible.length !== list.length;
  const label = month !== "all" ? monthLabel(month) : filtered ? "Filtered expenses" : "All expenses";
  const base = `expenses-${month !== "all" ? month : today}`;

  async function save(v: ExpenseForm, receipt: File | null) {
    const item = editing && editing !== "new" ? editing : null;
    let next = expenseFromForm(v, item?.id ?? rid(), today!, item ?? undefined);
    let warn = "";
    if (receipt) {
      const ext = receipt.name.includes(".") ? receipt.name.split(".").pop()!.toLowerCase() : "pdf";
      const name = `receipt-${slug(next.vendor)}-${next.on}.${ext}`;
      try {
        const doc = await createHttpApi("live").uploadFile({ file: new File([receipt], name, { type: receipt.type }), folderId: null, category: "other" });
        next = { ...next, receipt: { docId: doc.id, name: doc.displayName || name } };
      } catch (e) { warn = ` The receipt could not be filed: ${toDmsError(e).message}`; }
    }
    const cur = latest.current;
    setSaved(item ? cur.map((x) => (x.id === item.id ? next : x)) : [next, ...cur]);
    audit(item ? "updated" : "added", `expense: ${next.vendor} ${formatMoney(next.amountCents)}`, "Expenses", "/app/expenses");
    say(`${item ? "Expense updated" : "Expense added"}.${warn}`);
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      <RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Expenses" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Expenses</h1>
          <p className="text-sm text-muted-foreground">A simple log of what you spent and the receipt for it, ready for your accountant. It sits alongside your accounting software and does not replace it.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionsMenu actions={[
            { label: "Export CSV", icon: <Download />, disabled: visible.length === 0, onSelect: () => downloadText(expensesToCsv(visible), `${base}.csv`, "text/csv") },
            { label: "Export Excel / Sheets", icon: <FileSpreadsheet />, disabled: visible.length === 0, onSelect: () => void downloadXlsxFromCsv(expensesToCsv(visible), `${base}.xlsx`) },
            { label: "Save summary", icon: <Save />, disabled: visible.length === 0, onSelect: async () => say((await saveToDocuments(`Expenses summary (${label})`, textToPdf(expensesText(visible, today, label)), `${base}-summary.pdf`)).message) },
            { label: "Send to accountant", icon: <Send />, disabled: visible.length === 0, onSelect: () => sendFile({ title: `Expenses summary (${label})`, fileName: `${base}-summary.pdf`, data: textToPdf(expensesText(visible, today, label)), alternatives: [{ label: "CSV", fileName: `${base}.csv`, data: expensesToCsv(visible) }] }) },
          ]} />
          <Button onClick={() => setEditing("new")}><Plus /> Add expense</Button>
        </div>
      </div>
      {sendDialog}

      {preview && <PreviewNote>{preview}</PreviewNote>}
      <p role="status" aria-live="polite" className={notice ? "flex items-center gap-2 text-sm text-muted-foreground" : "sr-only"}>
        {notice?.text}
        {notice?.undo && <Button size="sm" variant="outline" className="h-7" onClick={notice.undo}>Undo</Button>}
      </p>

      {list.length === 0 ? (
        <EmptyState icon={ReceiptText} title="Log your first expense" description="Write down what you spent and keep the receipt with it, so it is ready when your accountant asks."
          points={["Attach the receipt and it is filed in E-Files", "See what is missing a receipt, and what you owe people who paid personally", "Send the month to your accountant as a PDF or spreadsheet"]}>
          <Button onClick={() => setEditing("new")}><Plus /> Add expense</Button>
        </EmptyState>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryTile icon={CircleDollarSign} label="This month" value={formatMoney(summary.monthCents)} tone="text-primary" onClick={() => { setMonth(today.slice(0, 7)); setShow("all"); }} pressed={month === today.slice(0, 7) && show === "all"} />
            <SummaryTile icon={AlertTriangle} label="Missing a receipt" value={summary.missingReceipts} tone="text-amber-600" onClick={() => setShow("missing")} pressed={show === "missing"} />
            <SummaryTile icon={HandCoins} label="To repay" value={formatMoney(summary.toRepayCents)} tone="text-sky-600" onClick={() => setShow("repay")} pressed={show === "repay"} />
            <SummaryTile icon={FileCheck2} label="Logged" value={summary.count} tone="text-emerald-600" onClick={() => { setShow("all"); setMonth("all"); setCategory("all"); setQuery(""); }} />
          </section>

          <section aria-label="Expense list" className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search who, job or note" aria-label="Search expenses" className="pl-9" />
              </div>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger aria-label="Filter by month" className="sm:w-44"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Every month</SelectItem>{monthsOf(list).map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger aria-label="Filter by category" className="sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Every category</SelectItem>{EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={show} onValueChange={(v) => setShow(v as typeof show)}>
                <SelectTrigger aria-label="Filter by receipt or repayment" className="sm:w-44"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="missing">Missing a receipt</SelectItem><SelectItem value="repay">To repay</SelectItem></SelectContent>
              </Select>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 p-10 text-center text-sm text-muted-foreground">No expenses match these filters.</div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground" data-testid="expense-total">{visible.length} expense{visible.length === 1 ? "" : "s"}, {formatMoney(totalCents(visible))} in total{filtered ? " (filtered)" : ""}.</p>
                <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-panel">
                  {visible.map((x) => (
                    <li key={x.id} data-testid="expense-row" className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{x.vendor}</span>
                          <Badge variant="muted">{x.category}</Badge>
                          {!x.receipt && <Badge variant="warning">No receipt</Badge>}
                          {isToRepay(x) && <Badge variant="outline">To repay</Badge>}
                          {x.paidWith === "personal" && x.repaidOn && <Badge variant="success">Repaid</Badge>}
                        </div>
                        <p className="truncate text-sm text-muted-foreground">{[formatDayLong(x.on), paidWithLabel(x.paidWith), x.job, x.note].filter(Boolean).join(" · ")}</p>
                      </div>
                      <p className="text-base font-semibold tabular-nums sm:w-28 sm:text-right">{formatMoney(x.amountCents)}</p>
                      <div className="flex items-center gap-1">
                        {x.receipt && <Button size="sm" variant="ghost" asChild><Link href={`/app?q=${encodeURIComponent(x.receipt.name)}`} aria-label={`Open the receipt for ${x.vendor}`}><Paperclip /> Receipt</Link></Button>}
                        {isToRepay(x) && <Button size="sm" variant="outline" aria-label={`Mark ${x.vendor} repaid`} onClick={() => { const before = latest.current; setSaved(before.map((e) => (e.id === x.id ? markRepaid(e, today) : e))); audit("marked repaid", `expense: ${x.vendor}`, "Expenses", "/app/expenses"); say(`${x.vendor} marked repaid.`, before); }}>Mark repaid</Button>}
                        <Button size="icon-sm" variant="ghost" aria-label={`Edit ${x.vendor}`} onClick={() => setEditing(x)}><Pencil /></Button>
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${x.vendor}`} onClick={() => setDeleting(x)}><Trash2 /></Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}

      <ExpenseDialog open={editing !== null} item={editing && editing !== "new" ? editing : null} today={today} draft={editing === "new" ? draftFields : undefined} onClose={() => setEditing(null)} onSave={(v, f) => void save(v, f)} />
      <ConfirmDialog
        open={!!deleting} title="Delete this expense?" description={<>{deleting?.vendor}, {deleting ? formatMoney(deleting.amountCents) : ""} will be removed from the log. A receipt filed in E-Files stays there.</>}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) { const before = latest.current; setSaved(before.filter((e) => e.id !== deleting.id)); audit("deleted", `expense: ${deleting.vendor}`, "Expenses", "/app/expenses"); say(`${deleting.vendor} deleted.`, before); } setDeleting(null); }}
      />
    </div>
  );
}
