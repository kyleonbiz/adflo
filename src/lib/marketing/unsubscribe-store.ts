import { createServiceSupabase } from "@/lib/supabase/server";
import { normalizeEmail } from "./unsubscribe";

/** Saves an unsubscribe. Returns false when the database is not reachable, so the page can say so. */
export async function recordUnsubscribe(email: string): Promise<boolean> {
  const db = createServiceSupabase();
  if (!db) return false;
  const { error } = await db.from("marketing_unsubscribes").upsert({ email: normalizeEmail(email), source: "link" }, { onConflict: "email" });
  return !error;
}

/**
 * Check this before sending any launch or marketing email. If the answer cannot be read, it says "unsubscribed",
 * so nothing is sent by mistake.
 */
export async function isUnsubscribed(email: string): Promise<boolean> {
  const db = createServiceSupabase();
  if (!db) return true;
  const { data, error } = await db.from("marketing_unsubscribes").select("email").eq("email", normalizeEmail(email)).maybeSingle();
  if (error) return true;
  return !!data;
}
