import type { ScanField } from "./types";

/** Details AdFlo already holds that can fill a field: the business's own, today's date, or a record picked when filling. */
export const AUTOFILL_GROUPS = {
  today: { label: "Today's date", keys: {} },
  business: { label: "Your business", keys: { name: "Name", address: "Address", phone: "Phone", email: "Email", license: "License number" } },
  contact: { label: "Contact", keys: { name: "Name", company: "Company", email: "Email", phone: "Phone" } },
  person: { label: "Employee", keys: { name: "Name", role: "Role", email: "Email", phone: "Phone" } },
  vendor: { label: "Vendor", keys: { name: "Name", contactName: "Contact name", email: "Email", phone: "Phone" } },
  asset: { label: "Equipment", keys: { name: "Name", identifier: "Serial or plate", location: "Location" } },
  project: { label: "Project", keys: { name: "Name", client: "Client" } },
} as const;

export type AutofillGroup = keyof typeof AUTOFILL_GROUPS;
/** Groups where the person filling picks which record to use. */
export const PICKED_GROUPS = ["contact", "person", "vendor", "asset", "project"] as const;
export type PickedGroup = (typeof PICKED_GROUPS)[number];

export const AUTOFILL_OPTIONS: { value: string; label: string }[] = Object.entries(AUTOFILL_GROUPS).flatMap(([group, g]) => {
  const keys = Object.entries(g.keys);
  return keys.length ? keys.map(([k, label]) => ({ value: `${group}.${k}`, label: `${g.label}: ${label}` })) : [{ value: group, label: g.label }];
});

export const groupsUsed = (fields: ScanField[]): PickedGroup[] =>
  PICKED_GROUPS.filter((g) => fields.some((f) => f.autofill.startsWith(`${g}.`)));

/** The values a group's record gives to the fields that ask for it. Never overwrites with nothing. */
export function autofillValues(fields: ScanField[], group: AutofillGroup, record: Record<string, unknown> | string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const [g, key] = f.autofill.split(".");
    if (g !== group || f.type === "signature" || f.type === "checkbox" || f.type === "table") continue;
    const v = typeof record === "string" ? record : record[key!];
    if (typeof v === "string" && v.trim()) out[f.id] = v.trim();
  }
  return out;
}
