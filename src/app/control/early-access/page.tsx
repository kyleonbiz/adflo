import type { Metadata } from "next";
import { EarlyAccessListPage } from "@/components/control/early-access-page";
import { loadEarlyAccess, SAMPLE_EARLY_ACCESS } from "@/lib/control/data";
import { renderControlShell } from "@/lib/control/shell";
import { canEditClients } from "@/lib/control/types";

export const metadata: Metadata = { title: "Pre-release list · Control center" };
export const dynamic = "force-dynamic";

export default function EarlyAccessRoute() {
  return renderControlShell("/control/early-access", async (ctx) => {
    if (ctx.mode === "preview") return <EarlyAccessListPage signups={SAMPLE_EARLY_ACCESS} canEdit={false} canDelete={false} sample />;
    const signups = await loadEarlyAccess(ctx.supabase);
    return <EarlyAccessListPage signups={signups} canEdit={canEditClients(ctx.staff.role)} canDelete={ctx.staff.role === "owner"} />;
  });
}
