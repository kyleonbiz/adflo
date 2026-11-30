type ModuleStatus = "available" | "planned";

interface PlatformModule {
  id: string;
  number: string;
  name: string;
  summary: string;
  /** Path segment under /app (or /demo). Only set for modules that exist. */
  slug?: string;
  status: ModuleStatus;
  /** One-time tools: reachable by link, but not a service in the menu or in setup. */
  hidden?: boolean;
}

/** The service modules of the client portal, in catalogue order. */
export const MODULES: readonly PlatformModule[] = [
  { id: "documents", number: "01", name: "E-Files", slug: "documents", status: "available",
    summary: "Upload, organize and search your business files; versioning, sharing and an audit trail." },
  { id: "invoices", number: "02", name: "Invoices", slug: "invoices", status: "available",
    summary: "Invoice tracking, recurring schedules, due-date reminders and overdue alerts." },
  { id: "licenses", number: "03", name: "Licenses & Renewals", slug: "licenses", status: "available",
    summary: "Track licenses and expiry dates, collect required documents, get renewal reminders." },
  { id: "vendors", number: "04", name: "Vendors", slug: "vendors", status: "available",
    summary: "Supplier profiles, intake forms and document collection." },
  { id: "crm", number: "05", name: "Contacts", slug: "contacts", status: "available",
    summary: "Customers, vendors and other contacts in one place: import, clean up duplicates, and keep each one's documents and notes together." },
  { id: "equipment", number: "11", name: "Equipment", slug: "equipment", status: "available",
    summary: "Tools, vehicles, appliances, HVAC units and keys, with service, inspection and warranty dates." },
  { id: "people", number: "12", name: "People", slug: "people", status: "available",
    summary: "Your team, with the credentials, certifications and training each person holds and the equipment they have, and reminders before anything lapses." },
  { id: "projects", number: "06", name: "Tasks", slug: "projects", status: "available",
    summary: "Tasks, recurring chores, deadlines and projects for bigger jobs." },
  { id: "forms", number: "07", name: "Forms & Paperwork", slug: "forms", status: "available",
    summary: "Build forms, send them to anyone and collect the answers." },
  { id: "reporting", number: "08", name: "Reporting", slug: "reporting", status: "available",
    summary: "Turn raw files into organized records and scheduled reports." },
  { id: "file-reset", number: "09", name: "Tidy Up Files", slug: "file-reset", status: "available", hidden: true,
    summary: "One-time cleanup: duplicates, folder structure and filenames, with preview and approval." },
  { id: "setup", number: "10", name: "Settings", slug: "setup", status: "available",
    summary: "Guided onboarding: pick services, import data and configure recurring workflows." },
];

/** Where a module lives, under `base` (the app). The documents module is the app's own front page. */
export function moduleHref(m: PlatformModule, base: "/app"): string | null {
  if (m.status !== "available" || !m.slug) return null;
  // The documents module is /app itself; every other module lives under its own name.
  if (m.id === "documents") return base;
  return `${base}/${m.slug}`;
}
