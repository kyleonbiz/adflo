import { route } from "@/lib/dms/server/respond";
import { uuid } from "@/lib/dms/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Reads the dates a permit, license or similar document states (issued, expires, renewal). Anyone who can open the document can ask. */
export async function GET(req: Request, ctx: RouteContext<"/api/dms/documents/[id]/key-dates">) {
  const { id } = await ctx.params;
  return route(req, ({ service }) => service.readKeyDates(uuid.parse(id)));
}
