import type { Metadata } from "next";
import { DutiesPage } from "@/components/duties/duties-page";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Administrative Duties" };
export const dynamic = "force-dynamic";

export default async function DutiesRoute() {
  return renderAppShell("/app/duties", (mode) => (
    <DutiesPage preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices." : undefined} />
  ));
}
