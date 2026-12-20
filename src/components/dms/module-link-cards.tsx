"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Receipt, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DmsApi } from "@/lib/dms/client/api";
import type { BillRead, DocumentRecord, KeyDatesRead } from "@/lib/dms/types";
import { formatDayShort } from "@/lib/dates";
import { formatMoney } from "@/lib/invoices/logic";
import type { Equipment } from "@/lib/equipment/types";
import type { Expense } from "@/lib/expenses/types";
import { useStoredRecords } from "@/lib/records/storage";
import { SectionLabel } from "./document-metadata";

/** A document's display name without its extension. */
const stem = (doc: DocumentRecord) => doc.displayName.replace(/\.[A-Za-z0-9]{1,5}$/, "").trim().slice(0, 120);

/** Reads once per document version; `undefined` while reading, `null` when it could not be read. */
function useRead<T>(enabled: boolean, doc: DocumentRecord, load: () => Promise<T>): T | null | undefined {
  const key = `${doc.id}:${doc.currentVersion}`;
  const [result, setResult] = useState<{ key: string; read: T | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    load().then((read) => live && setResult({ key, read })).catch(() => live && setResult({ key, read: null }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  return result?.key === key ? result.read : undefined;
}

/**
 * Shown for a receipt: it reads who it is from, the date and the total, and offers to add it to Expenses with those filled in.
 * The expense form still asks the owner to check it before saving. When an expense with the same vendor, date and amount exists, it
 * links to Expenses instead.
 */
export function ReceiptExpenseCard({ doc, api }: { doc: DocumentRecord; api: DmsApi }) {
  const isReceipt = doc.category === "receipt";
  const expenses = useStoredRecords<Expense>("expenses");
  const read: BillRead | null | undefined = useRead(isReceipt, doc, () => api.readBill(doc.id));
  if (!isReceipt) return null;
  const bill = read && read.status === "found" ? read.bill : null;
  const tracked = bill && (expenses ?? []).some((e) =>
    e.amountCents === bill.totalCents && (!bill.issuedOn || e.on === bill.issuedOn) && (!bill.from || e.vendor.trim().toLowerCase() === bill.from.trim().toLowerCase()));

  const params = new URLSearchParams({ new: "1" });
  if (bill?.from) params.set("vendor", bill.from);
  if (bill?.totalCents != null) params.set("amount", (bill.totalCents / 100).toFixed(2));
  if (bill?.issuedOn) params.set("on", bill.issuedOn);

  return (
    <section aria-labelledby="receipt-expense-heading" data-testid="receipt-expense-card">
      <SectionLabel id="receipt-expense-heading">Expenses</SectionLabel>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-2 text-sm font-medium"><Receipt className="size-4 shrink-0 text-primary" aria-hidden /> {tracked ? "Logged as an expense" : "Not logged as an expense yet"}</p>
        {read === undefined ? <Skeleton className="h-8 w-full" aria-label="Reading the receipt" /> : (
          <>
            {bill && !tracked && <p className="text-sm text-muted-foreground">Read from the receipt: <span className="font-medium text-foreground">{[bill.from, bill.totalCents != null ? formatMoney(bill.totalCents) : null, bill.issuedOn ? formatDayShort(bill.issuedOn) : null].filter(Boolean).join(", ")}</span></p>}
            <Button asChild size="sm" variant={tracked ? "outline" : "default"}>
              {tracked ? <Link href={`/app/expenses`}>Open Expenses</Link> : <Link href={`/app/expenses?${params.toString()}`}>Add to Expenses</Link>}
            </Button>
            {!tracked && <p className="text-xs text-muted-foreground">{bill ? "Read automatically, so check it before saving. Attach the receipt file in the form." : "Nothing could be read from this file. You can still add the expense and fill it in."}</p>}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Shown for a warranty document: it reads the date the warranty ends and offers to add the item to Equipment with that date filled in.
 * When equipment with this name is already tracked, it links to it instead.
 */
export function WarrantyEquipmentCard({ doc, api }: { doc: DocumentRecord; api: DmsApi }) {
  const isWarranty = doc.category === "warranty";
  const equipment = useStoredRecords<Equipment>("equipment");
  const read: KeyDatesRead | null | undefined = useRead(isWarranty, doc, () => api.readKeyDates(doc.id));
  if (!isWarranty) return null;
  const name = stem(doc);
  const tracked = (equipment ?? []).find((e) => e.name.trim().toLowerCase() === name.toLowerCase());
  const endsOn = read && read.status === "found" ? read.dates.expiresOn : null;

  const params = new URLSearchParams({ new: "1", name });
  if (endsOn) params.set("warrantyEndsOn", endsOn);

  return (
    <section aria-labelledby="warranty-equipment-heading" data-testid="warranty-equipment-card">
      <SectionLabel id="warranty-equipment-heading">Equipment</SectionLabel>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-2 text-sm font-medium"><Wrench className="size-4 shrink-0 text-primary" aria-hidden /> {tracked ? "Tracked as equipment" : "Not tracked as equipment yet"}</p>
        {tracked ? (
          <Button asChild size="sm" variant="outline"><Link href={`/app/equipment?q=${encodeURIComponent(tracked.name)}`}>Open in Equipment</Link></Button>
        ) : read === undefined ? <Skeleton className="h-8 w-full" aria-label="Reading the warranty" /> : (
          <>
            {endsOn && <p className="text-sm text-muted-foreground">Warranty ends, read from the document: <span className="font-medium text-foreground">{formatDayShort(endsOn)}</span></p>}
            <Button asChild size="sm"><Link href={`/app/equipment?${params.toString()}`}>Add to Equipment</Link></Button>
            <p className="text-xs text-muted-foreground">Dates are read automatically, so check them before saving.</p>
          </>
        )}
      </div>
    </section>
  );
}
