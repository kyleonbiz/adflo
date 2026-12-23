import { SCAN_FIELD_TYPES, type Box, type PaperworkDoc, type PaperworkStatus, type ScanField, type ScanFieldType, type ScanTemplate } from "./types";

export const MAX_FIELDS = 300;
export const MAX_PAGES = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TABLE_ROWS = 40;
export const MAX_COLUMNS = 10;

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps a field's box on the page and big enough to grab. */
export function clampBox(b: Box): Box {
  const w = clamp(num(b.w, 0.2), 0.008, 1);
  const h = clamp(num(b.h, 0.03), 0.008, 1);
  return { x: clamp(num(b.x, 0), 0, 1 - w), y: clamp(num(b.y, 0), 0, 1 - h), w, h };
}

export const typeLabel = (t: ScanFieldType) => SCAN_FIELD_TYPES.find((x) => x.value === t)!.label;

const DEFAULT_SIZE: Record<ScanFieldType, { w: number; h: number }> = {
  text: { w: 0.3, h: 0.025 }, multiline: { w: 0.6, h: 0.1 }, date: { w: 0.18, h: 0.025 }, checkbox: { w: 0.022, h: 0.017 },
  choice: { w: 0.25, h: 0.025 }, initials: { w: 0.08, h: 0.03 }, signature: { w: 0.35, h: 0.045 }, table: { w: 0.8, h: 0.2 },
};

/** A field with every property filled in and its box on the page. */
export function makeField(id: string, page: number, type: ScanFieldType, at: Partial<ScanField> = {}): ScanField {
  const size = DEFAULT_SIZE[type];
  const columns = type === "table" ? (at.columns?.length ? at.columns.slice(0, MAX_COLUMNS) : ["Column 1", "Column 2", "Column 3"]) : [];
  return {
    id, page, type,
    label: at.label || typeLabel(type),
    required: at.required ?? type === "signature",
    defaultValue: at.defaultValue ?? "",
    options: type === "choice" ? (at.options?.length ? at.options : ["Yes", "No"]) : [],
    group: type === "checkbox" ? at.group ?? "" : "",
    columns,
    rows: type === "table" ? clamp(Math.round(num(at.rows, 5)), 1, MAX_TABLE_ROWS) : 0,
    autofill: at.autofill ?? "",
    ...clampBox({ x: at.x ?? (1 - size.w) / 2, y: at.y ?? 0.45, w: at.w ?? size.w, h: at.h ?? size.h }),
  };
}

/**
 * Turns whatever a detector returned into safe fields. Unknown types become short text; boxes are kept on the page;
 * `pageSize` is the size the coordinates are measured in (1 x 1 when they are already relative).
 */
export function sanitizeFields(raw: unknown, page: number, pageSize: { width: number; height: number }, idPrefix: string): ScanField[] {
  if (!Array.isArray(raw) || !(pageSize.width > 0) || !(pageSize.height > 0)) return [];
  const out: ScanField[] = [];
  for (const item of raw.slice(0, MAX_FIELDS)) {
    const r = (item ?? {}) as Record<string, unknown>;
    const x = num(r.x, NaN) / pageSize.width, y = num(r.y, NaN) / pageSize.height;
    const w = num(r.width ?? r.w, NaN) / pageSize.width, h = num(r.height ?? r.h, NaN) / pageSize.height;
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0 || x >= 1 || y >= 1) continue;
    const type = SCAN_FIELD_TYPES.find((t) => t.value === r.type)?.value ?? "text";
    const list = (v: unknown, max: number) => (Array.isArray(v) ? v.map((o) => str(o, 80)).filter(Boolean).slice(0, max) : []);
    out.push(makeField(`${idPrefix}-${out.length + 1}`, page, type, {
      label: str(r.label, 80), x, y, w, h,
      required: r.required === true || type === "signature",
      options: list(r.options, 20), columns: list(r.columns, MAX_COLUMNS),
      rows: num(r.rows, 5), group: str(r.group, 40),
    }));
  }
  return out;
}

export const cellKey = (fieldId: string, row: number, column: number) => `${fieldId}:${row}:${column}`;

export function fieldFilled(f: ScanField, values: Record<string, string>): boolean {
  if (f.type === "checkbox") return values[f.id] === "true";
  if (f.type === "table") {
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.columns.length; c++) if (values[cellKey(f.id, r, c)]?.trim()) return true;
    return false;
  }
  return !!values[f.id]?.trim();
}

/**
 * The labels of required fields still empty. Checkboxes in a group count as one question, so ticking either answers it.
 * Signatures are listed apart: paperwork waiting only on them is "awaiting signature".
 */
export function missingRequired(fields: ScanField[], values: Record<string, string>): { fields: ScanField[]; signatures: ScanField[] } {
  const answered = new Set(fields.filter((f) => f.group && fieldFilled(f, values)).map((f) => f.group));
  const asked = new Set<string>();
  const missing = fields.filter((f) => {
    if (!f.required || fieldFilled(f, values)) return false;
    if (!f.group) return true;
    if (answered.has(f.group) || asked.has(f.group)) return false;
    asked.add(f.group);
    return true;
  });
  return { fields: missing.filter((f) => !isSignature(f)), signatures: missing.filter(isSignature) };
}

export const isSignature = (f: ScanField) => f.type === "signature" || f.type === "initials";

/** Ticking a box in a group clears the others in it. */
export function setValue(fields: ScanField[], values: Record<string, string>, key: string, value: string): Record<string, string> {
  const next = { ...values, [key]: value };
  const f = fields.find((x) => x.id === key);
  if (f?.group && value === "true") for (const o of fields) if (o.id !== f.id && o.group === f.group) next[o.id] = "";
  return next;
}

export const statusFor = (fields: ScanField[], values: Record<string, string>): PaperworkStatus => {
  const m = missingRequired(fields, values);
  if (m.fields.length) return "draft";
  return m.signatures.length ? "awaiting_signature" : "completed";
};

export const STATUS_LABELS: Record<PaperworkStatus, string> = { draft: "In progress", awaiting_signature: "Needs signature", completed: "Completed" };

/** A fresh copy of a template to fill in. */
export function newPaperwork(t: ScanTemplate, id: string, now: string): PaperworkDoc {
  return {
    id, templateId: t.id, templateVersion: t.version, name: t.name, category: t.category,
    background: t.background, pages: t.pages, fields: t.fields.map((f) => ({ ...f })),
    values: Object.fromEntries(t.fields.filter((f) => f.defaultValue && !isSignature(f)).map((f) => [f.id, f.defaultValue])),
    signed: {}, status: "draft", createdOn: now.slice(0, 10), completedAt: null, output: null,
    history: [{ at: now, what: `Started from version ${t.version}` }],
  };
}

const geometry = (fields: ScanField[]) => JSON.stringify(fields.map((f) => ({ ...f, id: "" })));

/** Saving an edited template: a change to its fields makes a new version; renaming does not. */
export function reviseTemplate(before: ScanTemplate, after: ScanTemplate, now: string): ScanTemplate {
  const changed = geometry(before.fields) !== geometry(after.fields);
  return { ...after, version: changed ? before.version + 1 : before.version, updatedOn: now.slice(0, 10), approvedAt: now };
}

/** Why a template cannot be saved yet, or null. */
export function templateProblem(name: string, fields: ScanField[]): string | null {
  if (!name.trim()) return "Give the template a name.";
  if (fields.length === 0) return "Add at least one field.";
  if (fields.length > MAX_FIELDS) return `A template can have up to ${MAX_FIELDS} fields.`;
  if (fields.some((f) => !f.label.trim())) return "Every field needs a label.";
  return null;
}
