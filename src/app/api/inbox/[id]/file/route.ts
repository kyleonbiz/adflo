import { z } from "zod";
import { cleanFileName } from "@/lib/inbox/logic";
import { INBOX_BUCKET } from "@/lib/inbox/receive";
import { inboxCaller, json } from "@/lib/inbox/server";

export const dynamic = "force-dynamic";

/** One attachment of a message waiting in the inbox, for this workspace's editors. Always sent as a download, never shown in the page. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  const { id } = await ctx.params;
  const n = z.coerce.number().int().min(0).max(50).safeParse(new URL(req.url).searchParams.get("n"));
  if (!z.string().uuid().safeParse(id).success || !n.success) return json({ ok: false, error: "Not found." }, 404);
  const { data: item } = await who.admin.from("inbox_items").select("attachments").eq("id", id).eq("workspace_id", who.workspaceId).maybeSingle();
  const a = ((item as { attachments?: { name: string; type: string; key?: string }[] } | null)?.attachments ?? [])[n.data];
  if (!a?.key || !a.key.startsWith(`${who.workspaceId}/`)) return json({ ok: false, error: "That file is no longer available." }, 404);
  const file = await who.admin.storage.from(INBOX_BUCKET).download(a.key);
  if (file.error || !file.data) return json({ ok: false, error: "That file could not be read." }, 404);
  const name = cleanFileName(a.name) || "attachment";
  return new Response(await file.data.arrayBuffer(), {
    headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${name.replace(/"/g, "")}"`, "x-content-type-options": "nosniff", "cache-control": "no-store" },
  });
}
