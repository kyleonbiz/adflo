import Link from "next/link";
import { ChevronDown, CircleHelp, CreditCard, LogOut, Settings, ShieldCheck } from "lucide-react";
import { ControlBell } from "@/components/control/control-bell";
import { NotificationBell } from "@/components/notification-bell";
import type { ControlAlert } from "@/lib/control/alerts";
import type { AttentionItem } from "@/lib/dashboard/logic";
import { UiSizePicker } from "@/components/ui-size-picker";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** The right-hand side of the top bar for signed-in pages: workspace name, mode badge, who is signed in. */
export function AppTopBar({ workspaceName, userLabel, badge, notifications, controlAlerts, signOutTo, isStaff, supportItems }: { workspaceName?: string; userLabel?: string; badge?: string; signOutTo?: "control"; notifications?: { today: string }; /** The Control center bell: given only on staff pages. */ controlAlerts?: ControlAlert[]; isStaff?: boolean; /** Replies from AdFlo Support, shown in the bell. */ supportItems?: AttentionItem[] }) {
  return (
    <>
      {notifications && (
        <Link href="/app/help" className="hidden h-9 items-center gap-1.5 sm:inline-flex rounded-md border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand-sky">
          <CircleHelp className="size-4" aria-hidden /> Help
        </Link>
      )}
      {isStaff && (
        <Link href="/control" className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand-sky">
          <ShieldCheck className="size-4" aria-hidden /> <span className="hidden sm:inline">Control center</span><span className="sr-only sm:hidden">Control center</span>
        </Link>
      )}
      {notifications && <NotificationBell serverToday={notifications.today} extra={supportItems} />}
      {controlAlerts && <ControlBell items={controlAlerts} />}
      {badge && <span className="rounded-md border px-1.5 py-1 text-xs font-medium text-muted-foreground sm:px-2">{badge}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" aria-label={userLabel ? `Account menu for ${userLabel}` : "Account menu"} className="max-w-56 gap-2 pl-1.5">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-blue/15 text-xs font-semibold uppercase text-brand-blue">{(userLabel ?? "A").trim().charAt(0)}</span>
            {userLabel && <span className="hidden truncate md:inline">{userLabel}</span>}
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {workspaceName && <p className="truncate px-2 py-1.5 text-xs text-muted-foreground">{workspaceName}</p>}
          {notifications && <DropdownMenuItem asChild className="sm:hidden"><Link href="/app/help"><CircleHelp /> Help</Link></DropdownMenuItem>}
          <DropdownMenuItem asChild><Link href="/app/setup"><Settings /> My Settings</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href="/app/billing"><CreditCard /> Billing</Link></DropdownMenuItem>
          <DropdownMenuSeparator />
          <UiSizePicker />
          {userLabel && (
            <>
              <DropdownMenuSeparator />
              <form action="/auth/signout" method="post">
                {signOutTo && <input type="hidden" name="to" value={signOutTo} />}
                <button type="submit" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-muted focus-visible:bg-muted">
                  <LogOut className="size-4" aria-hidden /> Log Out
                </button>
              </form>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
