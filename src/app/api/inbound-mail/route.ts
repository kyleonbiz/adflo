import { timingSafeEqual } from "node:crypto";
import { DEFAULT_INBOX_DOMAIN, parseInbound } from "@/lib/inbox/logic";
import { receiveInbound } from "@/lib/inbox/receive";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const reply = (status: number, body: unknown = { ok: true }) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

function sameSecret(given: string, wanted: string): boolean {
  const a = Buffer.from(given), b = Buffer.from(wanted);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The shared secret the provider sends: `?key=` in the URL, an `x-inbound-secret` header, or the password of Basic auth. */
function givenSecret(req: Request): string {
  const url = new URL(req.url).searchParams.get("key");
  if (url) return url;
  const header = req.headers.get("x-inbound-secret");
  if (header) return header;
  const basic = /^Basic (.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (basic) { try { return Buffer.from(basic, "base64").toString().split(":").slice(1).join(":"); } catch { return ""; } }
  return "";
}

/**
 * A mail provider posts each message sent to a workspace's inbox address. The message is stored for that workspace (see
 * `receiveInbound`), where a person files it in E-Files or dismisses it. Without INBOUND_MAIL_SECRET everything is refused.
 * Unknown addresses and repeats answer 200 (the provider must not retry them); only a wrong secret, a malformed body or a
 * failure on our side answers with an error.
 */
export async function POST(req: Request) {
  const secret = process.env.INBOUND_MAIL_SECRET;
  if (!secret || !sameSecret(givenSecret(req), secret)) return reply(401, { ok: false });
  let payload: unknown;
  try { payload = await req.json(); } catch { return reply(400, { ok: false }); }
  const msg = parseInbound(payload);
  if (!msg) return reply(400, { ok: false });
  const admin = createServiceSupabase();
  if (!admin) return reply(503, { ok: false });
  try {
    await receiveInbound(admin, msg, process.env.INBOUND_MAIL_DOMAIN || DEFAULT_INBOX_DOMAIN);
  } catch {
    return reply(500, { ok: false }); // never log the message: it is somebody's mail
  }
  return reply(200);
}
