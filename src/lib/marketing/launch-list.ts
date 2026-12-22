import { brandedEmail } from "@/lib/mail/layout";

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

/** The email a visitor gets straight after signing up. Plain text, no tracking, and it says how to leave the list. */
export function launchListConfirmationText(unsubscribeLink: string | null): string {
  return [
    "Thanks for joining the AdFlo launch list.",
    "",
    "AdFlo opens on January 15, 2027. We will send your free trial invitation that day.",
    "",
    "AdFlo is the Administrative Operations Platform for contractors and property managers. It keeps the paperwork and",
    "administration of your business in one place, alongside your accounting, payroll and project software.",
    "",
    unsubscribeLink ? `To stop hearing from us, unsubscribe here: ${unsubscribeLink}` : "To stop hearing from us, reply to this email and ask us to remove you.",
    "",
    "AdFlo",
  ].join("\n");
}

/** The confirmation in AdFlo's branded layout, like the trial emails, with the plain-text version for mail apps that want it. */
export function launchListConfirmationEmail(unsubscribeLink: string | null): { subject: string; text: string; html: string } {
  const leave = unsubscribeLink ? `To stop hearing from us, unsubscribe here: ${unsubscribeLink}` : "To stop hearing from us, reply to this email and ask us to remove you.";
  return {
    subject: "You're on the AdFlo launch list",
    text: launchListConfirmationText(unsubscribeLink),
    html: brandedEmail({
      preheader: "AdFlo opens on January 15, 2027. Your free trial invitation arrives that day.",
      headline: "You're on the launch list",
      intro: [
        "Thanks for joining the AdFlo launch list.",
        "AdFlo is the Administrative Operations Platform for contractors and property managers. It keeps the paperwork and administration of your business in one place, alongside your accounting, payroll and project software.",
      ],
      panel: [["AdFlo opens", "January 15, 2027"], ["Your invitation", "Sent to this email that day"]],
      fine: [leave],
    }),
  };
}

export function launchListText(s: LaunchListSignup): string {
  return [`Email: ${s.email}`, `Name: ${s.name || "(not given)"}`, `Role: ${s.role || "(not given)"}`, "", "Consent: yes, asked to hear when AdFlo opens."].join("\n");
}
