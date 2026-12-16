import type { Metadata } from "next";
import { InboxPage } from "@/components/inbox/inbox-page";
import { renderAppShell } from "@/lib/app-shell";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

export default function InboxRoute() {
  return renderAppShell("/app/inbox", (mode) => (
    <InboxPage preview={mode === "preview" ? "Receiving documents by email needs a connected workspace. This is how it will look." : undefined} />
  ));
}
