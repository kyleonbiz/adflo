// TEMPORARY diagnostic (deleted right after use). Reports which proxy-set headers reach a handler. Only values this diagnostic itself set are shown.
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const h = req.headers;
  return Response.json({
    path: new URL(req.url).pathname,
    contentSecurityPolicyOnRequest: h.get("content-security-policy"),
    reportOnlyLenOnRequest: h.get("content-security-policy-report-only")?.length ?? null,
    xDiagReq: h.get("x-diag-req"),
    xDiagResp: h.get("x-diag-resp"),
    xNonceLen: h.get("x-nonce")?.length ?? null,
  });
}
