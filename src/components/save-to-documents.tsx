"use client";

import { createContext, useCallback, useContext } from "react";
import { useAudit } from "@/components/audit/use-audit";
import type { AuditArea } from "@/lib/audit/logic";
import { toDmsError } from "@/lib/dms/errors";
import { savePdfToDocuments, type SaveResult } from "@/lib/forms/save-document";

const PreviewContext = createContext(false);

/** Tells every page whether the app is the no-database preview (or a trial on sample data), where there are no shared Documents to save into. */
export function SaveModeProvider({ preview, children }: { preview: boolean; children: React.ReactNode }) {
  return <PreviewContext.Provider value={preview}>{children}</PreviewContext.Provider>;
}

/**
 * Returns `save(title, pdf, fileName)`: files the PDF in the workspace's Documents and records it in the activity log.
 * The preview has no shared Documents, so there it says the record stays in this browser instead.
 */
export function useSaveToDocuments(area: AuditArea, href: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback(async (title: string, pdf: Uint8Array, fileName: string): Promise<SaveResult> => {
    if (preview) return { ok: true, message: `${title} is kept in this browser. Connect a workspace to file PDFs in Documents.` };
    try {
      await savePdfToDocuments(pdf, fileName);
      audit("saved to Documents", title, area, href);
      return { ok: true, message: `${title} saved to Documents.` };
    } catch (e) {
      return { ok: false, message: `Could not save ${title}: ${toDmsError(e).message}` };
    }
  }, [preview, audit, area, href]);
}
