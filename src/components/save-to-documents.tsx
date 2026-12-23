"use client";

import { createContext, useCallback, useContext } from "react";
import { useAudit } from "@/components/audit/use-audit";
import type { AuditArea } from "@/lib/audit/logic";
import { toDmsError } from "@/lib/dms/errors";
import { backfillIntoEFiles, backfillMessage, type BackfillItem } from "@/lib/dms/backfill";
import { folderIdByName, savePdfToDocuments, type SaveResult } from "@/lib/forms/save-document";
import { createHttpApi } from "@/lib/dms/client/http-api";
import type { Category } from "@/lib/dms/types";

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
export function useSaveToDocuments(area: AuditArea, href: string, folderName?: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback(async (title: string, pdf: Uint8Array, fileName: string): Promise<SaveResult> => {
    if (preview) return { ok: true, message: `${title} is kept in this browser. Connect a workspace to file PDFs in E-Files.` };
    try {
      await savePdfToDocuments(pdf, fileName, folderName);
      audit("saved to E-Files", title, area, href);
      return { ok: true, message: `${title} saved to E-Files.` };
    } catch (e) {
      return { ok: false, message: `Could not save ${title}: ${toDmsError(e).message}` };
    }
  }, [preview, audit, area, href, folderName]);
}

/** File names already filed automatically in this visit, so downloading the same document twice does not file it twice. */
const filedAutomatically = new Set<string>();

/**
 * Returns `autoSave(title, pdf, fileName)`: files a document that was just made in the workspace's E-Files without being asked,
 * once per file name per visit. It does nothing in the preview, and a failure is quiet (the document was still made and downloaded).
 */
export function useAutoSaveToDocuments(area: AuditArea, href: string, folderName?: string) {
  const preview = useContext(PreviewContext);
  const save = useSaveToDocuments(area, href, folderName);
  return useCallback((title: string, pdf: Uint8Array, fileName: string): void => {
    if (preview || filedAutomatically.has(fileName)) return;
    filedAutomatically.add(fileName);
    void save(title, pdf, fileName).then((r) => { if (!r.ok) filedAutomatically.delete(fileName); });
  }, [preview, save]);
}

/**
 * Returns `file(file, displayName, category)`: files a document a person attached to a record in the workspace's E-Files, so every
 * attached document is there to search, share and track. Quiet on purpose: the attachment already worked, so a failure is not reported.
 * Does nothing in the preview.
 */
export function useFileAttachmentInEFiles(area: AuditArea, href: string, folderName?: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback((source: File, displayName: string, category: Category = "other"): void => {
    if (preview) return;
    const ext = source.name.match(/\.[A-Za-z0-9]{1,5}$/)?.[0] ?? "";
    const base = displayName.replace(/[\\/:*?"<>|]+/g, " ").trim() || source.name.replace(/\.[A-Za-z0-9]{1,5}$/, "");
    const file = new File([source], `${base}${ext}`, { type: source.type });
    void folderIdByName(folderName)
      .then((folderId) => createHttpApi("live").uploadFile({ file, folderId, category }))
      .then(() => audit("saved to E-Files", file.name, area, href))
      .catch(() => {});
  }, [preview, audit, area, href, folderName]);
}

/**
 * Returns `backfill(items, noun)`: files the documents of records added before E-Files filing existed, leaving anything already there
 * alone, and says what happened. Run by a person from a menu, never on its own.
 */
export function useBackfillToEFiles(area: AuditArea, href: string) {
  const preview = useContext(PreviewContext);
  const audit = useAudit();
  return useCallback(async (items: BackfillItem[], noun: string): Promise<string> => {
    if (preview) return `Connect a workspace to file ${noun} in E-Files. The preview has no shared E-Files.`;
    if (items.length === 0) return `There are no ${noun} to file.`;
    try {
      const result = await backfillIntoEFiles(items);
      if (result.filed > 0) audit("saved to E-Files", `${result.filed} existing ${noun}`, area, href);
      return backfillMessage(result, noun);
    } catch (e) {
      return `Could not file ${noun}: ${toDmsError(e).message}`;
    }
  }, [preview, audit, area, href]);
}
