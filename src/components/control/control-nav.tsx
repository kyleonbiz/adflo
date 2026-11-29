"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Building2, Factory, ClipboardCheck, FileSignature, Home, LifeBuoy, Receipt, Rocket, TrendingUp, ScrollText, Tag, UsersRound } from "lucide-react";
import { AdFloMark, Brand } from "@/components/brand";
import { NavLink, isActive, type NavItem } from "@/components/modules/sidebar-nav";
import { cn } from "@/lib/utils";

/** What the Control center offers so far. Each step of the build adds its screen here. */
const ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", href: "/control", icon: Home },
  { id: "clients", label: "Clients", href: "/control/clients", icon: Building2 },
  { id: "sales", label: "Sales & revenue", href: "/control/sales", icon: TrendingUp },
  { id: "onboarding", label: "Onboarding", href: "/control/onboarding", icon: ClipboardCheck },
  { id: "early-access", label: "Pre-release list", href: "/control/early-access", icon: Rocket },
  { id: "support", label: "Support", href: "/control/support", icon: LifeBuoy },
  { id: "agreements", label: "Agreements", href: "/control/agreements", icon: FileSignature },
  { id: "billing", label: "Billing", href: "/control/billing", icon: Receipt },
  { id: "plans", label: "Plans & pricing", href: "/control/plans", icon: Tag },
  { id: "industries", label: "Industries", href: "/control/industries", icon: Factory },
  { id: "team", label: "Team", href: "/control/team", icon: UsersRound },
  { id: "monitoring", label: "Monitoring", href: "/control/monitoring", icon: Activity },
  { id: "audit", label: "Audit log", href: "/control/audit", icon: ScrollText },
];

/** Same navy sidebar as the app, with the staff menu. */
export function ControlNav({ onNavigate, collapsed = false, badges }: { base?: "/app"; onNavigate?: () => void; collapsed?: boolean; badges?: Record<string, number> }) {
  const pathname = usePathname();
  return (
    <div className={cn("flex h-full flex-col gap-4 p-4", collapsed && "items-center px-2")}>
      {collapsed ? (
        <Link href="/control" aria-label="Control center home" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white outline-none focus-visible:ring-2 focus-visible:ring-brand-sky">
          <AdFloMark className="size-6" />
        </Link>
      ) : (
        <div className="space-y-2">
          <Brand wordmark light href="/control" className="w-44 px-1" />
          <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-brand-sky">Control center</p>
        </div>
      )}
      <nav aria-label="Control center" className="flex w-full flex-1 flex-col">
        <ul className="space-y-1">
          {ITEMS.map((item) => (
            <li key={item.id}>
              <NavLink item={item} active={item.href === "/control" ? pathname === "/control" : isActive(pathname, item.href, "/control")} onNavigate={onNavigate} collapsed={collapsed} badge={badges?.[item.id]} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
