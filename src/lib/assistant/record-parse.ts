import { EQUIPMENT_TYPES } from "@/lib/equipment/types";
import { LICENSE_CATEGORIES } from "@/lib/licenses/types";
import { LEAD, QUESTION, takeDateAfter, tidy } from "./invoice-parse";

/**
 * Reads "start a project called Smith Kitchen Remodel for Smith Residence due Aug 1", "add my contractor license, expires
 * March 3" and "add a truck: 2021 Ford F-150, plate ABC1234, assigned to Mike, service due Aug 1" by fixed rules, with no AI.
 * It finds the fields only. The caller opens the service's own form with them filled in; the owner checks it and presses
 * its save button. When a sentence does not fit cleanly it steps aside for the AI or the blank form. Pure.
 */
export type RecordKind = "projects" | "licenses" | "equipment";
export type RecordParse =
  | { kind: "none" }
  | { kind: RecordKind; fields: Record<string, string>; missing: "name"[] };

const choiceOf = (list: readonly { value: string }[], value: string | undefined) => list.find((c) => c.value === value)?.value;

const VERB = "(?:add|create|make|start|set\\s+up|new|track|log|record|register|save|enter)";
const ART = "(?:(?:a|an|my|our|the)\\s+)?(?:new\\s+)?";
const NAMED = "(?:(?:named|called|titled)\\s+|[:\\-]\\s*)";

const capName = (s: string) => (s === s.toLowerCase() ? s.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s);
const PERSON = "([A-Z][\\w'’.-]*(?:\\s+[A-Z][\\w'’.-]*){0,2})";

/** A name spot that holds a sentence, a pronoun or nothing useful is not a clean name. */
const SENTENCE = /\b(?:and then|also|please|remind|tomorrow|today|because|so that|which|that|who|whose)\b/i;
function cleanName(raw: string, maxWords: number): string | null {
  const name = tidy(raw.replace(/^(?:the|a|an|my|our)\s+/i, ""));
  if (!name || name.length > 120 || !/\p{L}/u.test(name)) return null;
  if (name.split(/\s+/).length > maxWords || SENTENCE.test(name)) return null;
  return name;
}

/** Splits "NAME, rest, rest" at the first comma or semicolon; text before it is the name. */
const firstPart = (s: string) => { const i = s.search(/[,;]/); return i < 0 ? [s, ""] as const : [s.slice(0, i), s.slice(i + 1)] as const; };

// ---------- projects ----------

function parseProject(text: string, today: string): RecordParse {
  let m: RegExpMatchArray | null;
  let body: string;
  if ((m = text.match(new RegExp(`^${VERB}\\s+${ART}project\\b\\s*(.*)$`, "i")))) body = m[1];
  else if ((m = text.match(new RegExp(`^(?:add|create|make|save|set\\s+up)\\s+(.+?)\\s+as\\s+(?:a|an|my)\\s+(?:new\\s+)?project\\b(.*)$`, "i")))) body = `${m[1]} ${m[2]}`;
  else return { kind: "none" };

  let rest = body.replace(/\s+/g, " ").trim();
  if (!rest) return { kind: "none" }; // "new project" alone: the blank form already handles it
  const named = rest.match(new RegExp(`^${NAMED}`, "i"));
  if (named) rest = rest.slice(named[0].length);

  const due = takeDateAfter(rest, today, "due|by|deadline|finish(?:es)?(?:\\s+by)?|complete(?:d)?\\s+by", ["by"]);
  rest = due.rest;

  // "for Smith Residence": the client. With no name before it ("start a project for Smith"), we ask for the name instead of guessing one.
  let client: string | undefined;
  const forClient = rest.match(/(?:^|\s)for\s+([A-Z][^,;]*?)(?=\s*(?:[,;]|$))/);
  if (forClient) { client = tidy(forClient[1]); rest = rest.replace(forClient[0], " "); }
  const clientWord = rest.match(/\bclient\s*[:=]?\s+([A-Z][^,;]*?)(?=\s*(?:[,;]|$))/);
  if (clientWord) { client = tidy(clientWord[1]); rest = rest.replace(clientWord[0], " "); }

  const [head] = firstPart(rest);
  const stripped = head.replace(/^for\s+/i, "");
  const name = /^for\s/i.test(head) ? null : cleanName(stripped, 10);
  if (!name && head.trim() && !/^for\s/i.test(head) && !client && !due.day) return { kind: "none" }; // something is there but it is not a name
  const fields: Record<string, string> = {};
  if (name) fields.name = capName(name);
  if (client) fields.client = client.slice(0, 120);
  if (due.day) fields.dueOn = due.day;
  if (!name && Object.keys(fields).length === 0) return { kind: "none" };
  return { kind: "projects", fields, missing: name ? [] : ["name"] };
}

