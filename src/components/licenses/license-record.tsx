"use client";

import { useState } from "react";
import { History, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PropertyList, RecordBreadcrumb, RecordHeader, RecordTabs } from "@/components/records/record-layout";
import { SEVERITY_BADGE, STAGE_LABEL, STATUS_BADGE, STATUS_LABEL } from "./status";
import type { LicenseActions } from "./license-card";
import { daysLeft, expiryText, licenseAlerts, licenseStatus, nextReminder } from "@/lib/licenses/logic";
import { formatDayLong } from "@/lib/dates";
import { LICENSE_CATEGORIES, RENEWAL_STAGES, type License } from "@/lib/licenses/types";
import type { Person } from "@/lib/people/types";
import { cn } from "@/lib/utils";

const money = (dollars: number) => dollars.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/**
 * One license or certificate as a record page: its status, the renewal stage, and Details, Activity (renewals), Documents
 * (what the renewal needs) and People (who it belongs to). Edit, renew and delete are the same as on the list.
 */
export function LicenseRecord({ license, today, people, actions, onBack }: {
  license: License; today: string; people: Person[]; actions: LicenseActions; onBack: () => void;
}) {
  const [newDoc, setNewDoc] = useState("");
  const status = licenseStatus(license, today);
  const alerts = licenseAlerts(license, today);
  const left = daysLeft(license, today);
  const reminder = nextReminder(license, today);
  const category = LICENSE_CATEGORIES.find((c) => c.value === license.category)?.label ?? license.category;
  const person = license.personId ? people.find((p) => p.id === license.personId) : undefined;
  const renewals = [...(license.renewals ?? [])].reverse();
  const docs = license.requiredDocuments;
  const day = (d: string | null | undefined) => (d ? formatDayLong(d) : "");

  const addDoc = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newDoc.trim();
    if (!label) return;
    actions.onAddDocument(license, label);
    setNewDoc("");
  };

  return (
    <div className="space-y-6">
      <RecordBreadcrumb items={[{ label: "Licenses & Renewals", onClick: onBack }, { label: license.name }]} />
      <RecordHeader
        title={license.name}
        subtitle={[category, license.issuer && `Issued by ${license.issuer}`, license.holder && `Held by ${license.holder}`].filter(Boolean).join(" · ") || undefined}
        badges={
          <>
            <Badge variant={STATUS_BADGE[status]}>{STATUS_LABEL[status]}</Badge>
            {alerts.map((a) => <Badge key={a.message} variant={SEVERITY_BADGE[a.severity]} className="whitespace-normal">{a.message}</Badge>)}
          </>
        }
        actions={
          <>
            <Button variant="outline" aria-label={`Renew ${license.name}`} onClick={() => actions.onRenew(license)}><RefreshCw /> Renew</Button>
            <Button variant="outline" aria-label={`Edit ${license.name}`} onClick={() => actions.onEdit(license)}><Pencil /> Edit</Button>
            <Button variant="ghost" size="icon" aria-label={`Delete ${license.name}`} onClick={() => actions.onDelete(license)}><Trash2 /></Button>
          </>
        }
      />

      <div role="group" aria-label="Renewal stage" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Renewal stage</span>
        {RENEWAL_STAGES.map((s) => (
          <button
            key={s.value} type="button" aria-pressed={license.stage === s.value}
            onClick={() => actions.onStage(license, s.value)}
            className={cn("rounded-md border px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", license.stage === s.value ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
          >
            {STAGE_LABEL[s.value]}
          </button>
        ))}
      </div>

      <RecordTabs
        tabs={[
          { id: "details", label: "Details" },
          { id: "activity", label: "Activity", count: renewals.length },
          { id: "documents", label: "Documents", count: docs.length },
          { id: "people", label: "People" },
        ]}
      >
        {(tab) => {
          if (tab === "details") {
            return (
              <PropertyList
                groups={[
                  { title: "License", rows: [
                    { label: "Category", value: category },
                    { label: "Number", value: license.number },
                    { label: "Issuer", value: license.issuer },
                    { label: "Holder", value: license.holder },
                    { label: "Verified against the document", value: license.verifiedOn ? day(license.verifiedOn) : "Not yet" },
                  ] },
                  { title: "Dates", rows: [
                    { label: "Issued", value: day(license.issuedOn) },
                    { label: "Expires", value: `${day(license.expiresOn)} (${expiryText(left)})` },
                    { label: "Renewal term", value: license.renewalTermMonths ? `${license.renewalTermMonths} months` : "" },
                    { label: "Next reminder", value: reminder ? `${day(reminder.on)} (${reminder.daysBefore} days before)` : "" },
                    { label: "Remind me", value: license.reminderDays.length ? `${license.reminderDays.join(", ")} days before` : "" },
                    { label: "Warranty ends", value: day(license.warrantyEndsOn) },
                  ] },
                  { title: "Renewal", rows: [
                    { label: "Renewal cost", value: license.renewalCost ? money(license.renewalCost) : "" },
                    { label: "Notes", value: license.notes },
                  ] },
                ]}
              />
            );
          }
          if (tab === "activity") {
            return renewals.length === 0 ? (
              <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No renewals recorded yet. When you renew, the old and new expiry dates are kept here.</p>
            ) : (
              <ol className="divide-y overflow-hidden rounded-2xl border bg-card">
                {renewals.map((r) => (
                  <li key={`${r.on}-${r.newExpiresOn}`} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-baseline sm:gap-4">
                    <time dateTime={r.on} className="w-36 shrink-0 text-muted-foreground">{formatDayLong(r.on)}</time>
                    <span className="flex items-center gap-2 break-words"><History className="size-4 shrink-0 text-muted-foreground" aria-hidden />Renewed: expiry moved from {day(r.previousExpiresOn)} to {day(r.newExpiresOn)}</span>
                  </li>
                ))}
              </ol>
            );
          }
          if (tab === "documents") {
            return (
              <div className="space-y-4">
                {docs.length === 0 ? (
                  <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing is required for this renewal yet. Add the documents it needs below.</p>
                ) : (
                  <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                    {docs.map((d) => (
                      <li key={d.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input type="checkbox" checked={d.received} onChange={() => actions.onToggleDocument(license, d.id)} className="size-4 accent-primary" />
                          <span className={cn("truncate", d.received && "text-muted-foreground line-through")}>{d.label}</span>
                        </label>
                        <Badge variant={d.received ? "success" : "warning"}>{d.received ? "Received" : "Needed"}</Badge>
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${d.label}`} onClick={() => actions.onRemoveDocument(license, d.id)}><X /></Button>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={addDoc} className="flex flex-col gap-2 sm:flex-row" aria-label="Add a required document">
                  <Input value={newDoc} onChange={(e) => setNewDoc(e.target.value)} placeholder="For example, proof of insurance" aria-label="Document name" />
                  <Button type="submit" variant="outline" disabled={!newDoc.trim()}><Plus /> Add document</Button>
                </form>
              </div>
            );
          }
          return (
            <PropertyList
              groups={[{ title: "Who it belongs to", rows: [
                { label: "Person", value: person ? person.name : "" },
                { label: "Holder on the document", value: license.holder },
              ] }]}
            />
          );
        }}
      </RecordTabs>
    </div>
  );
}
