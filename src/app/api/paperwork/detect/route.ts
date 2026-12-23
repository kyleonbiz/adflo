import { assistantConfigured, isModelFailure } from "@/lib/assistant/llm";
import { detectFields } from "@/lib/assistant/form-detect";
import { planIncludes } from "@/lib/control/plan-server";
import { allowUsage, recordUsage } from "@/lib/control/usage-server";
import { DmsError } from "@/lib/dms/errors";
import { route } from "@/lib/dms/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BYTES = 3 * 1024 * 1024;

/**
 * One page image in, the blanks on it out. Nothing is stored. Each page counts as one Addy action. When the reader is
 * not available (not set up, plan, limit) it answers with `fields: null`, and the browser finds blanks by itself.
 */
export function POST(req: Request) {
  return route(
    req,
    async () => {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) throw new DmsError("validation", "That page image is too large.");
      let form: FormData;
      try { form = await req.formData(); } catch { throw new DmsError("validation", "Send a page image."); }
      const image = form.get("image");
      const width = Number(form.get("width")), height = Number(form.get("height"));
      const sized = [width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 2576);
      if (!(image instanceof File) || image.size === 0 || image.size > MAX_BYTES || !sized) throw new DmsError("validation", "Send a page image.");
      const bytes = new Uint8Array(await image.arrayBuffer());
      if (!(bytes[0] === 0xff && bytes[1] === 0xd8)) throw new DmsError("validation", "Send a JPEG page image.");

      if (!assistantConfigured() || !(await planIncludes("assistant_ai"))) return { fields: null };
      const allowed = await allowUsage("ai");
      if (!allowed.ok) return { fields: null, message: allowed.message };
      try {
        const result = await detectFields(Buffer.from(bytes).toString("base64"), width, height);
        await recordUsage({ aiActions: 1, tokens: result.tokens });
        return { fields: result.ok ? result.fields : null };
      } catch (e) {
        if (isModelFailure(e)) return { fields: null };
        throw e;
      }
    },
    { rate: { name: "paperwork-detect", max: 30, windowMs: 60_000 } },
  );
}