// ---------- licenses ----------

const LICENSE_NOUN = "(?:licen[sc]es?|permits?|insurance|polic(?:y|ies)|registrations?|certifications?|certificates?|bonds?)";
const LICENSE_CLAUSE = /^(?:\s*$|\s*[,;:.]|\s+(?:expires?|expiring|expiry|expiration|renews?|renewal|due|valid|good|ends?|issued|from|with|named|called|record|for)\b)/i;

function licenseCategory(name: string): string | undefined {
  const n = name.toLowerCase();
  const pick = (v: string) => choiceOf(LICENSE_CATEGORIES, v);
  if (/\binsurance\b/.test(n)) return pick("insurance");
  if (/\bpolic(?:y|ies)\b/.test(n)) return pick("policy");
  if (/\bpermits?\b/.test(n)) return pick("permit");
  if (/\bregistrations?\b/.test(n)) return pick("registration");
  if (/\b(?:certifications?|certificates?)\b/.test(n)) return pick("certification");
  return undefined; // "license" could be business or professional: the owner picks
}

function parseLicense(text: string, today: string): RecordParse {
  const m = text.match(new RegExp(`^${VERB}\\s+${ART}(.*?\\b${LICENSE_NOUN})\\b(.*)$`, "i"));
  if (!m) return { kind: "none" };
  let name = m[1];
  let rest = m[2];
  // The words after the noun must be a clause we understand, not more name ("add insurance agent Pat").
  const named = rest.match(new RegExp(`^\\s*(?:record\\s+)?${NAMED}`, "i"));
  if (named) { name = ""; rest = rest.slice(named[0].length); }
  else if (!LICENSE_CLAUSE.test(rest)) return { kind: "none" };

  rest = rest.replace(/^\s*record\b/i, " ");
  const exp = takeDateAfter(rest, today, "expires?|expiring|expiry|expiration|renews?|renewal(?:\\s+date)?|valid\\s+(?:until|through)|good\\s+through|ends?|due", ["ends", "end", "due", "renewal", "renewal date"]);
  rest = exp.rest;
  let issuer: string | undefined;
  const iss = rest.match(/\b(?:issued\s+by|from|with)\s+([A-Z][^,;]*?)(?=\s*(?:[,;]|$))/);
  if (iss) { issuer = tidy(iss[1]); rest = rest.replace(iss[0], " "); }

  if (!name) { const [head] = firstPart(rest); name = head; }
  const clean = cleanName(name, 8);
  if (!clean) return { kind: "none" };
  if (/^(?:license|licence|permit|insurance|policy|registration|certification|certificate|bond)s?$/i.test(clean) && !named) return { kind: "none" }; // "add a permit" alone: the blank form handles it
  const fields: Record<string, string> = { name: capName(clean) };
  const category = licenseCategory(capName(clean) + (named ? ` ${m[1]}` : ""));
  if (category) fields.category = category;
  if (exp.day) fields.expiresOn = exp.day;
  if (issuer) fields.issuer = issuer.slice(0, 120);
  return { kind: "licenses", fields, missing: [] };
}

// ---------- equipment ----------

const TYPE_WORDS: [RegExp, string][] = [
  [/\b(?:truck|van|vehicle|trailer|pickup|car|suv|bobcat|excavator|forklift)s?\b/i, "vehicle"],
  [/\b(?:hvac|furnace|air\s+conditioner|ac\s+unit|heat\s+pump|boiler)s?\b/i, "hvac"],
  [/\b(?:appliance|fridge|refrigerator|dishwasher|washer|dryer|stove|oven|water\s+heater|microwave)s?\b/i, "appliance"],
  [/\bkeys?\b/i, "key"],
  [/\b(?:tool|drill|saw|ladder|compressor|generator|nailer|grinder|sander|jackhammer|welder|equipment|asset)s?\b/i, "tool"],
];
const EQUIP_NOUN = "(?:equipment|assets?|tools?|vehicles?|trucks?|vans?|trailers?|pickups?|cars?|keys?|appliances?|hvac(?:\\s+units?)?|ac\\s+units?|furnaces?|ladders?|drills?|saws?|compressors?|generators?|forklifts?|excavators?|bobcats?|water\\s+heaters?|fridges?)";
const EQUIP_CLAUSE = /^(?:\s*$|\s*[,;:.]|\s+(?:serial|vin|plate|tag|assigned|given|issued|kept|stored|located|parked|service|serviced|maintenance|warranty|named|called|with|in|at|for)\b)/i;

