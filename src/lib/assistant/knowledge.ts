import { MODULES, moduleHref } from "@/lib/modules/registry";

/**
 * What Addy knows about AdFlo, so she can talk about it the way a colleague who knows the product would. The module list is read from the
 * module registry, so a renamed or added module shows up here without anyone editing this text.
 */
export function adfloGuide(): string {
  const modules = MODULES.filter((m) => !m.hidden && m.status === "available").map((m) => `- ${m.name} (${moduleHref(m, "/app")}): ${m.summary}`);
  return [
    "About AdFlo:",
    "AdFlo is an Administrative Operations Platform for contractors and property managers: the administrative side of running a business in one place. It handles records and paperwork, licenses, insurance and compliance deadlines, invoices, vendors, projects, forms and signing, equipment and assets, and reminders so nothing slips. It sits alongside accounting, payroll and construction or property management software and does not replace them. It holds no money, banking or accounting-sync features, and it is not a CRM or a project management tool.",
    "",
    "Where things are:",
    "- Dashboard (/app/overview): what needs attention today, from every module.",
    "- Addy (/app/assistant): you.",
    ...modules,
    "- Calendar (/app/calendar): every date from every module on one calendar, plus the owner's own reminders.",
    "- Activity (/app/activity): a log of what was done, by whom, including what you did for the owner.",
    "- Settings (/app/setup): the owner sets up their account, business details, services and options here. You never do this for them.",
    "",
    "Invoices and email: the owner sends an invoice from the Invoices page, which opens their own email app with the message filled in. You do not send or write email.",
  ].join("\n");
}
