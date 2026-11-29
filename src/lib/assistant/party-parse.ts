import { CONTACT_CATEGORIES } from "@/lib/contacts/types";
import { isPhone } from "@/lib/phone";
import { VENDOR_CATEGORIES } from "@/lib/vendors/types";
import { EMAIL, LEAD, QUESTION, tidy } from "./invoice-parse";

/**
 * Reads "add Jane Roe as a lead, jane@roe.com, 555-123-4567, at Roe Roofing" (a contact) and "add Ridgeline Supply as a
 * vendor, contact Dana Cole, dana@ridgeline.com, category Supplies" (a vendor) by fixed rules, with no AI. It finds the
 * fields only; the caller turns them into a proposal the owner approves. When a sentence does not fit cleanly (a name that
 * has "from the roofing job" in it, two names, a long sentence) it steps aside so the AI or the form can take it. Pure.
 */
export interface ContactFields { name: string; email?: string; phone?: string; company?: string; category?: string }
export interface VendorFields { name: string; email: string; contactName?: string; phone?: string; category?: string }
export type PartyParse =
  | { kind: "none" }
  | { kind: "contact"; fields: Partial<ContactFields>; missing: ("name")[] }
  | { kind: "vendor"; fields: Partial<VendorFields>; missing: ("name" | "email")[] };

const CONTACT_NOUN: Record<string, string> = { contact: "", customer: "Customer", client: "Customer", lead: "Lead", partner: "Partner" };
const VENDOR_NOUN = ["vendor", "supplier", "subcontractor"];
const NOUNS = [...Object.keys(CONTACT_NOUN), ...VENDOR_NOUN];
const NOUN_RE = `(${NOUNS.join("|")})s?`;

// "add a lead named ...", "new customer ...": the kind of record comes first.
const NOUN_FIRST = new RegExp(`^(?:add|create|make|save|enter|record|register|set\\s+up|new)\\s+(?:me\\s+)?(?:(?:a|an|the)\\s+)?(?:new\\s+)?${NOUN_RE}\\b\\s*(?:(?:named|called|by\\s+the\\s+name\\s+of)\\s+|[:\\-]\\s*)?(.*)$`, "i");
// "add Jane Roe as a lead", "add Jane Roe to my contacts", "save Ridgeline in my vendor list": the name comes first.
const NAME_FIRST = new RegExp(`^(?:add|save|put|enter|record|register)\\s+(.+?)\\s+(?:as|to|in|into|on)\\s+(?:(?:a|an|my|the)\\s+)?(?:new\\s+)?(?:address\\s*book|${NOUN_RE}(?:\\s+list)?)\\b(.*)$`, "i");

