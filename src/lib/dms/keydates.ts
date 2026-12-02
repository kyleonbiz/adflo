import { labelledDate } from "./bill";

/**
 * The dates a permit, license, certification, warranty, contract or HR document states, found by their labels ("Expires", "Valid
 * through", "Date issued"...). Rule based and cautious: what it cannot find is left null, and it only ever reports dates, so a person
 * checks them before anything is saved. It decides nothing about whether the document is valid, current or compliant.
 */
export interface KeyDates {
  issuedOn: string | null;
  startsOn: string | null;
  expiresOn: string | null;
  renewalOn: string | null;
}

const ISSUED = String.raw`date\s+issued|issue\s+date|issued(?:\s+on)?|original\s+issue(?:\s+date)?`;
const STARTS = String.raw`effective(?:\s+date)?|start\s+date|commencement(?:\s+date)?|purchase\s+date|date\s+of\s+purchase|hire\s+date|date\s+of\s+hire`;
const EXPIRES = String.raw`expiration(?:\s+date)?|expiry(?:\s+date)?|expires(?:\s+on)?|valid\s+(?:through|until|to|thru)|good\s+through|end\s+date|warranty\s+(?:ends|expires)|term\s+ends|void\s+after`;
const RENEWAL = String.raw`renewal(?:\s+date)?|renew\s+by|next\s+renewal|due\s+for\s+renewal`;

/** Null when the text states none of these dates. */
export function extractKeyDates(text: string): KeyDates | null {
  const dates: KeyDates = {
    issuedOn: labelledDate(text, ISSUED), startsOn: labelledDate(text, STARTS),
    expiresOn: labelledDate(text, EXPIRES), renewalOn: labelledDate(text, RENEWAL),
  };
  return Object.values(dates).some(Boolean) ? dates : null;
}
