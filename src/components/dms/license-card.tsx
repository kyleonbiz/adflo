"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DmsApi } from "@/lib/dms/client/api";
import type { DocumentRecord, KeyDatesRead } from "@/lib/dms/types";
import { formatDayShort } from "@/lib/dates";
import type { License } from "@/lib/licenses/types";
import { useStoredRecords } from "@/lib/records/storage";
import { SectionLabel } from "./document-metadata";

/** The license name a file stands for: its display name without the extension. */
const licenseNameOf = (doc: DocumentRecord) => doc.displayName.replace(/\.[A-Za-z0-9]{1,5}$/, "").trim().slice(0, 120);

/**
 * Shown for a document filed as a license: it reads the dates the document states and offers to add it to Licenses & Renewals, with the
 * name and expiry filled in. The form still asks the owner to check it before saving, so nothing is tracked unchecked.
 * When a license with this name is already tracked, it links to it instead.
 */
export function LicenseCard({ doc, api }: { doc: DocumentRecord; api: DmsApi }) {
  const key = `${doc.id}:${doc.currentVersion}`;
  const [result, setResult] = useState<{ key: string; read: KeyDatesRead | null } | null>(null);
  const licenses = useStoredRecords<License>("licenses");
  const isLicense = doc.category === "license";

  useEffect(() => {
    if (!isLicense) return;
    let live = true;
    api.readKeyDates(doc.id).then((read) => live && setResult({ key, read })).catch(() => live && setResult({ key, read: null }));
    return () => { live = false; };
  }, [api, doc.id, key, isLicense]);

  if (!isLicense) return null;
  const name = licenseNameOf(doc);
  const tracked = (licenses ?? []).find((l) => l.name.trim().toLowerCase() === name.toLowerCase());
  const read = result?.key === key ? result.read : undefined;
  const expiresOn = read && read.status === "found" ? read.dates.expiresOn : null;

  const params = new URLSearchParams({ new: "1", name });
  if (expiresOn) params.set("expiresOn", expiresOn);

  return (
    <section aria-labelledby="license-heading" data-testid="license-card">
      <SectionLabel id="license-heading">Licenses &amp; Renewals</SectionLabel>
      <div className="space-y-3 rounded-xl border bg-card p-3">
        <p className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden /> {tracked ? "Tracked for renewal" : "Not tracked for renewal yet"}</p>
        {tracked ? (
          <Button asChild size="sm" variant="outline"><Link href={`/app/licenses?q=${encodeURIComponent(tracked.name)}`}>Open in Licenses &amp; Renewals</Link></Button>
        ) : read === undefined ? (
          <Skeleton className="h-8 w-full" aria-label="Reading the document" />
        ) : (
          <>
            {expiresOn && <p className="text-sm text-muted-foreground">Expiry read from the document: <span className="font-medium text-foreground">{formatDayShort(expiresOn)}</span></p>}
            <Button asChild size="sm"><Link href={`/app/licenses?${params.toString()}`}>Add to Licenses &amp; Renewals</Link></Button>
            <p className="text-xs text-muted-foreground">Dates are read automatically, so check them before saving.</p>
          </>
        )}
      </div>
    </section>
  );
}
