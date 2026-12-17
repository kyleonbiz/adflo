import type { FormField } from "./types";

const RULES: [RegExp, string][] = [
  [/e-?mail/i, "e.g. jane@email.com"],
  [/phone|mobile|cell/i, "e.g. 555-123-4567"],
  [/address|location/i, "e.g. 123 Main St, Austin, TX"],
  [/company|business name|employer/i, "e.g. Smith Plumbing"],
  [/license (number|no)|permit (number|no)|policy (number|no)/i, "e.g. LIC-12345"],
  [/vehicle|plate/i, "e.g. Ford F-150, ABC-1234"],
  [/project|job( name)?$/i, "e.g. Smith kitchen remodel"],
  [/^unit$/i, "e.g. Apt 4B"],
  [/^time$/i, "e.g. 2:30 PM"],
  [/period/i, "e.g. January 2026"],
  [/(^|\b)(full )?name$|name of|by$|^driver$|^owner$|^attendees$|^relationship$/i, "e.g. Jane Smith"],
  [/what happened|describe|discussion|details/i, "Describe it in a few sentences"],
  [/^notes?$|comments|questions or concerns/i, "Anything worth remembering"],
];

/** A hint of what to type, worked out from the field's label, so every paperwork template and form you build has examples. Empty for fields that need none. */
export function exampleFor(field: Pick<FormField, "label" | "type">): string {
  if (field.type === "email") return "e.g. jane@email.com";
  if (field.type !== "text" && field.type !== "longtext" && field.type !== "number") return "";
  if (field.type === "number") return "";
  const hit = RULES.find(([re]) => re.test(field.label.trim()));
  if (!hit) return "";
  if (field.type === "longtext" && hit[1].startsWith("e.g.") && !/address|location/i.test(field.label)) return "";
  return hit[1];
}
