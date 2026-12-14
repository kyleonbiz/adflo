import { FIELD_TYPES, type FieldType, type FormField, type FormTemplate } from "./types";
import { cleanBox } from "./page";

/**
 * Turns a photo or PDF of a paper form into a draft template. The model reads the page; this file checks what it said,
 * so a wrong or hostile answer can only ever produce an ordinary, editable draft. Nothing is saved here.
 */
export interface PaperDraft {
  name: string;
  description: string;
  fields: Omit<FormField, "id">[];
  /** Text laid out like the paper, with `{{Field label}}` where each answer goes. */
  documentTemplate: string;
}

export const MAX_PAPER_FIELDS = 60;
const MAX_LABEL = 80;
const MAX_OPTIONS = 30;
const TYPES = new Set<string>(FIELD_TYPES.map((t) => t.value));

const clean = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/**
 * Checks the model's answer. Unknown types become text, labels are cleaned and made unique (case-insensitive), and any
 * `{{placeholder}}` that does not match a field is removed. Returns null when there is nothing usable.
 */
export function normalizePaperDraft(raw: unknown): PaperDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const fields: Omit<FormField, "id">[] = [];
  for (const item of Array.isArray(o.fields) ? o.fields.slice(0, MAX_PAPER_FIELDS) : []) {
    if (!item || typeof item !== "object") continue;
    const f = item as Record<string, unknown>;
    const label = clean(f.label, MAX_LABEL);
    if (!label || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    const type = (TYPES.has(String(f.type)) ? f.type : "text") as FieldType;
    const options = type === "select" && Array.isArray(f.options)
      ? [...new Set(f.options.map((x) => clean(x, MAX_LABEL)).filter(Boolean))].slice(0, MAX_OPTIONS)
      : [];
    const box = cleanBox(f.box);
    fields.push({
      label, type: type === "select" && options.length === 0 ? "text" : type, required: f.required === true, options,
      ...(box ? { box } : {}),
    });
  }
  if (fields.length === 0) return null;
  const labels = new Set(fields.map((f) => f.label.toLowerCase()));
  const template = typeof o.documentTemplate === "string" ? o.documentTemplate.slice(0, 8000) : "";
  const documentTemplate = template.replace(/\{\{([^}]*)\}\}/g, (whole, name: string) => (labels.has(name.trim().toLowerCase()) ? whole : ""));
  return {
    name: clean(o.name, 120) || "Form from photo",
    description: clean(o.description, 240),
    fields,
    documentTemplate,
  };
}

/** The draft as the builder's starting point (fresh ids are added by the builder). */
export function draftToFields(draft: PaperDraft): FormTemplate["fields"] {
  return draft.fields.map((f, i) => ({ ...f, id: `p-${i + 1}` }));
}
