"use client";

import { Ban, BellRing, CheckCircle2, Copy, Download, Eye, Link2, Mail, MoreHorizontal, Pencil, Receipt, Repeat, Save, Send, Trash2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/bulk-bar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDayShort } from "@/lib/dates";
import { formatMoney, invoiceAlerts, invoiceState } from "@/lib/invoices/logic";
import { RECURRENCES, type Invoice } from "@/lib/invoices/types";
import { downloadInvoice } from "./download";
import { SEVERITY_BADGE, STATE_BADGE, STATE_LABEL } from "./status";

import { canChase } from "@/lib/invoices/chase";

export interface InvoiceActions {
  onView: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
  onSend: (invoice: Invoice) => void;
  onPay: (invoice: Invoice) => void;
  onVoid: (invoice: Invoice) => void;
  onNext: (invoice: Invoice) => void;
  onEmail: (invoice: Invoice) => void;
  onChase: (invoice: Invoice) => void;
  onReopen: (invoice: Invoice) => void;
  onCopyLink: (invoice: Invoice) => void;
  /** Signed in only: save a PDF copy to E-Files. */
  onSaveToDocuments?: (invoice: Invoice) => void;
  /** Emails the invoice PDF to the customer from AdFlo (the dialog asks who to). */
  onSendFile?: (invoice: Invoice) => void;
  /** Paid invoices only: emails the receipt PDF, or downloads it. */
  onSendReceipt?: (invoice: Invoice) => void;
  onDownloadReceipt?: (invoice: Invoice) => void;
}

/** One compact row. Clicking the left side opens the invoice; the right side holds the actions. */
export function InvoiceCard({ invoice, today, actions, selected, onSelect }: { invoice: Invoice; today: string; actions: InvoiceActions; selected?: boolean; onSelect?: () => void }) {
  const state = invoiceState(invoice, today);
  const alert = invoiceAlerts(invoice, today)[0];
  const open = invoice.status === "draft" || invoice.status === "sent";

  return (
    <li className="flex flex-col gap-2 px-4 py-3 hover:bg-muted/40 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4" data-testid="invoice-card" data-selected={selected || undefined}>
      {onSelect && <SelectBox checked={!!selected} onChange={onSelect} label={`Select ${invoice.number}`} />}
      <button
        type="button"
        onClick={() => actions.onView(invoice)}
        className="grid min-w-0 flex-1 gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:min-w-[22rem] sm:grid-cols-[minmax(0,1fr)_9.5rem_7rem] sm:items-center sm:gap-4"
        aria-label={`View ${invoice.number}`}
      >
        <span className="block min-w-0">
          <span className="flex items-center gap-2">
            <span className="font-semibold">{invoice.number}</span>
            <Badge variant={STATE_BADGE[state]}>{STATE_LABEL[state]}</Badge>
            {invoice.savedToDocumentsOn && <span className="text-xs text-muted-foreground">In E-Files</span>}
            {invoice.autoCreatedOn && <span className="text-xs text-muted-foreground">Created automatically</span>}
            {!!invoice.remindersSent?.length && <span className="text-xs text-muted-foreground">Reminded {invoice.remindersSent.length} {invoice.remindersSent.length === 1 ? "time" : "times"}</span>}
            {invoice.recurrence !== "none" && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Repeat className="size-3.5" aria-hidden /> {RECURRENCES.find((r) => r.value === invoice.recurrence)?.label}
              </span>
            )}
          </span>
          <span className="block truncate text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{invoice.client}</span>
            {invoice.description && ` · ${invoice.description}`}
          </span>
        </span>
        <span className="block text-sm">
          {alert ? (
            <Badge variant={SEVERITY_BADGE[alert.severity]}>{alert.message.replace(/\.$/, "")}</Badge>
          ) : (
            <span className="text-muted-foreground">
              {invoice.paidOn ? `Paid ${formatDayShort(invoice.paidOn)}` : `Due ${formatDayShort(invoice.dueOn)}`}
            </span>
          )}
        </span>
        <span className="block text-lg font-semibold tabular-nums sm:text-right">{formatMoney(invoice.amountCents)}</span>
      </button>

      {/* One width for every row (the widest set of buttons: Remind + Mark paid + Save + Download + more), right-aligned, so due dates and amounts line up
          down the list whichever buttons a row has. When the row is too narrow for text and buttons side by side, the buttons drop to their own line. */}
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:w-[28.5rem] sm:shrink-0 sm:flex-nowrap sm:justify-end">
        {invoice.status === "draft" && (
          <Button size="sm" onClick={() => actions.onEmail(invoice)}><Mail /> Send</Button>
        )}
        {canChase(invoice, today) && (
          <Button size="sm" variant="outline" aria-label={`Send payment reminder for ${invoice.number}`} onClick={() => actions.onChase(invoice)}><BellRing /> Remind</Button>
        )}
        {invoice.status === "sent" && (
          <Button size="sm" onClick={() => actions.onPay(invoice)}><CheckCircle2 /> Mark paid</Button>
        )}
        {actions.onSaveToDocuments && <Button size="sm" variant="outline" aria-label={invoice.savedToDocumentsOn ? `Save another copy of ${invoice.number} to E-Files` : `Save ${invoice.number} to E-Files`} onClick={() => actions.onSaveToDocuments?.(invoice)}><Save /> Save</Button>}
        <Button size="sm" variant="outline" onClick={() => downloadInvoice(invoice)}><Download /> Download</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label={`More actions for ${invoice.number}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => actions.onView(invoice)}><Eye /> View</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onEdit(invoice)}><Pencil /> Edit</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onCopyLink(invoice)}><Link2 /> Copy link</DropdownMenuItem>
            {invoice.status === "paid" && actions.onSendReceipt && <DropdownMenuItem onSelect={() => actions.onSendReceipt?.(invoice)}><Receipt /> Send receipt</DropdownMenuItem>}
            {invoice.status === "paid" && actions.onDownloadReceipt && <DropdownMenuItem onSelect={() => actions.onDownloadReceipt?.(invoice)}><Download /> Download receipt</DropdownMenuItem>}
            {actions.onSendFile && invoice.status !== "void" && <DropdownMenuItem onSelect={() => actions.onSendFile?.(invoice)}><Send /> Email PDF</DropdownMenuItem>}
            {invoice.status === "draft" && (
              <DropdownMenuItem onSelect={() => actions.onSend(invoice)}><Send /> Mark sent</DropdownMenuItem>
            )}
            {invoice.status === "sent" && (
              <DropdownMenuItem onSelect={() => actions.onEmail(invoice)}><Mail /> Resend</DropdownMenuItem>
            )}
            {invoice.recurrence !== "none" && invoice.status !== "void" && (
              <DropdownMenuItem onSelect={() => actions.onNext(invoice)}><Copy /> Create next</DropdownMenuItem>
            )}
            {!open && (
              <DropdownMenuItem onSelect={() => actions.onReopen(invoice)}>
                <Undo2 /> {invoice.status === "void" ? "Reopen" : "Undo payment"}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {open && <DropdownMenuItem onSelect={() => actions.onVoid(invoice)}><Ban /> Void</DropdownMenuItem>}
            <DropdownMenuItem destructive onSelect={() => actions.onDelete(invoice)}><Trash2 /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
