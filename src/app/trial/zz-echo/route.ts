// TEMPORARY diagnostic: which proxy-set request headers reach a handler on this platform. Lengths only, never values. Deleted right after use.
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const h = req.headers;
  return Response.json({
    nonceHeaderLen: h.get("x-nonce")?.length ?? null,
    cspLen: h.get("content-security-policy")?.length ?? null,
    cspReportOnlyLen: h.get("content-security-policy-report-only")?.length ?? null,
    middlewareHeaderNames: [...h.keys()].filter((k) => k.startsWith("x-middleware")),
    runtime: process.env.VERCEL ? "vercel" : "other",
    node: process.version,
  });
}
