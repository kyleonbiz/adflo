export const FIELD_TYPES = [
  { value: "text", label: "Short Text" },
  { value: "longtext", label: "Long Text" },
  { value: "email", label: "Email" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
] as const;
export type FieldType = (typeof FIELD_TYPES)[number]["value"];

/** A rectangle as fractions (0 to 1) of the page's width and height, measured from the top-left corner. */
export interface FieldBox { x: number; y: number; w: number; h: number }

/** The photo of the paper the form was copied from, downscaled to a JPEG data URL. */
export interface FormPage { src: string; width: number; height: number }

export interface FormField {
  id: string;
  /** Where the answer goes on the page, when the form was copied from paper. Fields without one are listed under the page. */
  box?: FieldBox;
  /** Unique within a form (case-insensitive); also the `{{placeholder}}` name in the document template. */
  label: string;
  type: FieldType;
  required: boolean;
  /** Choices for a dropdown; empty for other types. */
  options: string[];
}

export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  fields: FormField[];
  /** How many times this form has been sent (a link copied or an email opened). */
  sentCount: number;
  /** Text with `{{Field label}}` placeholders. Empty means the default layout. */
  documentTemplate: string;
  /** Set when the form was copied from a photo: the page is the background and each field with a box is placed on it. */
  page?: FormPage;
}

/** A response is "new" until someone has dealt with it, then "done". */
export type SubmissionStatus = "new" | "done";

export interface Submission {
  id: string;
  formId: string;
  submittedBy: string;
  submittedOn: string;
  /** Field id -> text. Checkboxes are "true" or "false". */
  values: Record<string, string>;
  status: SubmissionStatus;
}