/** Reads the digits-and-punctuation run that looks like a phone number, and cuts it out. */
function takePhone(text: string): { phone?: string; rest: string } {
  for (const m of text.matchAll(/\+?\(?\d[\d\s().-]{5,18}\d/g)) {
    const raw = m[0].trim();
    if (isPhone(raw)) return { phone: raw, rest: `${text.slice(0, m.index)} ${text.slice((m.index ?? 0) + m[0].length)}` };
  }
  return { rest: text };
}

const titleCase = (s: string) => (s === s.toLowerCase() ? s.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);

/** Maps a few common words onto the vendor categories. Anything else is left blank, never invented. */
const VENDOR_KEYWORDS: [RegExp, string][] = [
  [/\b(plumb|electric|roof|hvac|contractor|trades?|construction|carpent|paint|concrete|lumber)\w*/i, "Construction & trades"],
  [/\b(suppl(?:y|ies|ier))\b/i, "Supplies"], [/\binsurance\b/i, "Insurance"], [/\b(account|tax|bookkeep)\w*/i, "Accounting & tax"],
  [/\b(legal|attorney|lawyer)\w*/i, "Legal services"], [/\bsoftware\b/i, "Software"], [/\b(clean|janitor)\w*/i, "Cleaning & janitorial"],
  [/\b(staffing|recruit)\w*/i, "Human resources & staffing"], [/\bsecurity\b/i, "Security services"], [/\bconsult\w*/i, "Consulting"],
  [/\bequipment\s+rental\b/i, "Equipment rental & leasing"], [/\b(freight|shipping)\b/i, "Freight & shipping"], [/\bprint\w*/i, "Printing & promotional products"],
];
function vendorCategory(text: string): string | undefined {
  const exact = VENDOR_CATEGORIES.find((c) => c.toLowerCase() === text.trim().toLowerCase());
  if (exact) return exact;
  return VENDOR_KEYWORDS.find(([re]) => re.test(text))?.[1];
}

const STOP_CONTACT = /\b(?:at|from|works?|with|for|of|and|the|who|that|which|is|in|on|to|named|called)\b/i;
const STOP_VENDOR = /\b(?:at|from|works?|who|that|which|is|to|for|named|called)\b/i;
const FILLER = /^(?:me|myself|us|them|him|her|it|this|that|someone|somebody|anyone|a|an|the|new|one|my|name|number|email|phone)$/i;
const NOT_A_NAME = /^(?:contacts?|vendors?|suppliers?|customers?|clients?|leads?|partners?|subcontractors?|list|book|address book)$/i;

export function parsePartyRequest(input: string): PartyParse {
  const original = input.trim();
  if (!original || original.endsWith("?")) return { kind: "none" };
  const text = original.replace(LEAD, "");
  if (QUESTION.test(text)) return { kind: "none" };

  let noun: string;
  let body: string;
  let m: RegExpMatchArray | null;
  if ((m = text.match(NOUN_FIRST))) { noun = m[1].toLowerCase(); body = m[2]; }
  else if ((m = text.match(NAME_FIRST))) { noun = (m[2] ?? "").toLowerCase(); body = `${m[1]} ${m[3] ?? ""}`; if (!noun) noun = "contact"; }
  else return { kind: "none" };

  const isVendor = VENDOR_NOUN.includes(noun);
  // Both a contact word and a vendor word ("add a vendor contact ...") is too unclear to guess.
  if (isVendor && /\b(?:customer|client|lead|partner)\b/i.test(body.split(/[,;]/)[0])) return { kind: "none" };

  let rest = body.replace(/\s+/g, " ").trim();
  if (!rest) return { kind: "none" }; // "add a contact" on its own: the blank form already handles it

  const email = rest.match(EMAIL)?.[0];
  if (email) rest = rest.replace(email, " ").replace(/[(\[]\s*[)\]]/g, " ");
  const phone = takePhone(rest);
  rest = phone.rest;

  let category: string | undefined = isVendor ? undefined : CONTACT_NOUN[noun] || undefined;
  let contactName: string | undefined;
  let company: string | undefined;

  if (isVendor) {
    const cat = rest.match(/\bcategor(?:y|ised\s+as|ized\s+as)\s*[:=]?\s*([A-Za-z&][A-Za-z& ]*?)(?=\s*(?:[,;]|$))/i);
    if (cat) { category = vendorCategory(cat[1]); rest = rest.replace(cat[0], " "); }
    const person = rest.match(/\b(?:contact(?:\s+(?:person|name))?|attn|attention)\s*[:\-]?\s+([A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,2})/);
    if (person) { contactName = titleCase(person[1]); rest = rest.replace(person[0], " "); }
  } else {
    const as = rest.match(/\bas\s+(?:an?\s+)?(lead|customer|client|partner|vendor|other)\b/i);
    if (as) {
      const found = as[1].toLowerCase();
      category = CONTACT_CATEGORIES.find((c) => c.toLowerCase() === (found === "client" ? "customer" : found));
      rest = rest.replace(as[0], " ");
    }
    // "at Roe Roofing", "works for Acme": the company must start with a capital, so "from the roofing job" is never mistaken for one.
    const co = rest.match(/\b(?:at|works\s+(?:at|for)|with)\s+([A-Z0-9][^,;]*?)(?=\s*(?:[,;]|$))/);
    if (co) { company = tidy(co[1]); rest = rest.replace(co[0], " "); }
  }

  const parts = rest.split(/[,;]|\s[-–]\s/).map((p) => tidy(p)).filter(Boolean);
  let name = parts[0] ?? "";
  if (!isVendor && !company && parts[1] && /^[A-Z][\w&'’. -]*$/.test(parts[1]) && parts[1].split(" ").length <= 4 && !/\d/.test(parts[1])) company = parts[1];
  if (isVendor) name = tidy(name.replace(/^(?:the|a|an)\s+/i, ""));

  const wordCount = name.split(/\s+/).filter(Boolean).length;
  // No name at all ("add a lead, jane@roe.com") is fine: we ask for it. A name spot that holds something else is not.
  const noName = !name || FILLER.test(name) || NOT_A_NAME.test(name);
  const dirty = !noName && ((isVendor ? STOP_VENDOR : STOP_CONTACT).test(name) || wordCount > (isVendor ? 8 : 5) || (!isVendor && /\d/.test(name)) || !/\p{L}/u.test(name) || name.length > 120);
  if (dirty) return { kind: "none" };
  const bad = noName;
  if (!isVendor && !bad) name = titleCase(name);

  if (isVendor) {
    const fields: Partial<VendorFields> = {};
    if (!bad) fields.name = name;
    if (email) fields.email = email;
    if (contactName) fields.contactName = contactName;
    if (phone.phone) fields.phone = phone.phone;
    if (category) fields.category = category;
    const missing: ("name" | "email")[] = [];
    if (!fields.name) missing.push("name");
    if (!fields.email) missing.push("email");
    if (missing.includes("name") && Object.keys(fields).length === 0) return { kind: "none" };
    return { kind: "vendor", fields, missing };
  }

  const fields: Partial<ContactFields> = {};
  if (!bad) fields.name = name;
  if (email) fields.email = email;
  if (phone.phone) fields.phone = phone.phone;
  if (company) fields.company = company;
  if (category) fields.category = category;
  if (bad && Object.keys(fields).length === 0) return { kind: "none" };
  return { kind: "contact", fields, missing: fields.name ? [] : ["name"] };
}
