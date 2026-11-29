export const EARLY_ACCESS_TYPES = ["Contractor or skilled trade", "Property manager", "Other"] as const;

type EarlyAccessRequest = { name: string; email: string; company: string; type: string };
type EarlyAccessParse = { ok: true; value: EarlyAccessRequest } | { ok: false; errors: Record<string, string> };

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const oneLine = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max) : "");

/** Checks what the free pre-release sign-up form sent. Every field is single-line, so none can carry mail-header tricks. */
export function parseEarlyAccess(raw: unknown): EarlyAccessParse {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const value: EarlyAccessRequest = { name: oneLine(r.name, 120), email: oneLine(r.email, 200), company: oneLine(r.company, 160), type: oneLine(r.type, 80) };
  const errors: Record<string, string> = {};
  if (!value.name) errors.name = "Enter your name.";
  if (!EMAIL.test(value.email)) errors.email = "Enter a valid email address.";
  if (!(EARLY_ACCESS_TYPES as readonly string[]).includes(value.type)) errors.type = "Choose what best describes you.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function earlyAccessText(d: EarlyAccessRequest): string {
  return [`Name: ${d.name}`, `Email: ${d.email}`, `Company: ${d.company || "(not given)"}`, `Type: ${d.type}`].join("\n");
}
