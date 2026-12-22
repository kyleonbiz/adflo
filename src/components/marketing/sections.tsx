import Image from "next/image";
import Link from "next/link";
import {
  BadgeCheck, BarChart3, CalendarDays, Check, FileSignature, FolderKanban, Receipt, Store, Users, Layers, Eye, MessageCircle,
  AlertTriangle, Inbox, HardHat, Briefcase, Package, ReceiptText, Wrench, History, Download, Lock, ShieldCheck, UserCog,
} from "lucide-react";
import { AdminFlow } from "@/components/marketing/admin-flow";
import { LiveDemo } from "@/components/marketing/live-demo";
import { AddyDemo } from "@/components/marketing/addy-demo";
import { UseCaseStories } from "@/components/marketing/use-case-stories";
import { TrackedLink } from "@/components/marketing/tracked-link";
import { QuoteStrip } from "@/components/marketing/quote-strip";
import { CtaBand } from "@/components/marketing/cta-band";
import { EditionCompare } from "@/components/marketing/edition-compare";
import { CTA_HREF, CTA_LABEL, LAUNCH_DATE_LABEL } from "@/lib/marketing/launch";
import { ProductTour } from "@/components/marketing/product-tour";
import { DemoRequestForm } from "@/components/marketing/demo-request-form";
import { PRICE_CENTS, SEAT_CENTS, STANDARD_PRICE_CENTS, TIERS } from "@/lib/control/tiers";
import { TRIAL_DAYS } from "@/lib/billing/trial";

/** On a phone a row of cards you swipe through, one card peeking at the edge; from `sm` up, the usual grid. */
const swipe = "-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:pb-0";
const swipeItem = "w-[78%] shrink-0 snap-center sm:w-auto sm:shrink";
const container = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const card = "rounded-2xl border border-foreground/10 bg-white p-6 transition-colors duration-150 hover:border-foreground/20";
const eyebrow = "mx-auto block w-fit text-sm font-medium text-primary"
const eyebrowLeft = "block w-fit text-sm font-medium text-primary"
const primaryBtn = "bg-primary text-white shadow-sm transition-colors hover:bg-[#1757c2]";
const h2 = "mt-3 text-center text-3xl font-semibold leading-tight tracking-normal text-foreground sm:text-5xl sm:leading-tight";
const h2Left = h2.replace("text-center", "text-left");

const USE_CASES: { title: string; tag: string; items: string[]; photo: { src: string; alt: string; w: number; h: number; pos: string } }[] = [
  { title: "Contractors", tag: "Our focus", items: ["Contractor license and renewal tracking", "Insurance certificates and expiry alerts", "Subcontractor and vendor files", "Tools, vehicles and equipment records", "Receipts, expenses and supplies on hand", "Invoices and project tasks"], photo: { src: "/platform/contractors.png", alt: "A smiling contractor beside a work van and a Contractors panel", w: 817, h: 304, pos: "35% top" } },
  { title: "Property managers", tag: "Now open", items: ["Vendor contracts and renewals", "Appliance, HVAC and key tracking", "Move-in inspections, notices and forms", "Inspection and maintenance reminders", "Expenses, receipts and supplies", "Invoices, tasks and reporting"], photo: { src: "/platform/property-manager.png", alt: "A property manager in front of an apartment building beside a Property Manager panel", w: 841, h: 304, pos: "50% top" } },
];

const CORE_AREAS = [
  { icon: BadgeCheck, name: "Compliance & Permits", text: "Licenses, permits, insurance records and renewal dates, organized and tracked with reminders. AdFlo does not certify or guarantee regulatory compliance." },
  { icon: Layers, name: "Asset Management", text: "Individual tools, vehicles, equipment, keys, locations and ownership, each with its own record." },
  { icon: Users, name: "Workforce & Credentials", text: "Employee records, certifications and credential expiration dates in one place." },
  { icon: FolderKanban, name: "E-Files", text: "Your digital business documents and records, stored centrally and easy to find." },
];

const PROBLEMS = [
  "Licenses, insurance certificates and permits kept in separate folders and inboxes",
  "Renewal dates that live in one person’s head or personal calendar",
  "Tools, vehicles and keys with no record of who has them",
  "Employee certifications nobody checks until they expire",
  "Invoices and documents that take a search through email to find",
];

