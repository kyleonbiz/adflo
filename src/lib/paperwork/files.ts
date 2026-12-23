import { createHttpApi } from "@/lib/dms/client/http-api";
import { folderIdByName } from "@/lib/forms/save-document";
import type { FileRef } from "./types";

/**
 * Where scan originals and finished paperwork are kept: E-Files in a connected workspace, this browser in the preview.
 * A stored file is only ever added, never rewritten, and its fingerprint is checked when it is read back.
 */
export const ORIGINALS_FOLDER = "Paperwork originals";
export const COMPLETED_FOLDER = "Completed paperwork";

export async function sha256(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const memory = new Map<string, Uint8Array>();

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("adflo-paperwork", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function local<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction("files", mode);
    const req = run(tx.objectStore("files"));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }).finally(() => d.close());
}

export async function storeFile(bytes: Uint8Array, name: string, mime: string, preview: boolean, folder = ORIGINALS_FOLDER): Promise<FileRef> {
  const base = { name, mime, size: bytes.byteLength, sha256: await sha256(bytes) };
  if (preview) {
    const id = `local-${crypto.randomUUID()}`;
    memory.set(id, bytes);
    try { await local("readwrite", (s) => s.put(bytes, id)); } catch { /* storage blocked: kept until the page closes */ }
    return { ...base, id, store: "browser" };
  }
  const file = new File([bytes as BlobPart], name, { type: mime });
  const record = await createHttpApi("live").uploadFile({ file, folderId: await folderIdByName(folder), category: "other" });
  return { ...base, id: record.id, store: "efiles" };
}

export class FileProblem extends Error {}

export async function loadFile(ref: FileRef): Promise<Uint8Array> {
  let bytes: Uint8Array | undefined;
  if (ref.store === "browser") {
    bytes = memory.get(ref.id);
    if (!bytes) { try { bytes = await local<Uint8Array>("readonly", (s) => s.get(ref.id) as IDBRequest<Uint8Array>); } catch { /* blocked */ } }
    if (!bytes) throw new FileProblem(`${ref.name} is not in this browser. Files added in the preview stay on the device that added them.`);
  } else {
    let res: Response;
    try {
      const link = await createHttpApi("live").getFileLink(ref.id, { versionNumber: 1 });
      res = await fetch(link.url);
    } catch {
      throw new FileProblem(`Could not open ${ref.name}. Check that it is still in E-Files and try again.`);
    }
    if (!res.ok) throw new FileProblem(`Could not open ${ref.name}. Check that it is still in E-Files and try again.`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  if ((await sha256(bytes)) !== ref.sha256) throw new FileProblem(`${ref.name} is not the file this template was made from.`);
  return bytes;
}
