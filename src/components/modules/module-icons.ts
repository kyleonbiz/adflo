import {
  BarChart3, CalendarDays, ClipboardCheck, ClipboardList, FileText, FolderKanban, FolderTree, History, Home, Inbox, Package, Receipt, ReceiptText, Settings, ShieldCheck, Sparkles, Store, UserRound, Users, Wrench,
  type LucideIcon,
} from "lucide-react";

/** One icon per module (plus "overview"), shared by the sidebar and the public landing page. */
export const MODULE_ICONS: Record<string, LucideIcon> = {
  overview: Home, inbox: Inbox, assistant: Sparkles, activity: History, calendar: CalendarDays, documents: FileText, invoices: Receipt, licenses: ShieldCheck, vendors: Store, crm: Users, equipment: Wrench, people: UserRound, expenses: ReceiptText, supplies: Package, duties: ClipboardCheck,
  projects: FolderKanban, forms: ClipboardList, reporting: BarChart3, "file-reset": FolderTree, setup: Settings,
};
