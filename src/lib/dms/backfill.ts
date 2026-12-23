import { createHttpApi } from "@/lib/dms/client/http-api";
import type { DmsApi } from "@/lib/dms/client/api";
import type { Category } from "@/lib/dms/types";
import { defaultQuery } from "@/lib/dms/validation";

/** One record's document to file: its name in E-Files, the kind it is, and a way to make the file. `file` gives null when there is nothing left to send. */
export interface BackfillItem {
  name: string;
  category: Category;
  file: () => Promise<File | null>;
}

export interface BackfillResult { filed: number; alreadyThere: number; noFile: number; failed: number }

/** A name for comparing: no extension, no case, no stray spaces. */
const plain = (s: string) => s.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Whether E-Files already holds a document with this name (the extension and case are ignored). */
async function alreadyFiled(api: DmsApi, name: string): Promise<boolean> {
  const want = plain(name);
  const { items } = await api.listDocuments({ ...defaultQuery(), search: name.slice(0, 60), pageSize: 50 });
  return items.some((d) => plain(d.displayName) === want);
}

/**
 * Files the documents of records that were added before E-Files filing existed. Safe to run again: anything already in E-Files under the
 * same name is left alone, so nothing is filed twice. One at a time, so a failure on one does not stop the rest.
 */
export async function backfillIntoEFiles(items: BackfillItem[], api: DmsApi = createHttpApi("live")): Promise<BackfillResult> {
  const result: BackfillResult = { filed: 0, alreadyThere: 0, noFile: 0, failed: 0 };
  for (const item of items) {
    try {
      if (await alreadyFiled(api, item.name)) { result.alreadyThere++; continue; }
      const file = await item.file();
      if (!file) { result.noFile++; continue; }
      await api.uploadFile({ file, folderId: null, category: item.category });
      result.filed++;
    } catch {
      result.failed++;
    }
  }
  return result;
}

/** The sentence to show after a back-fill. */
export function backfillMessage(r: BackfillResult, noun: string): string {
  const parts = [
    r.filed > 0 ? `Filed ${r.filed} ${noun} in E-Files.` : `Nothing new to file: all ${noun} are already in E-Files.`,
    ...(r.filed > 0 && r.alreadyThere > 0 ? [`${r.alreadyThere} were already there.`] : []),
    ...(r.noFile > 0 ? [`${r.noFile} have no file left to send. Attach ${r.noFile === 1 ? "it" : "them"} again to file ${r.noFile === 1 ? "it" : "them"}.`] : []),
    ...(r.failed > 0 ? [`${r.failed} could not be filed. Try again.`] : []),
  ];
  return parts.join(" ");
}

/** A file name's base with characters a file name cannot hold taken out. */
export const safeFileBase = (name: string, fallback: string) => name.replace(/[\\/:*?"<>|]+/g, " ").trim() || fallback;
