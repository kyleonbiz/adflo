import type { Metadata } from "next";
import { SuppliesPage } from "@/components/supplies/supplies-page";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Supplies" };
export const dynamic = "force-dynamic";

export default async function SuppliesRoute({ searchParams }: PageProps<"/app/supplies">) {
  const params = await searchParams;
  return renderAppShell("/app/supplies", (mode) => (
    <SuppliesPage startNew={params.new === "1"} preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices." : undefined} />
  ));
}
