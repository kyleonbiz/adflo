import { CATEGORIES, type Category } from "@/lib/dms/types";
import { daysBetween } from "@/lib/dates";

/**
 * What Addy may do with E-Files: look files up and read an insurance certificate or an invoice or receipt, for the owner to review.
 * Everything runs through the caller's own session, so the workspace and role limits are the same as when they use E-Files
 * themselves. Read-only: nothing is saved, renamed, moved, shared or deleted here.
 */
export const DOC_CATEGORIES = [...CATEGORIES] as string[];

export interface DocHit { id: string; name: string; category: string; tags: string[]; added: string; expires: string | null; days_to_expiry: number | null; link: string }
export interface DocFindResult { matches: number; shown: number; files: DocHit[]; note?: string }

/** The slice of the document service Addy uses, so it can be faked in tests. */
export interface DocsPort {
  find(args: Record<string, unknown>, today: string): Promise<DocFindResult>;
  read(id: string): Promise<Record<string, unknown>>;
}

interface DocLike { id: string; displayName: string; category: string; tags: string[]; createdAt: string; expiresAt: string | null }
interface ServiceLike {
  listDocuments(q: { search?: string; category?: Category | null; sort?: never; pageSize?: number }): Promise<{ items: DocLike[]; total: number }>;
  readCertificate(id: string): Promise<{ status: string; certificate?: { insured: string | null; holder: string | null; producer: string | null; policies: { kind: string; insurer: string | null; effectiveOn: string | null; expiresOn: string }[] } }>;
  readBill(id: string): Promise<{ status: string; bill?: { from: string | null; number: string | null; issuedOn: string | null; dueOn: string | null; totalCents: number | null } }>;
  readKeyDates(id: string): Promise<{ status: string; dates?: { issuedOn: string | null; startsOn: string | null; expiresOn: string | null; renewalOn: string | null } }>;
  getDocument(id: string): Promise<{ category: string; displayName?: string }>;
}

const MAX_DOCS = 10;
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

export function docsPort(service: ServiceLike): DocsPort {
  return {
    async find(args, today) {
      const category = CATEGORIES.find((c) => c === String(args.category ?? "").toLowerCase()) ?? null;
      const search = typeof args.query === "string" ? args.query.trim().slice(0, 120) : "";
      const within = typeof args.expiring_within_days === "number" && Number.isFinite(args.expiring_within_days) ? Math.min(Math.max(Math.floor(args.expiring_within_days), 0), 3650) : null;
      // A date filter needs the expiry on every row, so look at a wider page and filter here.
      const page = await service.listDocuments({ search, category, pageSize: within === null ? MAX_DOCS : 100 });
      const hits = page.items
        .map((d): DocHit => ({
          id: d.id, name: d.displayName, category: d.category, tags: d.tags.slice(0, 6), added: day(d.createdAt) ?? "", expires: day(d.expiresAt),
          days_to_expiry: d.expiresAt ? daysBetween(today, day(d.expiresAt) as string) : null, link: "/app/documents",
        }))
        .filter((h) => within === null || (h.days_to_expiry !== null && h.days_to_expiry <= within))
        .sort((a, b) => (within === null ? 0 : (a.days_to_expiry ?? 0) - (b.days_to_expiry ?? 0)));
      const files = hits.slice(0, MAX_DOCS);
      return { matches: within === null ? page.total : hits.length, shown: files.length, files, ...(page.total > page.items.length && within !== null ? { note: "Only the first 100 matching files were checked for expiry dates, so this list may be incomplete. Say so." } : {}) };
    },
    async read(id) {
      if (!id || id.length > 80) return { error: "Give the document id from find_documents." };
      const detail = await service.getDocument(id);
      const category = detail.category;
      if (category === "insurance") {
        const r = await service.readCertificate(id);
        if (r.status !== "found" || !r.certificate) return { status: r.status, note: "No certificate could be read from this file. Tell the owner and suggest opening it in E-Files." };
        const c = r.certificate;
        return { kind: "insurance certificate", insured: c.insured, holder: c.holder, producer: c.producer, coverages: c.policies.map((p) => ({ coverage: p.kind, insurer: p.insurer, effective: p.effectiveOn, expires: p.expiresOn })), license_drafts: c.policies.slice(0, 3).map((p) => ({ name: `${p.kind} insurance`, category: "insurance", issuer: p.insurer ?? "", expiresOn: p.expiresOn })), note: "Read by rules from the file's text, so ask the owner to check it. Nothing is saved. Offer to prepare a license record for each coverage with prepare_draft, using license_drafts." };
      }
      if (category === "invoice" || category === "receipt") {
        const r = await service.readBill(id);
        if (r.status !== "found" || !r.bill) return { status: r.status, note: "No invoice details could be read from this file. Tell the owner." };
        const b = r.bill;
        return { kind: category, from: b.from, number: b.number, issued: b.issuedOn, due: b.dueOn, total: b.totalCents === null ? null : b.totalCents / 100, note: "Read by rules from the file's text, so ask the owner to check it. Nothing is saved." };
      }
      const r = await service.readKeyDates(id);
      if (r.status !== "found" || !r.dates) return { status: r.status, category, note: "No dates could be read from this file. Tell the owner and suggest opening it in E-Files." };
      const d = r.dates;
      const kind = category === "warranty" ? "warranty" : category === "license" ? "license or permit" : category === "hr" ? "employee document" : "document";
      return {
        kind, category, name: detail.displayName ?? "", issued: d.issuedOn, starts: d.startsOn, expires: d.expiresOn, renewal: d.renewalOn,
        ...(category === "license" && d.expiresOn ? { license_draft: { name: (detail.displayName ?? "").replace(/\.[A-Za-z0-9]{2,4}$/, ""), expiresOn: d.expiresOn } } : {}),
        note: "Only the dates the document states, read by rules, so ask the owner to check them. Nothing is saved, and this says nothing about whether it is valid or the business compliant." + (category === "license" ? " Offer a license record with prepare_draft, using license_draft." : ""),
      };
    },
  };
}