/** Capabilities with a `photo` lead the grid as image cards; the rest follow as compact cards. `pos` keeps each photo's label in view when it is cropped to the card. */
const CAPABILITIES: { icon: typeof Layers; name: string; best: string; time: string; photo?: { src: string; alt: string; w: number; h: number; pos: string; wide?: boolean } }[] = [
  { icon: Layers, name: "E-Files & records", best: "Finding any contract, certificate or file in seconds.",
    time: "Search instead of digging through folders and inboxes.",
    photo: { src: "/platform/e-files.png", alt: "A contractor reviewing paperwork beside an E-Files panel listing contracts, permits and records", w: 540, h: 467, pos: "center top" } },
  { icon: Inbox, name: "Inbox", best: "Keeping the documents people email you with the records they belong to.",
    time: "Send or forward them to your AdFlo address, then file the attachments straight into your records.",
    photo: { src: "/platform/inbox.png", alt: "A team member at a desk beside an Inbox panel showing new messages and updates", w: 536, h: 467, pos: "center top" } },
  { icon: Receipt, name: "Invoices", best: "Organizing the invoices you send and receive, with their due dates.",
    time: "Administrative tracking only. It is not bookkeeping or accounting software.",
    photo: { src: "/platform/invoices.png", alt: "Three colleagues reviewing an invoice on a laptop", w: 846, h: 458, pos: "70% top" } },
  { icon: BadgeCheck, name: "Licenses & Renewals", best: "Keeping licenses, permits and insurance records with their renewal dates.",
    time: "Expiry dates kept in one place, with reminders. You remain responsible for completing renewals.",
    photo: { src: "/platform/compliance.png", alt: "A contractor at a laptop beside a panel listing licenses, renewals and deadlines", w: 812, h: 458, pos: "100% top" } },
  { icon: BarChart3, name: "Reporting", best: "Answering “how are we doing?” without building a report.",
    time: "A report for every service, including equipment, expenses and supplies, plus scheduled reports.",
    photo: { src: "/platform/reporting.png", alt: "A team member reviewing charts on a monitor under a Reporting label", w: 564, h: 467, pos: "100% top" } },
  { icon: Store, name: "Vendors", best: "Keeping suppliers, terms and contracts under control.",
    time: "Payment terms and tax-form checks in one profile.",
    photo: { src: "/platform/vendors.png", alt: "Three colleagues reviewing a supplier contract beside a Vendors panel", w: 817, h: 267, pos: "100% top", wide: true } },
  { icon: Wrench, name: "Equipment & assets", best: "Knowing who has which tool, truck or key, and when each is due for service.",
    time: "Service, inspection and warranty dates with reminders, and a history for every item.",
    photo: { src: "/platform/equipment.png", alt: "A contractor handing truck keys to a colleague beside an Equipment panel", w: 817, h: 330, pos: "100% top", wide: true } },
  { icon: ReceiptText, name: "Expenses", best: "Keeping every receipt with the expense it belongs to.",
    time: "See missing receipts and money still owed to staff. Administrative tracking only, not bookkeeping or accounting software.",
    photo: { src: "/platform/expenses.png", alt: "A crew member photographing a receipt beside an Expenses panel", w: 841, h: 330, pos: "55% top", wide: true } },
  { icon: Package, name: "Inventory", best: "Knowing what is running low before a job stops.",
    time: "A reorder list grouped by supplier, kept apart from the individual tools and vehicles in Equipment." },
  { icon: FolderKanban, name: "Projects & tasks", best: "Keeping administrative to-dos with clear owners and deadlines.",
    time: "Recurring tasks and Remind me on every task." },
  { icon: FileSignature, name: "Forms & signing", best: "Collecting paperwork and signatures without the back-and-forth.",
    time: "Ready-made forms replace printing, scanning and emailing.",
    photo: { src: "/platform/forms.png", alt: "A customer signing a form on a tablet beside a Forms panel", w: 841, h: 269, pos: "100% top", wide: true } },
  { icon: Users, name: "Contacts", best: "Having every person and vendor one click away.",
    time: "Drop a contact straight into any form." },
  { icon: CalendarDays, name: "Calendar", best: "Seeing what is coming up before it is urgent.",
    time: "Due dates, expiries and reminders on one month grid." },
];

