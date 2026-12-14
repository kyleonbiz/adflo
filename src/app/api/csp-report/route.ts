import { checkRateShared, clientKey } from "@/lib/dms/server/rate-limit";
import { summarizeReports } from "@/lib/security/csp-report";

export const dynamic = "force-dynamic";

const MAX_BYTES = 16 * 1024;
const noContent = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

/**
 * Where browsers send Content-Security-Policy violation reports (report-only for now). It never says whether a report was
 * understood, keeps nothing but a short log line per report, and does not need a sign-in: browsers send these on their own.
 */
export async function POST(req: Request) {
  if (!(await checkRateShared(clientKey(req), { name: "csp-report", max: 60, windowMs: 60_000 })).ok) return noContent();
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return noContent();
  const type = req.headers.get("content-type") ?? "";
  if (!/^application\/(csp-report|reports\+json|json)/i.test(type)) return noContent();
  let raw: unknown = null;
  try {
    const body = await req.text();
    if (body.length <= MAX_BYTES) raw = JSON.parse(body);
  } catch {
    return noContent();
  }
  for (const s of summarizeReports(raw)) console.warn("[csp-report]", JSON.stringify(s));
  return noContent();
}
