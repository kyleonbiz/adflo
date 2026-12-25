import type { Metadata } from "next";
import { PeoplePage } from "@/components/people/people-page";
import { isDay } from "@/lib/dates";
import { FollowLinks } from "@/components/follow-links";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "People" };
export const dynamic = "force-dynamic";

export default async function PeopleRoute({ searchParams }: PageProps<"/app/people">) {
  const params = await searchParams;
  const startNew = params.new === "1";
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string).trim() : "");
  const name = one("name").slice(0, 120);
  const startedOn = one("startedOn");
  const draft = startNew ? { ...(name ? { name } : {}), ...(isDay(startedOn) ? { startedOn } : {}) } : undefined;
  return renderAppShell("/app/people", (mode) => (
    <FollowLinks>
      <PeoplePage startNew={startNew} draft={draft} initialQuery={typeof params.q === "string" ? params.q : ""} preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices." : undefined} />
    </FollowLinks>
  ));
}