const ADDY_DOES = [
  { icon: MessageCircle, title: "Answers your questions", text: "Ask how something works or what is left to do. Addy will not set up your account for you." },
  { icon: Receipt, title: "Creates invoices", text: "“Invoice Acme $1,200 due Friday.” Addy fills it in, you review it and approve." },
  { icon: FolderKanban, title: "Prepares records for review", text: "Contacts, vendors, projects, licenses and equipment: Addy opens the form with your details already in. You check it and press save." },
  { icon: CalendarDays, title: "Keeps your to-dos and reminders", text: "“Add call the accountant to my to-do list.” “Remind me to renew the permit in 3 days.” It lands on your list and calendar." },
  { icon: BarChart3, title: "Runs your reports", text: "“How are we doing?” Addy runs the report, explains the numbers and exports them to CSV or Excel." },
  { icon: Store, title: "Finds things in your records and files", text: "“What expires this month?” “Who owes us money?” “Who has the Ford truck?” “Find the insurance document for this vehicle.” Addy looks it up, and can read an insurance certificate or an invoice for you to review. She reads names, dates, statuses and amounts, never contact details or notes. She organizes what needs attention; she does not decide that you are compliant." },
];

const STANDARD_INCLUDES = [
  "Compliance tracking and renewal reminders",
  "Invoices and expense administration",
  "E-Files and document organization",
  "Inbox and administrative records",
  "Equipment and asset tracking",
  "Vendors, contacts and forms",
  "Administrative workflows and tasks",
  "Reporting, dashboards and activity history",
];

const AI_INCLUDES = [
  "Everything in AdFlo Standard",
  "Addy, the built-in assistant",
  "Supported AI-assisted document processing, including OCR of photos and scans",
  "AI-assisted administrative task support",
  "AI-assisted reporting and natural-language interaction",
  "Priority support",
];

const ADDY_NEVER = ["Delete anything", "Approve or pay", "Send or sign for you", "Finalize anything without your say-so"];

const HOW = [
  { n: "1", title: "Start your free trial", text: `Create an account and add your own records to a workspace of your own for ${TRIAL_DAYS} days. No credit card needed. The trial is AdFlo Standard, so it does not include Addy. Setup takes a few minutes.` },
  { n: "2", title: "Subscribe when you are ready", text: "When the trial ends your records stay readable but cannot be changed until you subscribe. Subscribing keeps everything you added. Or close the account instead." },
  { n: "3", title: "Choose your industry", text: "Guided setup asks what you do and which services you use, then sets up templates and reminders." },
  { n: "4", title: "Add your records", text: "Upload documents and photos of licenses and certificates, or add vendors, invoices, equipment and employee credentials. Start with as much or as little as you like and build it up over time." },
  { n: "5", title: "Bring in your team", text: "Invite teammates by email and give each a role. Everyone works from the same records, and renewal dates appear on the Dashboard, the calendar and in reminder emails." },
];

/** Two kinds of people, one product. Office professionals are an added audience, not a separate edition; list only what ships today. */
const AUDIENCE_GROUPS = [
  { icon: HardHat, name: "Field and trade professionals", who: "Contractors, skilled trades, property managers and service businesses.", items: ["Licenses, permits and insurance with renewal reminders", "Who has which tool, vehicle or key", "Photograph a receipt and keep it with its expense", "A reorder list for supplies running low"] },
  { icon: Briefcase, name: "Office professionals", who: "Office managers, administrative professionals, operations coordinators and business support teams.", items: ["File emailed documents from the Inbox into records", "Recurring tasks and reminders with clear owners", "Ready-made forms and signatures without printing", "Scheduled reports, vendors and contacts in one place"] },
];

const TRUST = [
  { icon: Lock, title: "Separate workspaces", text: "Every record belongs to one workspace, and the database itself refuses to show it to anyone outside it." },
  { icon: UserCog, title: "Roles and permissions", text: "Invite your team and give each person a role: Read-only, Employee, Administrator or Owner. Only owners can close the workspace." },
  { icon: History, title: "A log nobody can edit", text: "The Activity log shows who did what and when. Once a line is written, nobody can change or remove it." },
  { icon: ShieldCheck, title: "Private files", text: "Documents are kept in private storage. Shared links expire and can be revoked at any time." },
  { icon: Eye, title: "You approve what Addy prepares", text: "Drafts open for review. Nothing is saved, sent or signed without you." },
  { icon: Download, title: "Your data stays yours", text: "Administrators and owners can export the whole workspace at any time. AdFlo staff see account details, not your records or documents." },
];

