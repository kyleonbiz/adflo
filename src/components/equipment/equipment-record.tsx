"use client";

import Link from "next/link";
import { FileText, History, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PropertyList, RecordBreadcrumb, RecordHeader, RecordTabs } from "@/components/records/record-layout";
import { warrantyDocHref } from "@/components/equipment/warranty-documents-dialog";
import { formatDayLong } from "@/lib/dates";
import { historySummary, timeline } from "@/lib/equipment/history";
import { equipmentAlerts, statusLabel, typeLabel } from "@/lib/equipment/logic";
import type { Equipment } from "@/lib/equipment/types";
import { formatMoney } from "@/lib/invoices/logic";

const SEVERITY_BADGE = { critical: "danger", warning: "warning", info: "muted" } as const;

/**
 * One item as a record page: where you are at the top, its name, type and status, then Details, Activity, Documents and People
 * as tabs. The list page opens it; Edit, history and documents are the same dialogs the list uses.
 */
export function EquipmentRecord({ item, today, onBack, onEdit, onDelete, onHistory, onDocs, onService }: {
  item: Equipment; today: string;
  onBack: () => void; onEdit: (item: Equipment) => void; onDelete: (item: Equipment) => void;
  onHistory: (item: Equipment) => void; onDocs: (item: Equipment) => void; onService: (item: Equipment) => void;
}) {
  const alerts = equipmentAlerts(item, today).filter((a) => a.message !== "In repair");
  const sum = historySummary(item);
  const lines = timeline(item, today);
  const docs = item.warrantyDocs ?? [];
  const canService = item.status === "in_service" || item.status === "in_repair";
  const day = (d: string | null | undefined) => (d ? formatDayLong(d) : "");

  return (
    <div className="space-y-6">
      <RecordBreadcrumb items={[{ label: "Equipment", onClick: onBack }, { label: item.name }]} />
      <RecordHeader
        title={item.name}
        subtitle={[item.identifier, item.location && `Kept at ${item.location}`, item.assignedTo && `With ${item.assignedTo}`].filter(Boolean).join(" · ") || undefined}
        badges={
          <>
            <Badge variant="muted">{typeLabel(item.type)}</Badge>
            {item.status !== "in_service" && <Badge variant={item.status === "retired" ? "outline" : "warning"}>{statusLabel(item.status)}</Badge>}
            {alerts.map((a) => <Badge key={a.message} variant={SEVERITY_BADGE[a.severity]}>{a.message}</Badge>)}
          </>
        }
        actions={
          <>
            {canService && <Button variant="outline" aria-label={`Log service for ${item.name}`} onClick={() => onService(item)}><Wrench /> Log Service</Button>}
            <Button variant="outline" aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}><Pencil /> Edit</Button>
            <Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`} onClick={() => onDelete(item)}><Trash2 /></Button>
          </>
        }
      />

      <RecordTabs
        tabs={[
          { id: "details", label: "Details" },
          { id: "activity", label: "Activity", count: lines.length },
          { id: "documents", label: "Documents", count: docs.length },
          { id: "people", label: "People" },
        ]}
      >
        {(tab) => {
          if (tab === "details") {
            return (
              <PropertyList
                groups={[
                  { title: "Item", rows: [
                    { label: "Type", value: typeLabel(item.type) },
                    { label: "Serial, VIN or key tag", value: item.identifier },
                    { label: "Kept at", value: item.location },
                    { label: "Status", value: statusLabel(item.status) },
                  ] },
                  { title: "Dates", rows: [
                    { label: "Purchased", value: day(item.purchasedOn) },
                    { label: "Warranty ends", value: item.warrantyEndsOn ? `${day(item.warrantyEndsOn)}${item.warrantyEndsOn < today ? " (ended)" : ""}` : "" },
                    { label: "Last service", value: day(item.lastServiceOn) },
                    { label: "Next service", value: day(item.nextServiceOn) },
                    { label: "Repeats every", value: item.serviceEveryDays ? `${item.serviceEveryDays} days` : "" },
                    { label: "Next inspection", value: day(item.nextInspectionOn) },
                  ] },
                  { title: "Service", rows: [
                    { label: "Serviced by", value: item.serviceVendor },
                    { label: "Notes", value: item.notes },
                  ] },
                ]}
              />
            );
          }
          if (tab === "activity") {
            return (
              <div className="space-y-4">
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-xl border bg-card p-4"><dt className="text-xs text-muted-foreground">Last service</dt><dd className="font-medium">{sum.lastService ? formatDayLong(sum.lastService) : "None yet"}</dd></div>
                  <div className="rounded-xl border bg-card p-4"><dt className="text-xs text-muted-foreground">Services logged</dt><dd className="font-medium">{sum.services}</dd></div>
                  <div className="rounded-xl border bg-card p-4"><dt className="text-xs text-muted-foreground">Spent on upkeep</dt><dd className="font-medium">{sum.spent > 0 ? formatMoney(sum.spent) : "None"}</dd></div>
                </dl>
                <div className="flex justify-end"><Button variant="outline" size="sm" onClick={() => onHistory(item)}><History /> Add to history</Button></div>
                {lines.length === 0 ? (
                  <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>
                ) : (
                  <ol className="divide-y overflow-hidden rounded-2xl border bg-card">
                    {lines.map((l) => (
                      <li key={l.key} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-baseline sm:gap-4">
                        <time dateTime={l.on} className="w-36 shrink-0 text-muted-foreground">{formatDayLong(l.on)}</time>
                        <span className="min-w-0 flex-1 break-words">{l.text}</span>
                        {l.cost !== null && l.cost > 0 && <span className="tabular-nums text-muted-foreground">{formatMoney(l.cost)}</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          }
          if (tab === "documents") {
            return (
              <div className="space-y-4">
                <div className="flex justify-end"><Button variant="outline" size="sm" aria-label={`Warranty documents for ${item.name}`} onClick={() => onDocs(item)}><Plus /> {docs.length > 0 ? "Manage Documents" : "Add Warranty Documents"}</Button></div>
                {docs.length === 0 ? (
                  <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No warranty documents yet. Add the paperwork here and it is also filed under Warranties in E-Files.</p>
                ) : (
                  <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                    {docs.map((d) => (
                      <li key={d.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                        <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <Link href={warrantyDocHref(d)} className="min-w-0 flex-1 truncate font-medium text-primary hover:underline">{d.name}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          }
          return (
            <PropertyList
              groups={[{ title: "Responsibility", rows: [
                { label: "With", value: item.assignedTo },
                { label: "Kept at", value: item.location },
                { label: "Serviced by", value: item.serviceVendor },
              ] }]}
            />
          );
        }}
      </RecordTabs>
    </div>
  );
}
