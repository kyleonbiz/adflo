import { inboxCaller } from "@/lib/inbox/server";
import { mailboxKey, signState } from "@/lib/inbox/mailbox/crypto";
import { authorizeUrl, credentials, isProvider } from "@/lib/inbox/mailbox/oauth";
import { siteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const back = (req: Request, flag: string) => new Response(null, { status: 303, headers: { location: `${siteOrigin(req.url)}/app/inbox?mailbox=${flag}`, "cache-control": "no-store" } });

/** Starts connecting a mailbox: sends an owner or admin to Google or Microsoft to allow AdFlo to read documents and send replies. */
export async function GET(req: Request) {
  const who = await inboxCaller(req);
  if (who instanceof Response) return who;
  if (who.role !== "owner" && who.role !== "admin") return back(req, "forbidden");
  const provider = new URL(req.url).searchParams.get("provider");
  const key = mailboxKey();
  if (!isProvider(provider) || !key) return back(req, "unavailable");
  const creds = credentials(provider);
  if (!creds) return back(req, "unavailable");
  const state = signState({ workspaceId: who.workspaceId, userId: who.userId, provider }, key);
  return new Response(null, { status: 303, headers: { location: authorizeUrl(provider, creds, siteOrigin(req.url), state), "cache-control": "no-store" } });
}