/** Set NEXT_PUBLIC_WALKTHROUGH_VIDEO_URL to the 60 to 90 second walkthrough (mp4 or webm) and the section appears; unset, it stays hidden. */
const WALKTHROUGH_VIDEO_URL = process.env.NEXT_PUBLIC_WALKTHROUGH_VIDEO_URL;

const DIFFERENT = [
  { title: "Works alongside your software", text: "AdFlo sits next to your accounting, payroll and construction or property management software. It does not replace them." },
  { title: "Handles the paperwork they do not", text: "Documents, licenses and renewals, vendors, forms and signing, invoices, receipts and expenses, supplies and equipment records, kept in one place." },
  { title: "Not a CRM, ERP or accounting tool", text: "It does not run job scheduling, bookkeeping or accounting. AdFlo helps you stay organized and aware of important dates. You remain responsible for verifying requirements and completing renewals." },
];

const FAQS = [
  { q: "Who is AdFlo for?", a: "Contractors and skilled trades are our main focus, and property managers can sign up too. Within those businesses it is for owners and for the office managers, administrators and coordinators who handle the paperwork. AdFlo also suits other businesses that carry a lot of paperwork." },
  { q: "Does it work for property managers?", a: "Yes. Choose Real estate in setup and AdFlo loads templates for your property management license, rental registrations, fire and elevator inspections, liability and fidelity insurance, maintenance requests and unit inspections. Track vendor insurance certificates, keys and equipment, and run unit turnovers and annual inspections as projects. It does not collect rent or manage leases or tenants; keep using your property management software for that." },
  { q: "What does it help me organize?", a: "Licenses, permits and insurance with their renewal dates; equipment and assets such as tools, vehicles and keys; employee records and credentials; and business documents and records. It also covers vendors, forms and signing, invoices, expenses and receipts, and the supplies you keep on hand." },
  { q: "Does it replace my accounting or project software?", a: "No. AdFlo is the administrative layer alongside your accounting, payroll and construction or property management software. Invoices and expenses are organized for administration, not bookkeeping." },
  { q: "How does the trial lead to a subscription?", a: `Sign up and add your records to your own workspace for ${TRIAL_DAYS} days, with no credit card. The trial is AdFlo Standard and does not include Addy. When the trial ends the records are read-only until you subscribe, and subscribing keeps them. You can also close the account.` },
  { q: "What does it cost?", a: `AdFlo Standard is $${STANDARD_PRICE_CENTS / 100} a month and AdFlo AI is $${PRICE_CENTS / 100} a month, or $${TIERS[1].limits.annualCents / 100} and $${TIERS[0].limits.annualCents / 100} a year. Your seat is included; each additional teammate is $${SEAT_CENTS / 100} a month on either edition. Standard is the complete platform without Addy; AI adds Addy and AI-assisted workflows.` },
  { q: "How do I bring in my existing records?", a: "Upload documents and photos of licenses and certificates, or add vendors, invoices, expenses, supplies and equipment directly. Guided setup picks templates and reminders for your industry." },
  { q: "Can I keep several properties or clients separate?", a: "Yes. Put the property's name in each record, such as a license, inspection, key or project, and search finds everything for that building. There is no per-property fee." },
  { q: "Can my team use it?", a: "Yes. Invite teammates by email and give each a role: Read-only, Employee, Administrator or Owner." },
  { q: "Do you guarantee compliance?", a: "No. AdFlo helps you organize records and renewal dates. You remain responsible for verifying requirements and completing renewals." },
  { q: "Can I talk to someone first?", a: "Yes, if you run several locations or a larger team. Use the contact form below. For everyone else, the trial and walkthrough are self-serve." },
];

