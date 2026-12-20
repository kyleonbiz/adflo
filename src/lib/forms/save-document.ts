import { createHttpApi } from "@/lib/dms/client/http-api";

/** The result of a Save press: whether it worked, and the sentence to show the person. */
export type SaveResult = { ok: boolean; message: string };

/** The id of the workspace's folder with this name, made when it does not exist yet. Null when no name is given. */
export async function folderIdByName(name?: string): Promise<string | null> {
  if (!name) return null;
  const api = createHttpApi("live");
  const { folders } = await api.bootstrap();
  const found = folders.find((f) => f.name.trim().toLowerCase() === name.toLowerCase());
  return found ? found.id : (await api.createFolder(name)).id;
}

/** Files a generated PDF in the workspace's Documents, in the named folder when one is given. Needs a connected workspace (the no-database preview has no shared Documents). */
export async function savePdfToDocuments(pdf: Uint8Array, fileName: string, folderName?: string): Promise<void> {
  const file = new File([pdf as BlobPart], fileName, { type: "application/pdf" });
  await createHttpApi("live").uploadFile({ file, folderId: await folderIdByName(folderName), category: "other" });
}
