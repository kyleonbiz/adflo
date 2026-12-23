/**
 * Scan to Template: a business's own paper form, kept looking exactly as it does, with fillable fields laid over it.
 * Field positions are stored relative to the page (0 to 1, from the top left), so they stay aligned at any screen size and in the PDF.
 */
export const SCAN_FIELD_TYPES = [
  { value: "text", label: "Short text" },
  { value: "multiline", label: "Long text" },
  { value: "date", label: "Date" },
  { value: "checkbox", label: "Checkbox" },
  { value: "choice", label: "Dropdown choice" },
  { value: "initials", label: "Initials" },
  { value: "signature", label: "Signature" },
  { value: "table", label: "Table" },
] as const;
export type ScanFieldType = (typeof SCAN_FIELD_TYPES)[number]["value"];

export interface Box { x: number; y: number; w: number; h: number }

export interface ScanField extends Box {
  id: string;
  /** 0-based. */
  page: number;
  type: ScanFieldType;
  label: string;
  required: boolean;
  defaultValue: string;
  /** Choices for a dropdown. */
  options: string[];
  /** Checkboxes sharing a group allow only one to be ticked (Yes / No). Empty means on its own. */
  group: string;
  /** Column headings for a table. */
  columns: string[];
  /** Rows in a table. */
  rows: number;
  /** Which AdFlo detail fills this in (see `autofill.ts`), or empty. */
  autofill: string;
}

/** A stored file. The original upload is never changed: editing a template only changes its field positions. */
export interface FileRef {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  /** "efiles" in a connected workspace; "browser" in the preview. */
  store: "efiles" | "browser";
}

export interface PageSize { width: number; height: number }

export const TEMPLATE_CATEGORIES = ["General", "Field", "Office", "Safety", "HR", "Customer", "Vendor", "Compliance"] as const;

export interface ScanTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  /** The exact uploads. */
  sources: FileRef[];
  /** The PDF the fields sit on: the original PDF itself, or a cleaned scan made from the photos. */
  background: FileRef;
  /** True when `background` is a cleaned-up copy of photos, not the camera files themselves. */
  cleanedScan: boolean;
  pages: PageSize[];
  fields: ScanField[];
  version: number;
  createdOn: string;
  updatedOn: string;
  /** When a person checked the fields and approved the template. */
  approvedAt: string;
}

export type PaperworkStatus = "draft" | "awaiting_signature" | "completed";

export interface Signed { name: string; at: string }

/**
 * One use of a template. It carries its own copy of the fields and the version it was made from, so editing or
 * deleting the template never changes paperwork that already exists.
 */
export interface PaperworkDoc {
  id: string;
  templateId: string;
  templateVersion: number;
  name: string;
  category: string;
  background: FileRef;
  pages: PageSize[];
  fields: ScanField[];
  /** Field id -> text. Checkboxes are "true" or ""; signatures a PNG data URL; table cells are keyed `fieldId:row:column`. */
  values: Record<string, string>;
  /** Who signed or initialled each signature field, and when. */
  signed: Record<string, Signed>;
  status: PaperworkStatus;
  createdOn: string;
  completedAt: string | null;
  /** The finished PDF. */
  output: FileRef | null;
  history: { at: string; what: string }[];
}
