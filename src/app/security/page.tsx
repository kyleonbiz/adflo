import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ROLE_CAN } from "@/lib/dms/roles";

export const metadata: Metadata = {
  title: "Security",
  description: "How AdFlo protects your records: encrypted connections, access controls, private file storage, activity history, staff access, and how deletion and export work.",
  alternates: { canonical: "/security" },
};

const CONTACT = "support@adflo.pro";
const UPDATED = "November 30, 2026";

const H2 = "mt-10 text-lg font-semibold";
const P = "mt-3 leading-relaxed text-muted-foreground";
const UL = "mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-muted-foreground";

/**
 * Plain, specific statements about how AdFlo protects a business's records. Every statement here describes something the product does
 * today (it is checked against the code and the database rules); anything that depends on our hosting providers is said to be theirs
 * and is offered in writing on request rather than promised here.
 */
export default function SecurityPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand wordmark className="w-28 sm:w-32" />
        <Link href="/" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">Back to AdFlo</Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Security</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: {UPDATED}</p>
        <p className={P}>
          AdFlo holds the administrative records a business depends on: documents, licenses and insurance, vendor files, equipment and
          invoices. This page says plainly how those records are protected, what our own staff can and cannot see, and how deletion and
          export work. It describes what the product does today.
        </p>

        <h2 className={H2}>Encrypted connections</h2>
        <ul className={UL}>
          <li>AdFlo is served over HTTPS only. Browsers are told to keep using HTTPS for AdFlo and its subdomains for two years.</li>
          <li>Pages cannot be embedded in other sites, and browsers are told not to guess file types or send full addresses to other sites.</li>
        </ul>

        <h2 className={H2}>Your workspace is separate from everyone else&rsquo;s</h2>
        <ul className={UL}>
          <li>Access is enforced in the database itself, not only on screen. Every record and document belongs to one workspace, and the database refuses to show it to anyone who is not a member of that workspace.</li>
          <li>You decide who joins. People join by invitation to a specific email address, and the address has to be confirmed before the invitation is accepted.</li>
          <li>When an account is paused or closed, access to its records stops at the database level too.</li>
        </ul>

        <h2 className={H2}>Roles: who can do what</h2>
        <p className={P}>Each person has one role, and the database enforces it. Each level can do everything the one before it can.</p>
        <ul className={UL}>
          {ROLE_CAN.map((r) => (
            <li key={r.role}><strong className="text-foreground">{r.label}{r.role === "viewer" ? "" : " also can"}:</strong> {r.adds.join("; ").replace(/^./, (c) => c.toLowerCase())}.</li>
          ))}
        </ul>

        <h2 className={H2}>Your files</h2>
        <ul className={UL}>
          <li>Documents are kept in private storage. Nothing is public by default, and a file opens only through a link made for you that stops working after a minute.</li>
          <li>If you share a file with someone outside your team, the link expires (within seven days at most) and you can revoke it at any time. Only a scrambled fingerprint of each link is stored, so a link cannot be recovered from our records.</li>
          <li>Uploads are checked by what is inside the file, not only by its name, and each file is limited to 50 MB.</li>
          <li>The private calendar link you can add to Google, Apple or Outlook Calendar is shown once, only a scrambled fingerprint of it is stored, and an owner or administrator can replace it or turn it off at any time.</li>
        </ul>

        <h2 className={H2}>A record of what changed</h2>
        <ul className={UL}>
          <li>The Activity log records who did what and when. Nobody can edit or remove a line once it is written, and the time and the person&rsquo;s name are set by the database, so neither can be faked from the app.</li>
          <li>Things AdFlo does for you automatically, such as a reminder email, are written to the same log under the name &ldquo;AdFlo&rdquo;.</li>
          <li>Automations that send email or create records are off until you switch them on in Settings.</li>
        </ul>

        <h2 className={H2}>What AdFlo staff can see</h2>
        <ul className={UL}>
          <li>Our staff tools are separate from your workspace. They show account details: the company, the plan, seats in use, when someone last signed in, and support requests. They have no screen that reads your records or documents.</li>
          <li>Staff sign-in requires a two-factor code, and what staff change on an account is written to a staff audit log.</li>
          <li>The scheduled jobs you choose to turn on (reminders and similar) read your records on our servers to do the work you asked for, and only for workspaces that switched them on.</li>
          <li>Two-factor sign-in is required for AdFlo staff. It is not yet available for customer accounts.</li>
        </ul>

        <h2 className={H2}>Deleting and exporting your data</h2>
        <ul className={UL}>
          <li>A deleted document goes to Trash first and can be restored. Permanently deleting is limited to administrators and owners.</li>
          <li>The owner can close the workspace at any time under Settings, Data and account. It is kept for 30 days in case you change your mind, and you can cancel the closing during that time. After 30 days a nightly job erases everything in it, including documents and records.</li>
          <li>Owners and administrators can download a complete export of the workspace (records, activity, team and documents) whenever they like. There is no lock-in.</li>
          <li>The Privacy Policy explains what we keep for legal, tax or security reasons and how backups are handled.</li>
        </ul>

        <h2 className={H2}>Hosting and backups</h2>
        <p className={P}>
          AdFlo runs on established hosting providers for its application, database and file storage. Their encryption of stored data,
          backup schedules and certifications are theirs to state, and we do not repeat them here as our own. If you need those details for
          a security review or a contract, email <a href={`mailto:${CONTACT}`} className="underline underline-offset-2">{CONTACT}</a> and we will answer in writing.
        </p>

        <h2 className={H2}>Reporting a problem</h2>
        <p className={P}>
          If you think you have found a security problem, please email <a href={`mailto:${CONTACT}`} className="underline underline-offset-2">{CONTACT}</a> before telling anyone else.
          We will acknowledge it, look into it, and tell you what we find. No system is perfectly secure; if a breach affects you, we will notify you as required by law.
        </p>
      </main>
    </div>
  );
}
