import type { Metadata } from "next";
import { AssistantPage } from "@/components/assistant/assistant-page";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Addy" };
export const dynamic = "force-dynamic";

export default async function AssistantRoute({ searchParams }: PageProps<"/app/assistant">) {
  const params = await searchParams;
  // A link can fill the message box (for example "What's running low?"); it is only typed in, never sent.
  const prefill = typeof params.ask === "string" ? params.ask.slice(0, 200) : undefined;
  return renderAppShell("/app/assistant", () => <AssistantPage prefill={prefill} />);
}
