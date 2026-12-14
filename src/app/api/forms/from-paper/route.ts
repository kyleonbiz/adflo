import { DmsError } from "@/lib/dms/errors";
import { checkRateShared } from "@/lib/dms/server/rate-limit";
import { route } from "@/lib/dms/server/respond";
import { can } from "@/lib/dms/service";
import { readPaperForm } from "@/lib/forms/read-paper";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;

/** The kind of file, from its first bytes (the name and type sent by the browser are not trusted). */
function kindOf(b: Uint8Array) {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return "application/pdf" as const; // %PDF
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png" as const;
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg" as const;
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp" as const;
  return null;
}

/**
 * Reads a photo or PDF of a paper form and returns a draft for the form builder. Nothing is saved: the person reviews the
 * draft and presses Create form. Editors and above only; limited per person per hour.
 */
export async function POST(req: Request) {
  return route(req, async (dms) => {
    if (!dms.role || !can(dms.role, "write")) throw new DmsError("forbidden", "Your role cannot create forms.");
    const limit = await checkRateShared(dms.userId, { name: "form-from-paper", max: 20, windowMs: 60 * 60_000 });
    if (!limit.ok) throw new DmsError("rate_limited", "You have read a lot of forms this hour. Try again later.");

    const body = await req.formData().catch(() => null);
    const file = body?.get("file");
    if (!(file instanceof File) || file.size === 0) throw new DmsError("validation", "Choose a photo or PDF of the form.");
    if (file.size > MAX_BYTES) throw new DmsError("validation", "That file is over 8 MB. Use a smaller photo or PDF.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = kindOf(bytes);
    if (!kind) throw new DmsError("validation", "Upload a PNG, JPG, WebP photo or a PDF.");

    try {
      const draft = await readPaperForm(bytes, kind);
      if (!draft) throw new DmsError("validation", "Could not find form fields in that file. Try a clearer, straight-on photo or a PDF.");
      return draft;
    } catch (e) {
      if (e instanceof DmsError) throw e;
      if (e instanceof Error && e.message === "not_configured") {
        throw new DmsError("unavailable", "Reading paper forms needs the AI key (ANTHROPIC_API_KEY) to be set.");
      }
      throw new DmsError("unavailable", "The form reader is unavailable right now. Try again, or build the form by hand.");
    }
  });
}
