import type { Metadata } from "next";
import { SuppliesPage } from "@/components/supplies/supplies-page";
import { draftFromParams } from "@/lib/assistant/guardrails";
import { FollowLinks } from "@/components/follow-links";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Inventory" };
export const dynamic = "force-dynamic";

export default async function SuppliesRoute({ searchParams }: PageProps<"/app/supplies">) {
  const params = await searchParams;
  const draft = params.new === "1" ? draftFromParams("supplies", (k) => (typeof params[k] === "string" ? (params[k] as string) : undefined)) : undefined;
  return renderAppShell("/app/supplies", (mode) => (
    <FollowLinks>
      <SuppliesPage draft={draft} startNew={params.new === "1"} preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices." : undefined} />
    </FollowLinks>
  ));
}
