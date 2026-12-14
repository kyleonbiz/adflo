export const PERSON_STATUSES = [
  { value: "active", label: "Active" },
  { value: "former", label: "Former" },
] as const;
export type PersonStatus = (typeof PERSON_STATUSES)[number]["value"];

export const PERSON_KINDS = [
  { value: "employee", label: "Employee" },
  { value: "contractor", label: "Contractor" },
  { value: "other", label: "Other" },
] as const;
export type PersonKind = (typeof PERSON_KINDS)[number]["value"];

export const RECORD_KINDS = [
  { value: "review", label: "Review" },
  { value: "training", label: "Training" },
  { value: "safety", label: "Safety" },
  { value: "conduct", label: "Conduct" },
  { value: "leave", label: "Time off" },
  { value: "note", label: "Note" },
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number]["value"];

/** One line in a person's file: a review, training, a safety talk or incident, a warning or recognition, time off, or a note. */
export interface PersonRecord {
  id: string;
  /** `YYYY-MM-DD`. */
  on: string;
  kind: RecordKind;
  text: string;
}

/**
 * One person on the team: an employee, crew member or contractor. An administrative record only. Pay, tax and HR details
 * stay in your payroll system. Credentials and certifications are Licenses linked to this person (`License.personId`).
 */
export interface Person {
  id: string;
  name: string;
  /** Job title or trade, such as "Lead electrician". */
  role: string;
  kind: PersonKind;
  status: PersonStatus;
  email: string;
  phone: string;
  /** `YYYY-MM-DD` or null. */
  startedOn: string | null;
  /** `YYYY-MM-DD` or null; set when a person becomes former. */
  endedOn: string | null;
  notes: string;
  createdOn: string;
  /** The personnel file, oldest first. Absent until something is recorded. */
  records?: PersonRecord[];
  /** `YYYY-MM-DD`: when this person's next review is due. Absent or null: none set. */
  nextReviewOn?: string | null;
}
