import "server-only";
import { createServiceSupabase } from "@/lib/supabase/server";
import { legalDoc, pickEffective } from "./documents";

export interface LegalDocument { title: string; version: number; effectiveOn: string; body: string }

/** The published text of one legal document, read with the server's own access (agreement templates are otherwise staff-only). Null when it is not published. */
export async function loadLegalDocument(slug: string, today: string = new Date().toISOString().slice(0, 10)): Promise<LegalDocument | null> {
  const doc = legalDoc(slug) ?? (slug === "privacy" ? { title: "Privacy Policy" } : null);
  const admin = createServiceSupabase();
  if (!doc || !admin) return null;
  try {
    const { data } = await admin.from("agreement_templates").select("version, body, effective_date").eq("title", doc.title).limit(50);
    const row = pickEffective(((data ?? []) as { version: number; body: string; effective_date: string }[]).map((r) => ({ version: r.version, body: r.body, effective_date: String(r.effective_date).slice(0, 10) })), today);
    return row ? { title: doc.title, version: row.version, effectiveOn: row.effective_date, body: row.body } : null;
  } catch {
    return null;
  }
}
