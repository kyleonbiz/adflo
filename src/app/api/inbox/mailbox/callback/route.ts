import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { encryptSecret, mailboxKey, readState } from "@/lib/inbox/mailbox/crypto";
import { accountEmail, credentials, exchangeCode } from "@/lib/inbox/mailbox/oauth";
import { siteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

/** Where the provider sends the person back to after they allow (or refuse) access. */
export async function GET(req: Request) {
  const origin = siteOrigin(req.url);
  const done = (flag: string) => new Response(null, { status: 303, headers: { location: `${origin}/app/inbox?mailbox=${flag}`, "cache-control": "no-store" } });
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return done("declined");
  const key = mailboxKey();
  const state = key && q.get("state") ? readState(q.get("state")!, key) : null;
  const code = q.get("code");
  if (!key || !state || !code) return done("failed");

  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const admin = createServiceSupabase();
  // The person who comes back must be the one who started, still signed in, and still an owner or admin of that workspace.
  if (!auth.user || auth.user.id !== state.userId || !admin) return done("failed");
  const { data: m } = await supabase.from("workspace_members").select("role").eq("user_id", auth.user.id).eq("workspace_id", state.workspaceId).maybeSingle();
  const role = (m as { role?: string } | null)?.role;
  if (role !== "owner" && role !== "admin") return done("forbidden");

  const creds = credentials(state.provider);
  if (!creds) return done("unavailable");
  const tokens = await exchangeCode(state.provider, creds, code, origin);
  if (!tokens?.refreshToken) return done("failed"); // without a refresh token the connection would stop within the hour
  const email = await accountEmail(state.provider, tokens.accessToken);
  if (!email) return done("failed");

  const { error } = await admin.from("workspace_mailboxes").upsert({
    workspace_id: state.workspaceId, provider: state.provider, email, refresh_token_enc: encryptSecret(tokens.refreshToken, key),
    // Only mail that arrives from now on is pulled in; the customer's old mail is never copied.
    synced_until_ms: Date.now(), status: "connected", connected_by: auth.user.id, connected_at: new Date().toISOString(), last_synced_at: null, last_error: "",
  }, { onConflict: "workspace_id" });
  return done(error ? "failed" : "connected");
}
