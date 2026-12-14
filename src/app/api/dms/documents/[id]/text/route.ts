import { route } from "@/lib/dms/server/respond";
import { uuid } from "@/lib/dms/validation";

export const dynamic = "force-dynamic";

/** The text read from a document, for previews of Word and Excel files (which the browser cannot show directly). */
export async function GET(req: Request, ctx: RouteContext<"/api/dms/documents/[id]/text">) {
  const { id } = await ctx.params;
  return route(req, async ({ service }) => ({ text: await service.getDocumentText(uuid.parse(id)) }));
}
