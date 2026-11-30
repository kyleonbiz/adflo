import type { Metadata } from "next";
import { PeoplePage } from "@/components/people/people-page";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "People" };
export const dynamic = "force-dynamic";

export default async function PeopleRoute({ searchParams }: PageProps<"/app/people">) {
  const params = await searchParams;
  return renderAppShell("/app/people", (mode) => (
    <PeoplePage startNew={params.new === "1"} initialQuery={typeof params.q === "string" ? params.q : ""} preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices." : undefined} />
  ));
}
