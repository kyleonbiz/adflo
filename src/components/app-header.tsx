import Link from "next/link";
import { CircleHelp, ShieldCheck } from "lucide-react";
import { AccountMenu, type WorkspaceChoice } from "@/components/account-menu";
import { ControlBell } from "@/components/control/control-bell";
import { NotificationBell } from "@/components/notification-bell";
import type { ControlAlert } from "@/lib/control/alerts";
import type { AttentionItem } from "@/lib/dashboard/logic";

/** The right-hand side of the top bar for signed-in pages: workspace name, mode badge, who is signed in. */
export function AppTopBar({ workspaceName, userLabel, badge, notifications, controlAlerts, signOutTo, isStaff, supportItems, workspaces, currentWorkspaceId }: { workspaceName?: string; userLabel?: string; badge?: string; signOutTo?: "control"; notifications?: { today: string }; /** The Control center bell: given only on staff pages. */ controlAlerts?: ControlAlert[]; isStaff?: boolean; /** Replies from AdFlo Support and expiring documents, shown in the bell. */ supportItems?: AttentionItem[]; /** The workspaces this person belongs to, for the switcher. */ workspaces?: WorkspaceChoice[]; currentWorkspaceId?: string }) {
  return (
    <>
      {notifications && (
        <Link href="/app/help" className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand-sky">
          <CircleHelp className="size-4" aria-hidden /> <span className="hidden sm:inline">Help &amp; Training</span><span className="sr-only sm:hidden">Help &amp; Training</span>
        </Link>
      )}
      {isStaff && (
        <Link href="/control" className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand-sky">
          <ShieldCheck className="size-4" aria-hidden /> <span className="hidden sm:inline">Control center</span><span className="sr-only sm:hidden">Control center</span>
        </Link>
      )}
      {notifications && <NotificationBell serverToday={notifications.today} extra={supportItems} />}
      {controlAlerts && <ControlBell items={controlAlerts} />}
      {badge && <span className="rounded-md border px-2 py-1 text-xs font-medium text-muted-foreground">{badge}</span>}
      <AccountMenu userLabel={userLabel} workspaceName={workspaceName} signOutTo={signOutTo} workspaces={workspaces} currentWorkspaceId={currentWorkspaceId} />
    </>
  );
}
