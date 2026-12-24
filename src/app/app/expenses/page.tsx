import type { Metadata } from "next";
import { ExpensesPage } from "@/components/expenses/expenses-page";
import { draftFromParams } from "@/lib/assistant/guardrails";
import { FollowLinks } from "@/components/follow-links";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Expenses" };
export const dynamic = "force-dynamic";

export default async function ExpensesRoute({ searchParams }: PageProps<"/app/expenses">) {
  const params = await searchParams;
  const draft = params.new === "1" ? draftFromParams("expenses", (k) => (typeof params[k] === "string" ? (params[k] as string) : undefined)) : undefined;
  return renderAppShell("/app/expenses", (mode) => (
    <FollowLinks>
      <ExpensesPage draft={draft} startNew={params.new === "1"} preview={mode === "preview" ? "Records are saved in this browser only, not shared with other people or devices. Attaching receipt files needs a connected workspace." : undefined} />
    </FollowLinks>
  ));
}
