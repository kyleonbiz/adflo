import type { Turn } from "./engine";
import { buildDraft } from "./guardrails";
import { parseRecordRequest, type RecordKind } from "./record-parse";

const BLANK: Record<RecordKind, string> = { projects: "/app/projects?new=1", licenses: "/app/licenses?new=1", equipment: "/app/equipment?new=1" };

/**
 * Answers "add a truck: 2021 Ford F-150, plate ABC1234, assigned to Mike" and its project and license cousins without any AI.
 * These three services have no Approve card: Addy opens the service's own form with your details already in, you check
 * it and press its save button, so nothing is saved until you do. This is exactly what the AI does for them too. Returns
 * null when the message is not a clear request, so the other rules (or the AI) take it.
 */
export function recordRuleTurn(message: string, today: string): Turn | null {
  const parsed = parseRecordRequest(message, today);
  if (parsed.kind === "none") return null;
  const built = buildDraft(parsed.kind, parsed.fields);
  if (!built.ok) return { role: "assistant", text: `I could not prepare that one: ${built.error}`, links: [{ label: "Open the blank form", href: BLANK[parsed.kind] }] };
  const noun = built.service.noun; // "a new project", "a new license record", "a new equipment record"
  const links = [{ label: `Review ${noun}`, href: built.href }];
  if (parsed.missing.length) {
    return { role: "assistant", text: `What should it be called? Type the whole request again with a name, or open the form and fill in the rest yourself.`, links };
  }
  return { role: "assistant", text: `I opened ${noun} with your details in. Check it and press save. Nothing is saved until you do.`, links };
}
