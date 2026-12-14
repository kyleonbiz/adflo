"use client";

import Link from "next/link";
import { FileSearch, Plus, ShieldCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDayLong } from "@/lib/dates";
import type { Equipment } from "@/lib/equipment/types";
import { daysLeft, expiryText, licenseStatus } from "@/lib/licenses/logic";
import type { License, LicenseStatus } from "@/lib/licenses/types";
import { credentialsOf, equipmentOf, kindLabel } from "@/lib/people/logic";
import type { Person, PersonRecord } from "@/lib/people/types";
import { PersonRecords } from "./person-records";

const STATUS_BADGE: Record<LicenseStatus, { label: string; variant: "success" | "warning" | "danger" | "muted" }> = {
  active: { label: "Current", variant: "success" },
  renewal_window: { label: "Renewal window", variant: "muted" },
  expiring: { label: "Expiring soon", variant: "warning" },
  expired: { label: "Expired", variant: "danger" },
};

/** A person's credentials, the equipment they have and their notes. Shown in the full profile and inline under a row in the People list. */
export function PersonDetails({ person, licenses, equipment, today }: { person: Person; licenses: License[]; equipment: Equipment[]; today: string }) {
  const creds = credentialsOf(person, licenses).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
  const gear = equipmentOf(person, equipment);
  return (
    <div className="space-y-5">
            <section aria-label="Credentials" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-primary" aria-hidden /> Credentials and training</h3>
        <Button asChild size="sm" variant="outline"><Link href="/app/licenses?new=1"><Plus /> Add a credential</Link></Button>
      </div>
      {creds.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No credentials recorded yet. Add one in Licenses and choose {person.name} as the team member; expiry reminders work the same way.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border">
          {creds.map((l) => {
            const s = STATUS_BADGE[licenseStatus(l, today)];
            return (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <Link href={`/app/licenses?q=${encodeURIComponent(l.name)}`} className="font-medium hover:underline">{l.name}</Link>
                  <p className="text-xs text-muted-foreground">{[l.issuer, l.number && `#${l.number}`, `Expires ${formatDayLong(l.expiresOn)}`].filter(Boolean).join(" · ")}</p>
                </div>
                <Badge variant={s.variant} title={expiryText(daysLeft(l, today))}>{s.label}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </section>

    <section aria-label="Equipment" className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Wrench className="size-4 text-primary" aria-hidden /> Equipment they have</h3>
      {gear.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing is assigned to {person.name}.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {gear.map((e) => <li key={e.id}><Link href={`/app/equipment?q=${encodeURIComponent(e.name)}`}><Badge variant="muted">{e.name}</Badge></Link></li>)}
        </ul>
      )}
    </section>

    {person.notes && <p className="mt-5 whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-sm">{person.notes}</p>}
    </div>
  );
}

/**
 * One person in one place: their credentials (Licenses linked to them), the equipment they have, and a way to find their documents.
 * It only reads from the other services, so nothing is stored twice.
 */
export function PersonProfile({ person, licenses, equipment, today, onClose, onEdit, onAddRecord, onSaveFile }: {
  person: Person | null; licenses: License[]; equipment: Equipment[]; today: string; onClose: () => void; onEdit: (p: Person) => void;
  /** Adds a line to the personnel file. Leave out to show the profile without the file. */
  onAddRecord?: (personId: string, record: PersonRecord, nextReviewOn?: string) => void;
  onSaveFile?: (person: Person) => Promise<string>;
}) {
  return (
    <Dialog open={!!person} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-6">
        {person && (
          <>
            <DialogTitle>{person.name}</DialogTitle>
            <DialogDescription className="mt-1">
              {[person.role, kindLabel(person.kind), person.status === "former" ? "Former" : null, person.startedOn && `Started ${formatDayLong(person.startedOn)}`].filter(Boolean).join(" · ")}
            </DialogDescription>
            {(person.email || person.phone) && <p className="mt-2 text-sm text-muted-foreground">{[person.email, person.phone].filter(Boolean).join(" · ")}</p>}

            <div className="mt-5"><PersonDetails person={person} licenses={licenses} equipment={equipment} today={today} /></div>
            {onAddRecord && <div className="mt-5"><PersonRecords person={person} today={today} onAdd={onAddRecord} onSave={onSaveFile} /></div>}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <Link href={`/app?q=${encodeURIComponent(person.name)}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><FileSearch className="size-4" aria-hidden /> Find documents for {person.name}</Link>
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose}>Close</Button>
                <Button onClick={() => onEdit(person)}>Edit</Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
