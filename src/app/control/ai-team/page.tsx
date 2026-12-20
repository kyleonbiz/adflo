import type { Metadata } from "next";
import { AiTeamPage } from "@/components/control/ai-team-page";
import { loadBoard } from "@/lib/control/ai-team-server";
import { renderControlShell } from "@/lib/control/shell";

export const metadata: Metadata = { title: "AI team · Control center" };
export const dynamic = "force-dynamic";

export default function AiTeamRoute() {
  const today = new Date().toISOString().slice(0, 10);
  return renderControlShell("/control/ai-team", async (ctx) => {
    if (ctx.mode === "preview") return <AiTeamPage assignments={[]} today={today} canEdit={false} sample configured={false} />;
    if (ctx.staff.role !== "owner") {
      return (
        <div className="space-y-5">
          <h1 className="text-2xl font-semibold tracking-tight">AI team</h1>
          <div className="rounded-2xl border bg-card p-8 text-center shadow-panel"><p className="font-medium">Only the Owner works with the AI team</p><p className="mt-1 text-sm text-muted-foreground">It reads revenue figures and company plans.</p></div>
        </div>
      );
    }
    const board = await loadBoard(ctx.supabase);
    return <AiTeamPage assignments={board.items} today={today} canEdit configured={!!process.env.ANTHROPIC_API_KEY} problem={board.problem} />;
  });
}
