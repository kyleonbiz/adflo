import type { PostKind } from "./calendar";
import { hash } from "./variety";

/** The approved list from the content strategy. Nothing outside it is used. */
export const HASHTAGS = ["#BusinessOperations", "#AdministrativeEfficiency", "#SmallBusiness", "#ContractorBusiness", "#PropertyManagement", "#OfficeProfessionals", "#BusinessOrganization", "#WorkflowManagement", "#BusinessTechnology", "#AdFlo"] as const;
const GENERAL = ["#BusinessOperations", "#AdministrativeEfficiency", "#SmallBusiness", "#BusinessOrganization", "#WorkflowManagement", "#BusinessTechnology"];

/**
 * Three hashtags for a post: one for its audience when it has one, the rest rotated from the general ones by the post's date, and #AdFlo
 * on product, brand and conversion posts. Always three, never the same three twice in a row, and added by the code rather than the model.
 */
export function pickHashtags(key: string, audience: string | null, kind: PostKind): string[] {
  const out: string[] = [];
  if (audience) out.push(audience);
  if (kind !== "problem" && kind !== "tips") out.push("#AdFlo");
  const start = hash(key) % GENERAL.length;
  for (let i = 0; out.length < 3 && i < GENERAL.length; i++) {
    const t = GENERAL[(start + i * 2) % GENERAL.length];
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, 3);
}

/** The audience hashtag a calendar week points to, if any. */
export const audienceTag = (week: number, day: number): string | null =>
  week === 3 ? "#ContractorBusiness" : week === 4 ? "#PropertyManagement" : week === 9 && day === 4 ? "#OfficeProfessionals" : null;

export const stripHashtags = (body: string): string => body.replace(/(^|\s)#[A-Za-z0-9_]+/g, " ").replace(/[ \t]+\n/g, "\n").trim();
