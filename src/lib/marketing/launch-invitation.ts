import { TRIAL_DAYS } from "@/lib/billing/trial";
import { brandedEmail } from "@/lib/mail/layout";

/** AdFlo's business mailing address, shown at the foot of the invitation when set. US law (CAN-SPAM) expects one in promotional email. */
export const POSTAL_ADDRESS_ENV = "MARKETING_POSTAL_ADDRESS";

/** The invitation goes out from the morning of January 15, 2027 (US Eastern), and never after January. */
export const INVITATION_OPENS = Date.parse("2027-01-15T05:00:00Z");
export const INVITATION_CLOSES = Date.parse("2027-02-01T05:00:00Z");

/** The email that tells the launch list AdFlo is open, with the link to start the free trial and the link to leave the list. */
export function launchInvitationEmail(d: { signupUrl: string; unsubscribeLink: string; postalAddress?: string }): { subject: string; text: string; html: string } {
  const open = "AdFlo is open today. You asked to hear from us, so here is your invitation to try it.";
  const what = "AdFlo is the Administrative Operations Platform for contractors and property managers. It keeps your licenses, insurance, documents, equipment and deadlines in one place, alongside your accounting, payroll and project software.";
  const trial = `The free trial is AdFlo Standard and lasts ${TRIAL_DAYS} days. No credit card needed.`;
  const why = "You are receiving this because you joined the AdFlo launch list.";
  const sender = d.postalAddress ? `AdFlo, ${d.postalAddress}` : "AdFlo";
  return {
    subject: "AdFlo is open: start your free trial",
    text: [
      open, "", what, "", trial, "",
      `Start your free trial: ${d.signupUrl}`, "",
      why, `To stop hearing from us, unsubscribe here: ${d.unsubscribeLink}`, "",
      sender,
    ].join("\n"),
    html: brandedEmail({
      preheader: `AdFlo is open. Start your ${TRIAL_DAYS}-day free trial.`,
      headline: "AdFlo is open",
      intro: [open, what],
      panel: [["Free trial", `${TRIAL_DAYS} days`], ["Plan", "AdFlo Standard"], ["Credit card", "Not needed"]],
      buttons: [{ label: "Start your free trial", url: d.signupUrl }],
      fine: [why, `To stop hearing from us, unsubscribe here: ${d.unsubscribeLink}`, sender],
    }),
  };
}
