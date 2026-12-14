"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ChevronDown, LogOut, Settings, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export interface WorkspaceChoice { id: string; name: string }

/**
 * The account menu in the top bar: who is signed in, the workspaces they belong to (switch between them, or leave one),
 * settings and sign-out. Leaving asks first, in the shared dialog, and the dialog lives here, outside the menu.
 */
export function AccountMenu({ userLabel, workspaceName, signOutTo, workspaces, currentWorkspaceId }: { userLabel?: string; workspaceName?: string; signOutTo?: "control"; workspaces?: WorkspaceChoice[]; currentWorkspaceId?: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = workspaces?.find((w) => w.id === currentWorkspaceId);
  const multiple = (workspaces?.length ?? 0) > 1;

  async function leave() {
    if (!current) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/workspaces/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workspaceId: current.id }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) { setError(json?.error?.message ?? "Could not leave the workspace. Try again."); return; }
      router.push("/app");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" aria-label={userLabel ? `Account menu for ${userLabel}` : "Account menu"} className="max-w-56 gap-2 pl-1.5">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-blue/15 text-xs font-semibold uppercase text-brand-blue">{(userLabel ?? "A").trim().charAt(0)}</span>
            {userLabel && <span className="hidden truncate md:inline">{userLabel}</span>}
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {workspaceName && !multiple && <p className="truncate px-2 py-1.5 text-xs text-muted-foreground">{workspaceName}</p>}
          {multiple && (
            <>
              <p className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">Workspaces</p>
              {workspaces!.map((w) => w.id === currentWorkspaceId ? (
                <p key={w.id} aria-current="true" className="flex items-center gap-2 truncate px-2 py-1.5 text-sm font-medium"><Check className="size-4 shrink-0 text-brand-blue" aria-hidden /> <span className="truncate">{w.name}</span></p>
              ) : (
                <form key={w.id} action="/api/workspaces/switch" method="post">
                  <input type="hidden" name="workspaceId" value={w.id} />
                  <button type="submit" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted">
                    <span aria-hidden className="size-4 shrink-0" /> <span className="truncate">Switch to {w.name}</span>
                  </button>
                </form>
              ))}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem asChild><Link href="/app/setup"><Settings /> My Settings</Link></DropdownMenuItem>
          {multiple && current && (
            <DropdownMenuItem destructive onSelect={(e) => { e.preventDefault(); setError(""); setLeaving(true); }}><Trash2 /> Leave {current.name}</DropdownMenuItem>
          )}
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
      {current && (
        <ConfirmDialog
          open={leaving}
          title={`Leave ${current.name}?`}
          description={<>
            You will lose access to this workspace, its documents, records and team. An owner or administrator can invite you back.
            {error && <span role="alert" className="mt-2 block font-medium text-destructive">{error}</span>}
          </>}
          confirmLabel={busy ? "Leaving…" : "Leave workspace"}
          onCancel={() => { if (!busy) setLeaving(false); }}
          onConfirm={() => { if (!busy) void leave(); }}
        />
      )}
    </>
  );
}
