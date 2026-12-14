import { LogOut } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { pausedText, type Standing } from "@/lib/dms/standing";

/**
 * Shown in place of the app when the client's account is paused or closed in the Control Center. If the person belongs to
 * other workspaces, they can open one of those instead.
 */
export function PausedNotice({ standing, email, others = [] }: { standing: Exclude<Standing, "ok">; email: string; others?: { id: string; name: string }[] }) {
  const { title, body } = pausedText(standing);
  return (
    <AuthCard title={title} subtitle={email ? `Signed in as ${email}` : "AdFlo"}>
      <p className="text-sm text-muted-foreground">{body}</p>
      {others.length > 0 && (
        <div className="mt-5 space-y-2">
          <p className="text-sm font-medium">Open another workspace</p>
          {others.map((w) => (
            <form key={w.id} action="/api/workspaces/switch" method="post">
              <input type="hidden" name="workspaceId" value={w.id} />
              <Button type="submit" variant="outline" className="w-full justify-start">{w.name}</Button>
            </form>
          ))}
        </div>
      )}
      <form action="/auth/signout" method="post" className="mt-5">
        <Button type="submit" variant="outline"><LogOut /> Sign out</Button>
      </form>
    </AuthCard>
  );
}
