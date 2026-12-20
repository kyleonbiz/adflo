"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, Receipt, UserRound, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DmsApi } from "@/lib/dms/client/api";
import type { BillRead, DocumentRecord, KeyDatesRead } from "@/lib/dms/types";
import { formatDayShort } from "@/lib/dates";
import { formatMoney } from "@/lib/invoices/logic";
import type { Equipment } from "@/lib/equipment/types";
import type { Expense } from "@/lib/expenses/types";
import type { Person } from "@/lib/people/types";
import type { Project } from "@/lib/projects/types";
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

/** A file name as a plain title: the extension and the words that only say what kind of document it is are dropped. */
const titleWithout = (doc: DocumentRecord, words: RegExp) =>
  stem(doc).replace(/[_]+/g, " ").replace(words, " ").replace(/[-–]+\s*$|^\s*[-–]+/g, " ").replace(/\s+/g, " ").trim();

const HR_WORDS = /\b(resume|résumé|cv|offer letter|i-?9|w-?4|employment|employee|handbook|payroll|timesheets?|application|agreement|signed)\b/gi;
const CONTRACT_WORDS = /\b(contract|agreement|signed|executed|final|nda|sow|lease)\b/gi;

/**
 * Shown for an HR document (résumé, offer letter, I-9, W-4): it reads the start date and offers to add a person to People, with the
 * name taken from the file name and the start date filled in. Both are suggestions to check in the form.
 * When someone with that name is already on the team, it links to them instead.
 */
export function HrPersonCard({ doc, api }: { doc: DocumentRecord; api: DmsApi }) {
  const isHr = doc.category === "hr";
  const people = useStoredRecords<Person>("people");
  const read: KeyDatesRead | null | undefined = useRead(isHr, doc, () => api.readKeyDates(doc.id));
  if (!isHr) return null;
  const name = titleWithout(doc, HR_WORDS).slice(0, 120);
  const tracked = name ? (people ?? []).find((p) => p.name.trim().toLowerCase() === name.toLowerCase()) : undefined;
  const startedOn = read && read.status === "found" ? read.dates.startsOn : null;

  const params = new URLSearchParams({ new: "1" });
  if (name) params.set("name", name);
  if (startedOn) params.set("startedOn", startedOn);

  return (
    <section aria-labelledby="hr-person-heading" data-testid="hr-person-card">
      <SectionLabel id="hr-person-heading">People</SectionLabel>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-2 text-sm font-medium"><UserRound className="size-4 shrink-0 text-primary" aria-hidden /> {tracked ? `${tracked.name} is on your team` : "Not on your team list yet"}</p>
        {tracked ? (
          <Button asChild size="sm" variant="outline"><Link href={`/app/people?q=${encodeURIComponent(tracked.name)}`}>Open in People</Link></Button>
        ) : read === undefined ? <Skeleton className="h-8 w-full" aria-label="Reading the document" /> : (
          <>
            {startedOn && <p className="text-sm text-muted-foreground">Start date, read from the document: <span className="font-medium text-foreground">{formatDayShort(startedOn)}</span></p>}
            <Button asChild size="sm"><Link href={`/app/people?${params.toString()}`}>Add to People</Link></Button>
            <p className="text-xs text-muted-foreground">The name comes from the file name and dates are read automatically, so check them before saving.</p>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Shown for a contract: it reads the end date and offers to add a project to Projects, with the name taken from the file name and the
 * due date filled in. When a project with that name exists, it links to it instead.
 */
export function ContractProjectCard({ doc, api }: { doc: DocumentRecord; api: DmsApi }) {
  const isContract = doc.category === "contract";
  const projects = useStoredRecords<Project>("projects");
  const read: KeyDatesRead | null | undefined = useRead(isContract, doc, () => api.readKeyDates(doc.id));
  if (!isContract) return null;
  const name = (titleWithout(doc, CONTRACT_WORDS) || stem(doc)).slice(0, 120);
  const tracked = (projects ?? []).find((p) => p.name.trim().toLowerCase() === name.toLowerCase());
  const dueOn = read && read.status === "found" ? read.dates.expiresOn : null;

  const params = new URLSearchParams({ new: "1", name });
  if (dueOn) params.set("dueOn", dueOn);

  return (
    <section aria-labelledby="contract-project-heading" data-testid="contract-project-card">
      <SectionLabel id="contract-project-heading">Projects</SectionLabel>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-2 text-sm font-medium"><Briefcase className="size-4 shrink-0 text-primary" aria-hidden /> {tracked ? "Tracked as a project" : "Not tracked as a project yet"}</p>
        {tracked ? (
          <Button asChild size="sm" variant="outline"><Link href={`/app/projects?view=projects&q=${encodeURIComponent(tracked.name)}`}>Open in Projects</Link></Button>
        ) : read === undefined ? <Skeleton className="h-8 w-full" aria-label="Reading the contract" /> : (
          <>
            {dueOn && <p className="text-sm text-muted-foreground">Contract ends, read from the document: <span className="font-medium text-foreground">{formatDayShort(dueOn)}</span></p>}
            <Button asChild size="sm"><Link href={`/app/projects?${params.toString()}`}>Add to Projects</Link></Button>
            <p className="text-xs text-muted-foreground">The name comes from the file name and dates are read automatically, so check them before saving.</p>
          </>
        )}
      </div>
    </section>
  );
}
