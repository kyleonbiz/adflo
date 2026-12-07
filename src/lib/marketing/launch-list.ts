export const LAUNCH_ROLES = ["Contractor", "Property manager", "Other"] as const;

export type LaunchListSignup = { email: string; name: string; role: string };
type LaunchListParse = { ok: true; value: LaunchListSignup } | { ok: false; errors: Record<string, string> };

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const oneLine = (v: unknown, max: number) =>
  (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * Checks a launch list sign-up. Only the email is required. The visitor must tick the consent box, so the list
 * only holds people who asked to hear when AdFlo opens.
 */
export function parseLaunchList(raw: unknown): LaunchListParse {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const value: LaunchListSignup = {
    email: oneLine(r.email, 200).toLowerCase(),
    name: oneLine(r.name, 120),
    role: oneLine(r.role, 40),
  };
  const errors: Record<string, string> = {};
  if (!EMAIL.test(value.email)) errors.email = "Enter a valid email address.";
  if (value.role && !(LAUNCH_ROLES as readonly string[]).includes(value.role)) errors.role = "Choose one of the options.";
  if (r.consent !== true && r.consent !== "on") errors.consent = "Tick the box so we can send you the launch email.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function launchListText(s: LaunchListSignup): string {
  return [`Email: ${s.email}`, `Name: ${s.name || "(not given)"}`, `Role: ${s.role || "(not given)"}`, "", "Consent: yes, asked to hear when AdFlo opens."].join("\n");
}
