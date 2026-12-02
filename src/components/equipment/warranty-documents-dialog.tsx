"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createHttpApi } from "@/lib/dms/client/http-api";
import { toDmsError } from "@/lib/dms/errors";
import type { DocumentRecord } from "@/lib/dms/types";
import { defaultQuery } from "@/lib/dms/validation";
import type { Equipment, WarrantyDocument } from "@/lib/equipment/types";

/** The E-Files search that opens a document by name. */
export const warrantyDocHref = (d: WarrantyDocument) => `/app?q=${encodeURIComponent(d.name)}`;

/**
 * The warranty paperwork for one equipment item: the E-Files documents linked to it, and a picker for linking more. The picker
 * starts with the Warranties folder's documents and can search every document. Only a link (id and name) is kept on the item;
 * the file stays in E-Files. Needs a connected workspace, so the preview only explains that.
 */
export function WarrantyDocumentsDialog({ item, live, onChange, onClose }: { item: Equipment; live: boolean; onChange: (docs: WarrantyDocument[]) => void; onClose: () => void }) {
  const docs = useMemo(() => item.warrantyDocs ?? [], [item.warrantyDocs]);
  const api = useMemo(() => (live ? createHttpApi("live") : null), [live]);
  const [search, setSearch] = useState("");
  const [everything, setEverything] = useState(false);
  const [results, setResults] = useState<DocumentRecord[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!api) return;
    let current = true;
    const timer = setTimeout(() => {
      api.listDocuments({ ...defaultQuery(), search, category: everything ? null : "warranty", pageSize: 30 })
        .then((p) => { if (current) { setResults(p.items); setError(""); } })
        .catch((e) => { if (current) setError(toDmsError(e).message); });
    }, search ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [api, search, everything]);

  const linked = new Set(docs.map((d) => d.id));
  const attach = (d: DocumentRecord) => onChange([...docs, { id: d.id, name: d.displayName }]);
  const remove = (id: string) => onChange(docs.filter((d) => d.id !== id));
  const choices = (results ?? []).filter((d) => !linked.has(d.id));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-testid="warranty-docs-dialog">
        <DialogTitle>Warranty documents</DialogTitle>
        <DialogDescription className="mt-1">{item.name}. Link the warranty paperwork from E-Files so it is one click away.</DialogDescription>

        <section aria-label="Linked documents" className="mt-3">
          {docs.length === 0 ? <p className="text-sm text-muted-foreground">Nothing linked yet.</p> : (
            <ul className="divide-y rounded-lg border">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm" data-testid="warranty-doc">
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <Link href={warrantyDocHref(d)} className="min-w-0 flex-1 truncate font-medium hover:underline">{d.name}</Link>
                  <Button size="icon-sm" variant="ghost" aria-label={`Unlink ${d.name}`} onClick={() => remove(d.id)}><X /></Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Add from E-Files" className="mt-4 space-y-2">
          <h3 className="text-sm font-semibold">Add from E-Files</h3>
          {!api ? (
            <p className="text-sm text-muted-foreground">Documents can be linked once a workspace is connected. This preview keeps nothing in E-Files.</p>
          ) : (
            <>
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={everything ? "Search all documents" : "Search the Warranties folder"} aria-label="Search documents" />
              <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" className="size-4" checked={everything} onChange={(e) => setEverything(e.target.checked)} /> Search every document, not just warranties</label>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p>
                : results === null ? <p className="text-sm text-muted-foreground">Loading…</p>
                : choices.length === 0 ? <p className="text-sm text-muted-foreground">{everything ? "No matching documents." : "No warranty documents to add. Upload one to E-Files, or search every document."}</p>
                : (
                  <ul className="max-h-56 divide-y overflow-auto rounded-lg border">
                    {choices.map((d) => (
                      <li key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{d.displayName}</span>
                        <Button size="sm" variant="outline" aria-label={`Link ${d.displayName}`} onClick={() => attach(d)}><Paperclip /> Link</Button>
                      </li>
                    ))}
                  </ul>
                )}
              <p className="text-xs text-muted-foreground">Not in E-Files yet? <Link href="/app?upload=1" className="text-primary hover:underline">Upload it</Link>; documents with &ldquo;warranty&rdquo; in the name are filed in Warranties automatically.</p>
            </>
          )}
        </section>

        <div className="mt-4 flex justify-end"><Button onClick={onClose}>Done</Button></div>
      </DialogContent>
    </Dialog>
  );
}