/** The longer marketing story that sits under the hero and demo workspace on the landing page. */
export function LandingSections() {
  return (
    <div className="text-foreground">
      <ul className={`${container} grid gap-x-6 gap-y-3 pt-8 text-sm text-foreground/80 sm:grid-cols-2 lg:grid-cols-4`} aria-label="Built with control and security in mind">
        {[[Lock, "A separate workspace for every business"], [UserCog, "Roles and permissions for your team"], [History, "An activity log nobody can edit"], [Download, "Export your records any time"]].map(([Icon, label]) => {
          const I = Icon as typeof Lock;
          return <li key={label as string} className="flex items-center justify-center gap-2 sm:justify-start"><I className="size-4 shrink-0 text-primary" aria-hidden="true" />{label as string}</li>;
        })}
      </ul>

      <section id="platform" className={`${container} scroll-mt-4 pb-14 pt-10 sm:pb-20 sm:pt-12`} aria-labelledby="problem-title">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
          <div>
            <p className={eyebrowLeft}>The problem</p>
            <h2 id="problem-title" className={h2Left}>A business has more to keep track of than the work it performs.</h2>
            <ul className="mt-6 space-y-3 text-foreground/80">
              {PROBLEMS.map((p) => (
                <li key={p} className="flex gap-3"><AlertTriangle className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />{p}</li>
              ))}
            </ul>
          </div>
          <div className={`${card} bg-muted p-7`}>
            <p className={eyebrowLeft}>The answer</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight">One place for the records, with reminders ahead of renewal dates.</h3>
            <p className="mt-3 text-foreground/80">
              AdFlo keeps your records, documents and deadlines in one place. Recurring chores repeat on their own, and anything
              about to expire or fall behind shows up on the Dashboard and in the bell.
            </p>
          </div>
        </div>
      </section>

      <section id="core-areas" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="core-title">
        <p className={eyebrow}>Four core areas</p>
        <h2 id="core-title" className={h2}>What the platform organizes</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CORE_AREAS.map(({ icon: Icon, name, text }) => (
            <li key={name} className={`${card} shadow-none hover:shadow-none`}>
              <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
              <h3 className="mt-3 font-semibold">{name}</h3>
              <p className="mt-1 text-sm text-foreground/75">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <CtaBand
        title="Every renewal in one place, before it is due."
        text="Licenses, insurance, equipment and documents, with reminders that arrive ahead of the deadline."
        secondary={{ label: "Watch the 30-second demo", href: "#live-demo" }}
      />

      <AdminFlow />

      <UseCaseStories />

      <ProductTour />

      <LiveDemo />

      {WALKTHROUGH_VIDEO_URL ? (
        <section id="walkthrough" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="walkthrough-title">
          <p className={eyebrow}>Quick walkthrough</p>
          <h2 id="walkthrough-title" className={h2}>AdFlo in about a minute</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">A short tour of the main modules, with sample data.</p>
          <video controls preload="metadata" playsInline poster="/screenshots/dashboard.png" className="mt-8 w-full max-w-4xl rounded-lg border shadow-sm" aria-label="AdFlo product walkthrough video">
            <source src={WALKTHROUGH_VIDEO_URL} />
          </video>
        </section>
      ) : null}

      <section className={`${container} pb-14 sm:pb-20`} aria-labelledby="capabilities-title">
        <p className={eyebrow}>Platform</p>
        <h2 id="capabilities-title" className={h2}>What AdFlo keeps track of for you</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">Every part of the app works from the same records, so the Dashboard, the bell and Reporting always agree.</p>
        <ul tabIndex={0} aria-label="Platform capabilities with photos, swipe to see more" className={`mt-8 ${swipe} sm:grid-cols-2 lg:grid-cols-6`}>
          {CAPABILITIES.filter((c) => c.photo).map(({ icon: Icon, name, best, time, photo }, k) => (
            <li key={name} className={`${card} ${swipeItem} flex flex-col overflow-hidden !p-0 ${k < 3 ? "lg:col-span-2" : "lg:col-span-3"}`}>
              {photo && <Image src={photo.src} alt={photo.alt} width={photo.w} height={photo.h} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 78vw" className={`w-full object-cover ${photo.wide ? "aspect-[11/5]" : "aspect-[16/10]"}`} style={{ objectPosition: photo.pos }} />}
              <div className="p-6">
                <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                <h3 className="mt-3 font-semibold">{name}</h3>
                <p className="mt-1 text-sm text-foreground/85">{best}</p>
                <p className="mt-3 border-t border-brand-blue/10 pt-3 text-sm text-muted-foreground">{time}</p>
              </div>
            </li>
          ))}
        </ul>
        <ul tabIndex={0} aria-label="More platform capabilities, swipe to see more" className={`mt-4 ${swipe} sm:grid-cols-2 lg:grid-cols-4`}>
          {CAPABILITIES.filter((c) => !c.photo).map(({ icon: Icon, name, best, time }) => (
            <li key={name} className={`${card} ${swipeItem}`}>
              <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
              <h3 className="mt-3 font-semibold">{name}</h3>
              <p className="mt-1 text-sm text-foreground/85">{best}</p>
              <p className="mt-3 border-t border-brand-blue/10 pt-3 text-sm text-muted-foreground">{time}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="addy" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="addy-title">
        <p className={eyebrow}>Optional assistant</p>
        <h2 id="addy-title" className={`${h2} mx-auto max-w-3xl`}>Meet Addy, the optional built-in assistant.</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">AdFlo organizes your business administration. Addy helps cut down the work of managing it: ask in plain language, and every important step stays in your hands. Addy comes with AdFlo AI and is not part of the free trial.</p>
        <AddyDemo />
        <ul tabIndex={0} aria-label="What Addy does, swipe to see more" className={`mt-8 ${swipe} sm:grid-cols-2 lg:grid-cols-3`}>
          {ADDY_DOES.map(({ icon: Icon, title, text }) => (
            <li key={title} className={`${card} ${swipeItem}`}>
              <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
          <li className={`${card} ${swipeItem} bg-muted sm:col-span-2 lg:col-span-3`}>
            <span className="flex size-10 items-center justify-center text-primary"><Eye className="size-5" aria-hidden="true" /></span>
            <h3 className="mt-3 font-semibold">You stay in control</h3>
            <p className="mt-1 text-sm text-muted-foreground">Addy will never:</p>
            <ul className="mt-2 grid gap-1 text-sm text-foreground/80 sm:grid-cols-2 lg:grid-cols-4">
              {ADDY_NEVER.map((n) => <li key={n} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{n}</li>)}
            </ul>
          </li>
        </ul>
      </section>

      <CtaBand
        title="Ask Addy. Approve in one click."
        text="Addy prepares the invoice or the record. You review it and decide. Addy is part of AdFlo AI."
        secondary={{ label: "Compare editions", href: "#pricing" }}
      />

      <section id="how-it-works" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="how-title">
        <p className={eyebrow}>How it works</p>
        <h2 id="how-title" className={h2}>From sign-up to organized: what to expect</h2>
        <figure className="mx-auto mt-8 max-w-4xl overflow-hidden rounded-xl border bg-white p-2.5 shadow-sm sm:p-4">
          <Image src="/guide/guided-setup.jpg" alt="AdFlo guided setup, with sample data: choose your industry and the services you use" width={1440} height={900} sizes="(min-width: 896px) 860px, 100vw" className="w-full rounded-lg" />
          <figcaption className="px-1 pt-3 text-sm text-foreground/80"><span className="font-semibold text-foreground">Guided setup.</span> Pick your industry and the services you use, and AdFlo loads the templates and reminders for you.</figcaption>
        </figure>
        <ol className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {HOW.map((s) => (
            <li key={s.n} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/40 text-sm font-semibold text-primary">{s.n}</span>
              <div><h3 className="font-semibold">{s.title}</h3><p className="mt-1 text-sm text-muted-foreground">{s.text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section id="different" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="different-title">
        <p className={eyebrow}>What makes AdFlo different</p>
        <h2 id="different-title" className={`${h2} mx-auto max-w-3xl`}>An administrative layer, not another system to replace</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {DIFFERENT.map((d) => (
            <li key={d.title} className={card}>
              <h3 className="font-semibold">{d.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="solutions" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="who-title">
        <p className={eyebrow}>Who it’s for</p>
        <h2 id="who-title" className={`${h2} mx-auto max-w-3xl`}>Built for the people who keep business moving.</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">For the people managing work in the field and in the office. Contractors and skilled trades are our main focus, and AdFlo is not limited to one trade or industry.</p>
        <ul className="mt-8 grid gap-4 md:grid-cols-2" aria-label="Who AdFlo is for">
          {AUDIENCE_GROUPS.map(({ icon: Icon, name, who, items }) => (
            <li key={name} className={card}>
              <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
              <h3 className="mt-3 text-lg font-semibold">{name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{who}</p>
              <ul className="mt-4 grid gap-2 text-sm text-foreground/85">
                {items.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{i}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-center font-semibold">Ready-made starting points by line of work</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {USE_CASES.map((u) => (
            <div key={u.title} className={`${card} overflow-hidden`}>
              <Image src={u.photo.src} alt={u.photo.alt} width={u.photo.w} height={u.photo.h} sizes="(min-width: 768px) 50vw, 100vw" className="-mx-6 -mt-6 mb-5 aspect-[2.7/1] w-[calc(100%+3rem)] max-w-none object-cover" />
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">{u.title}</h3>
                <span className="rounded-md border px-2 py-0.5 text-xs font-medium text-muted-foreground">{u.tag}</span>
              </div>
              <ul className="mt-3 grid gap-2 text-sm text-foreground/85 sm:grid-cols-2">
                {u.items.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{i}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <QuoteStrip />

      <section id="trust" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="trust-title">
        <p className={eyebrow}>Security and control</p>
        <h2 id="trust-title" className={h2}>Clear controls over who sees and changes your records</h2>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">What the product does today, stated plainly.</p>
        <ul tabIndex={0} aria-label="Security and control, swipe to see more" className={`mt-8 ${swipe} sm:grid-cols-2 lg:grid-cols-3`}>
          {TRUST.map(({ icon: Icon, title, text }) => (
            <li key={title} className={`${card} ${swipeItem}`}>
              <span className="flex size-10 items-center justify-center text-primary"><Icon className="size-5" aria-hidden="true" /></span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-sm"><Link href="/security" className="font-medium text-primary underline-offset-2 hover:underline">Read how AdFlo protects your records</Link></p>
      </section>

      <CtaBand
        title="Running several crews, locations or a large portfolio?"
        text="Talk to our team about a package built around how you operate."
        event="cta_sales"
        primary={{ label: "Talk to sales", href: "#demo-form" }}
        secondary={{ label: CTA_LABEL, href: CTA_HREF }}
        note={null}
      />

      <section id="pricing" className="scroll-mt-4 border-y border-brand-blue/10 bg-white/40" aria-labelledby="pricing-title">
        <div className={`${container} py-14 sm:py-20`}>
          <p className={eyebrow}>Pricing</p>
          <h2 id="pricing-title" className={h2}>Two editions. One platform.</h2>
          <p className="mx-auto mt-3 max-w-3xl text-center text-foreground/80">AdFlo Standard is the complete administrative platform. AdFlo AI adds Addy, the built-in assistant. You pay for seats, not for jobs, properties or units, so adding a building or a client does not change the price.</p>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className={`${card} flex flex-col`}>
              <p className="text-sm font-medium text-muted-foreground">AdFlo Standard</p>
              <p className="mt-2 text-5xl font-semibold tracking-tight text-foreground">${STANDARD_PRICE_CENTS / 100} <span className="text-lg font-normal text-muted-foreground">a month</span></p>
              <p className="mt-2 text-sm font-medium text-foreground">Includes your seat. Add teammates for ${SEAT_CENTS / 100} a month each.</p>
              <p className="mt-1 text-sm text-foreground/80">Or ${TIERS[1].limits.annualCents / 100} a year, two months free. A team of 5 pays ${(STANDARD_PRICE_CENTS + 4 * SEAT_CENTS) / 100} a month.</p>
              <ul className="mb-6 mt-4 space-y-2 text-sm text-foreground/85" aria-label="What AdFlo Standard includes">
                {STANDARD_INCLUDES.map((v) => <li key={v} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{v}</li>)}
              </ul>
              <div className="mt-auto"><TrackedLink event="cta_pricing_standard" href={CTA_HREF} className={`block rounded-[10px] px-6 py-3 text-center ${primaryBtn}`}>{CTA_LABEL}</TrackedLink><p className="mt-2 text-center text-xs text-muted-foreground">Free for {TRIAL_DAYS} days. Opens {LAUNCH_DATE_LABEL}.</p></div>
            </div>
            <div className={`${card} relative flex flex-col`}>
              <span className="absolute right-5 top-5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Recommended</span>
              <p className="text-sm font-medium text-muted-foreground">AdFlo AI</p>
              <p className="mt-2 text-5xl font-semibold tracking-tight text-foreground">${PRICE_CENTS / 100} <span className="text-lg font-normal text-muted-foreground">a month</span></p>
              <p className="mt-2 text-sm font-medium text-foreground">Includes your seat. Add teammates for ${SEAT_CENTS / 100} a month each.</p>
              <p className="mt-1 text-sm text-foreground/80">Or ${TIERS[0].limits.annualCents / 100} a year, two months free. A team of 5 pays ${(PRICE_CENTS + 4 * SEAT_CENTS) / 100} a month.</p>
              <ul className="mb-6 mt-4 space-y-2 text-sm text-foreground/85" aria-label="What AdFlo AI includes">
                {AI_INCLUDES.map((v) => <li key={v} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />{v}</li>)}
              </ul>
              <div className="mt-auto"><TrackedLink event="cta_pricing_ai" href={CTA_HREF} className={`block rounded-[10px] px-6 py-3 text-center ${primaryBtn}`}>{CTA_LABEL}</TrackedLink><p className="mt-2 text-center text-xs text-muted-foreground">Free for {TRIAL_DAYS} days. Opens {LAUNCH_DATE_LABEL}.</p></div>
            </div>
          </div>
          <EditionCompare />
          <p className="mt-4 text-center text-sm text-muted-foreground">The 14-day free trial is AdFlo Standard, so it does not include Addy. Subscribe to AdFlo AI to add Addy.</p>
          <div id="custom-package" className={`${card} mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
            <div>
              <h3 className="text-lg font-semibold">Custom package</h3>
              <p className="mt-1 max-w-2xl text-sm text-foreground/80">Larger teams, several locations, large property portfolios or special requirements. Tell us what you need and we will quote a package for your business.</p>
            </div>
            <TrackedLink event="cta_sales" href="#demo-form" className="shrink-0 rounded-lg border border-brand-blue/30 bg-white/80 px-5 py-3 text-center font-medium text-foreground transition hover:bg-white">Request a custom quote</TrackedLink>
          </div>
          <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-muted-foreground">
            AdFlo is not a CRM, not an ERP, and not accounting, bookkeeping or payroll software. It is the administrative layer that sits alongside your accounting, payroll and construction or property management software. It does not replace them, so it does not price like them.
          </p>
        </div>
      </section>

      <section id="faq" className={`${container} scroll-mt-4 py-14 sm:py-20`} aria-labelledby="faq-title">
        <p className={eyebrow}>Resources</p>
        <h2 id="faq-title" className={h2}>Frequently asked questions</h2>
        <div className="mt-8 grid gap-3 lg:grid-cols-2">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-xl border bg-white shadow-sm transition-colors duration-150 hover:border-brand-blue/40">
              <summary className="flex min-h-12 cursor-pointer items-center px-5 py-3 font-semibold">{f.q}</summary>
              <p className="px-5 pb-4 text-sm text-foreground/80">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="demo" className={`${container} scroll-mt-4 pb-14 sm:pb-20`} aria-labelledby="cta-title">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 id="cta-title" className={h2Left}>Try it with your own records.</h2>
            <p className="mt-3 text-foreground/80">
              Start a free trial and add your licenses, permits, insurance, workforce credentials and equipment records. AdFlo organizes them, tracks their dates and sends reminders. You can sign up on your own, with no meeting required.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">A personal walkthrough is optional. It is there for larger teams, multiple locations, partners and organizations with a formal purchasing process.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <TrackedLink event="cta_band" href={CTA_HREF} className={`rounded-[10px] px-6 py-3 ${primaryBtn}`}>{CTA_LABEL}</TrackedLink>
              <TrackedLink event="cta_sales" href="#demo-form" className="rounded-lg border border-brand-blue/30 bg-white/70 px-5 py-3 font-medium text-foreground transition hover:bg-white">Talk to us about a larger team</TrackedLink>
            </div>
          </div>
          <div id="demo-form" className="scroll-mt-4"><DemoRequestForm /></div>
        </div>
      </section>
    </div>
  );
}