function parseEquipment(text: string, today: string): RecordParse {
  const m = text.match(new RegExp(`^${VERB}\\s+${ART}(.*?\\b${EQUIP_NOUN})\\b(.*)$`, "i"));
  if (!m) return { kind: "none" };
  const name = m[1];
  let rest = m[2];
  const noun = (name.match(new RegExp(`${EQUIP_NOUN}$`, "i")) ?? [""])[0].toLowerCase();
  const named = rest.match(new RegExp(`^\\s*${NAMED}`, "i"));
  if (named) { rest = rest.slice(named[0].length); }
  else if (!EQUIP_CLAUSE.test(rest)) return { kind: "none" };

  const typeFrom = (s: string) => TYPE_WORDS.find(([re]) => re.test(s))?.[1];
  const type = typeFrom(noun) ?? typeFrom(name);

  const service = takeDateAfter(rest, today, "(?:next\\s+)?(?:service|maintenance)(?:\\s+(?:is\\s+)?(?:due|on|by))?|serviced?\\s+(?:due|on|by)", ["service", "maintenance", "next service"]);
  rest = service.rest;
  const warranty = takeDateAfter(rest, today, "warranty\\s+(?:ends?|ending|expires?|until|through|ends\\s+on|expires\\s+on)", []);
  rest = warranty.rest;

  let identifier: string | undefined;
  const id = rest.match(/\b(?:serial(?:\s+(?:number|no\.?))?|s\/n|vin|plate|license\s+plate|tag|id)\s*(?:#|number|no\.?|:|=)?\s*([A-Za-z0-9][A-Za-z0-9-]{2,})/i);
  if (id) { identifier = id[1]; rest = rest.replace(id[0], " "); }
  let assignedTo: string | undefined;
  const who = rest.match(new RegExp(`\\b(?:assigned\\s+to|given\\s+to|issued\\s+to|with)\\s+${PERSON}`));
  if (who) { assignedTo = who[1]; rest = rest.replace(who[0], " "); }
  let location: string | undefined;
  const loc = rest.match(/\b(?:(?:kept|stored|located|parked)\s+(?:in|at)|location\s*[:=]?)\s+(?:the\s+)?([A-Za-z0-9][^,;]*?)(?=\s*(?:[,;]|$))/i);
  if (loc) { location = tidy(loc[1]); rest = rest.replace(loc[0], " "); }

  const [head] = firstPart(named ? rest : "");
  const candidate = named ? head : name;
  const clean = cleanName(candidate, 8);
  if (!clean) return { kind: "none" };
  // "add a truck" alone: nothing but the noun. The blank form handles that.
  if (!named && new RegExp(`^${EQUIP_NOUN}$`, "i").test(clean)) return { kind: "none" };
  const fields: Record<string, string> = { name: capName(clean) };
  const t = choiceOf(EQUIPMENT_TYPES, type);
  if (t) fields.type = t;
  if (identifier) fields.identifier = identifier.slice(0, 80);
  if (location) fields.location = location.slice(0, 80);
  if (assignedTo) fields.assignedTo = assignedTo.slice(0, 80);
  if (service.day) fields.nextServiceOn = service.day;
  if (warranty.day) fields.warrantyEndsOn = warranty.day;
  return { kind: "equipment", fields, missing: [] };
}

export function parseRecordRequest(input: string, today: string): RecordParse {
  const original = input.trim();
  if (!original || original.endsWith("?")) return { kind: "none" };
  const text = original.replace(LEAD, "");
  if (QUESTION.test(text)) return { kind: "none" };
  // A message about people, vendors or invoices belongs to the other rules.
  if (/\b(?:as\s+(?:a|an)\s+(?:contact|lead|customer|client|partner|vendor|supplier|subcontractor)|invoice)\b/i.test(text)) return { kind: "none" };

  const project = parseProject(text, today);
  if (project.kind !== "none") return project;
  const license = parseLicense(text, today);
  if (license.kind !== "none") return license;
  return parseEquipment(text, today);
}
