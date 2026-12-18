// Marketing video scripts, one per AdFlo module, in the style of the homepage walkthrough:
// a continuous screen recording of the real app (preview mode, sample data) with a visible cursor, short pill captions and music.
//
// Each module has four scenes. A scene has a short headline `caption`, plus what the cursor does on the real screen:
//   nav    true on the first scene (click the module in the sidebar); or a sidebar label to click at the start of a scene
//   hover  texts on the page to glide the cursor over, in order
//   click  texts of buttons/links to click, in order (keep these harmless: they open dialogs or switch views, never send or delete)
//   scroll absolute scroll position to ease to, after the hovers
// A target that is not on screen is skipped.

export const PRODUCT_LINE = "AdFlo is the Administrative Operations Platform for contractors and property managers. It sits alongside your accounting, payroll and project software, and handles the paperwork they do not.";

export const MODULES = [
  { slug: "invoices", folder: "invoices", title: "Invoices", sidebar: "Invoices", subtitle: "See what is owed, and chase what is late.",
    desc: "Track what is outstanding, what is overdue and what has been paid, and repeat recurring invoices on schedule.",
    scenes: [
      { caption: "What you are owed, and what is overdue.", nav: true, hover: ["Outstanding", "Overdue (2)", "Paid this month"] },
      { caption: "Every invoice, from draft to paid.", hover: ["INV-0201", "Mark paid"], scroll: 420 },
      { caption: "Create one, or repeat it on a schedule.", scroll: 0, hover: ["New invoice"] },
      { caption: "Alongside your accounting software.", hover: ["Export CSV"], scroll: 700 },
    ] },
  { slug: "expenses", folder: "expenses", title: "Expenses", sidebar: "Expenses", subtitle: "Log what you spent, with the receipt kept alongside it.",
    desc: "A simple log of what you spent and the receipt for it, ready to send to your accountant at month end.",
    scenes: [
      { caption: "Log what you spent, with the receipt.", nav: true, hover: ["Log your first expense", "Attach the receipt"] },
      { caption: "Add an expense in seconds.", click: ["Add expense"] },
      { caption: "Receipts are filed in E-Files.", hover: ["Attach the receipt"] },
      { caption: "Ready for your accountant, any month.", hover: ["Send to accountant", "Export CSV"] },
    ] },
  { slug: "e-files", folder: "e-files", title: "E-Files", sidebar: "E-Files", subtitle: "Every business document, in one place.",
    desc: "Store and organize invoices, receipts, contracts, insurance and license documents in folders that are easy to search.",
    scenes: [
      { caption: "Every business document, in one place.", nav: true, hover: ["Receipts", "Contracts", "Insurance"] },
      { caption: "Find any file in seconds.", hover: ["Search names"], scroll: 460 },
      { caption: "Tidy up a messy set of files.", scroll: 0, click: ["Tidy Up Files"] },
      { caption: "Upload a document and file it in a click.", nav: "E-Files", hover: ["Upload"] },
    ] },
  { slug: "inbox", folder: "inbox", title: "Inbox", sidebar: "Inbox", subtitle: "Documents sent to your business, in one place.",
    desc: "Documents emailed to your business land in one Inbox, so they stop getting lost in personal email.",
    scenes: [
      { caption: "Documents emailed to your business, in one place.", nav: true, hover: ["Connect your email"] },
      { caption: "Use the email address you already have.", hover: ["Use the email address you already have"] },
      { caption: "Or use a private forwarding address.", click: ["Or use a private forwarding address"] },
      { caption: "Nothing is filed until you say so.", hover: ["Nothing goes into E-Files"] },
    ] },
  { slug: "licenses-renewals", folder: "licenses-renewals", title: "Licenses & Renewals", sidebar: "Licenses & Renewals", subtitle: "Never let a renewal catch you out.",
    desc: "Track license and insurance expiry dates, see who needs chasing today, and get a renewal task with a clear next step.",
    scenes: [
      { caption: "Every license and policy, with its expiry date.", nav: true, hover: ["City business license", "General liability insurance"] },
      { caption: "See which renewals need chasing today.", hover: ["Follow up today", "Send reminder"] },
      { caption: "Each renewal comes with a task.", hover: ["Renewal tasks"], scroll: 520 },
      { caption: "Spot missing documents at a glance.", scroll: 0, hover: ["Active", "Expiring in 30 days", "Documents missing"] },
    ] },
  { slug: "equipment", folder: "equipment", title: "Equipment", sidebar: "Equipment", subtitle: "Tools, vehicles, HVAC units and keys, each with its own record.",
    desc: "Keep a record for every tool, vehicle, appliance, HVAC unit and set of keys, with service and inspection dates.",
    scenes: [
      { caption: "Every tool, truck and key, on record.", nav: true, hover: ["Items tracked", "Needs attention"] },
      { caption: "Who has it, and where it is kept.", hover: ["28 ft extension ladder", "Sam Okafor"] },
      { caption: "Service dates, flagged before they pass.", hover: ["Due in 30 days", "In repair"] },
      { caption: "A full history for each item.", scroll: 420, hover: ["Log Service"] },
    ] },
  { slug: "people", folder: "people", title: "People", sidebar: "People", subtitle: "Your team, with the credentials and training each person holds.",
    desc: "Your team list, with each person's role, the credentials they hold and the equipment they have been issued.",
    scenes: [
      { caption: "Who works for you, and their credentials.", nav: true, hover: ["Active people", "Dana Wu"] },
      { caption: "See expiring credentials first.", hover: ["Expired credentials", "Expiring soon"] },
      { caption: "Mark former team members, keep the records.", hover: ["Morgan Ellis", "Mark former"] },
      { caption: "Employees and contractors, side by side.", hover: ["Priya Nair", "Add person"] },
    ] },
  { slug: "supplies", folder: "supplies", title: "Supplies", sidebar: "Supplies", subtitle: "Know what you have on hand, and what to reorder.",
    desc: "Track what you keep on hand, set a reorder level for each item, and send the reorder list to whoever buys.",
    scenes: [
      { caption: "What you have on hand, and what to reorder.", nav: true, hover: ["List what you keep on hand"] },
      { caption: "Add the supplies you run out of.", click: ["Add supply"] },
      { caption: "Tap minus as you use, plus as you restock.", hover: ["Tap minus as you use things"] },
      { caption: "A reorder list, always ready.", hover: ["Send the reorder list", "Export CSV"] },
    ] },
  { slug: "contacts", folder: "contacts", title: "Contacts", sidebar: "Contacts", subtitle: "Clients, leads and partners, in one tidy list.",
    desc: "Keep the people and companies you work with in one place, with their details, last contact and follow-ups.",
    scenes: [
      { caption: "Everyone you work with, in one tidy list.", nav: true, hover: ["Casey Daniels", "Daniels Family"] },
      { caption: "Spot duplicates and missing details.", hover: ["Possible duplicates", "Missing email", "Missing phone"] },
      { caption: "See who has gone quiet.", hover: ["No contact in 90+ days"] },
      { caption: "Import, clean up and export.", hover: ["Export CSV", "Add contact"] },
    ] },
  { slug: "tasks", folder: "tasks", title: "Tasks", sidebar: "Tasks", subtitle: "Everything on your plate, including the chores that repeat.",
    desc: "Track what needs doing, who owns it and when it is due, group work into projects, and repeat everyday chores automatically.",
    scenes: [
      { caption: "Everything on your plate, in one list.", nav: true, hover: ["Open tasks", "Overdue tasks"] },
      { caption: "Overdue tasks, flagged.", hover: ["Schedule electrical rough-in inspection"], scroll: 440 },
      { caption: "Group work into projects.", scroll: 0, hover: ["Projects", "New project"] },
      { caption: "Routines repeat the everyday chores.", hover: ["Recurring Routines"] },
    ] },
  { slug: "forms-paperwork", folder: "forms-paperwork", title: "Forms & Paperwork", sidebar: "Forms & Paperwork", subtitle: "Build the forms you need, send them, and collect the answers.",
    desc: "Build forms such as client feedback surveys and visitor sign-ins, send them to anyone, and collect the answers in one place.",
    scenes: [
      { caption: "Build the forms you need.", nav: true, hover: ["Client feedback", "Visitor sign-in"] },
      { caption: "Send them to anyone, or fill them out.", hover: ["Fill out"] },
      { caption: "Onboarding packets, in one set.", scroll: 420, hover: ["Onboarding packets"] },
      { caption: "Blank PDFs for signing on paper.", scroll: 0, hover: ["Blank PDF"] },
    ] },
  { slug: "calendar", folder: "calendar", title: "Calendar", sidebar: "Calendar", subtitle: "Every date from every record, in one view.",
    desc: "Inspections, service dates, renewals and due invoices in one calendar, with month, week and agenda views.",
    scenes: [
      { caption: "Every deadline, in one calendar.", nav: true, hover: ["Inspection", "Service"] },
      { caption: "Month, week or agenda.", click: ["Week", "Agenda", "Month"] },
      { caption: "Pick a day, add a reminder.", hover: ["Add a reminder for this day"] },
      { caption: "Add it to the calendar you already use.", hover: ["Download .ics"] },
    ] },
  { slug: "reporting", folder: "reporting", title: "Reporting", sidebar: "Reporting", subtitle: "Summaries for the people who need them.",
    desc: "A report for each area of your business, with the items that need attention counted and listed most urgent first.",
    scenes: [
      { caption: "Your whole business at a glance.", nav: true, hover: ["Records tracked", "Services in use"] },
      { caption: "See what needs attention.", hover: ["Need attention", "Urgent"] },
      { caption: "Where to look first, most urgent first.", hover: ["Where to look first"], scroll: 460 },
      { caption: "A report for every area.", scroll: 0, hover: ["Equipment", "Custom data"] },
    ] },
  { slug: "activity", folder: "activity", title: "Activity", sidebar: "Activity", subtitle: "A record of who did what, and when.",
    desc: "The log of who added, changed, sent or deleted something, with a name and time on every entry.",
    scenes: [
      { caption: "Who did what, and when.", nav: true, hover: ["Who did what, and when"] },
      { caption: "Filter by area or by person.", hover: ["All areas", "Everyone"] },
      { caption: "Export the log any time.", hover: ["Export CSV"] },
      { caption: "A name and a time on every entry.", hover: ["Nothing has happened yet"] },
    ] },
];
