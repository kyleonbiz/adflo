"use client";

import { createContext, useCallback, useContext } from "react";
import { useAudit } from "@/components/audit/use-audit";
import type { AuditArea } from "@/lib/audit/logic";
import { toDmsError } from "@/lib/dms/errors";
import { textToPdf } from "@/lib/forms/pdf";
import { savePdfToDocuments, type SaveResult } from "@/lib/forms/save-document";
import { createHttpApi } from "@/lib/dms/client/http-api";

const PreviewContext = createContext(false);

/** Tells every page whether the app is the no-database preview (or a trial on sample data), where there are no shared Documents to save into. */
export function SaveModeProvider({ preview, children }: { preview: boolean; children: React.ReactNode }) {
  return <PreviewContext.Provider value={preview}>{children}</PreviewContext.Provider>;
}

/** True in the no-database preview (and trials on sample data), where there is no shared E-Files. */
export const useIsPreview = () => useContext(PreviewContext);

/**
 * Returns `save(title, pdf, fileName)`: files the PDF in the workspace's E-Files and records it in the activity log.
 * The preview has no shared E-Files, so there it says the record stays in this browser instead.
 */
export function useSaveToDocuments(area: AuditArea, href: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback(async (title: string, pdf: Uint8Array, fileName: string): Promise<SaveResult> => {
    if (preview) return { ok: true, message: `${title} is kept in this browser. Connect a workspace to file PDFs in E-Files.` };
    try {
      await savePdfToDocuments(pdf, fileName);
      audit("saved to E-Files", title, area, href);
      return { ok: true, message: `${title} saved to E-Files.` };
    } catch (e) {
      return { ok: false, message: `Could not save ${title}: ${toDmsError(e).message}` };
    }
  }, [preview, audit, area, href]);
}

/** File names already filed automatically in this visit, so downloading the same document twice does not file it twice. */
const filedAutomatically = new Set<string>();

/**
 * Returns `autoSave(title, pdf, fileName)`: files a document that was just made in the workspace's E-Files without being asked,
 * once per file name per visit. It does nothing in the preview, and a failure is quiet (the document was still made and downloaded).
 */
export function useAutoSaveToDocuments(area: AuditArea, href: string) {
  const preview = useContext(PreviewContext);
  const save = useSaveToDocuments(area, href);
  return useCallback((title: string, pdf: Uint8Array, fileName: string): void => {
    if (preview || filedAutomatically.has(fileName)) return;
    filedAutomatically.add(fileName);
    void save(title, pdf, fileName).then((r) => { if (!r.ok) filedAutomatically.delete(fileName); });
  }, [preview, save]);
}

/**
 * Returns `file(name, text, category)`: files a one-page PDF of a new record in the workspace's E-Files, named after the record so a search
 * for it finds the file, and logs it. Quiet on purpose: the record is already saved, so a failure is not reported. Does nothing in the preview.
 */
export function useFileRecordInEFiles(area: AuditArea, href: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback((name: string, text: string, category: "hr" | "other"): void => {
    if (preview) return;
    const base = name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Record";
    const file = new File([textToPdf(text) as BlobPart], `${base}.pdf`, { type: "application/pdf" });
    void createHttpApi("live").uploadFile({ file, folderId: null, category })
      .then(() => audit("saved to E-Files", name, area, href))
      .catch(() => {});
  }, [preview, audit, area, href]);
}
