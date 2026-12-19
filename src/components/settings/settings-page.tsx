import Link from "next/link";
import { ApprovalsSection } from "./approvals-section";
import { AutomationsSection } from "./automations-section";
import { NotificationsSection } from "./notifications-section";
import { ProfileSection } from "./profile-section";
import { DemoDataSection } from "@/components/modules/sample-data";
import { DataSection } from "./data-section";
import { ImportSection } from "./import-section";
import { TwoFactorSection } from "./two-factor-section";
import { TeamSection } from "./team-section";
import { SetupPage } from "@/components/setup/setup-page";
import { cn } from "@/lib/utils";
import { RecordBreadcrumb } from "@/components/records/record-layout";

const SETTINGS_TABS = [
  { id: "profile", label: "Business profile", blurb: "Your business details, used across AdFlo." },
  { id: "team", label: "Team", blurb: "Who can open this workspace, and what they can do." },
  { id: "notifications", label: "Notifications", blurb: "Which reminders you want, and how early." },
  { id: "automations", label: "Automations", blurb: "Things AdFlo does for you automatically. Each one is off until you switch it on." },
  { id: "approvals", label: "Approvals", blurb: "Who signs off, in what order, before a request or form goes ahead." },
  { id: "setup", label: "Guided setup", blurb: "Five short steps to get your services, templates and checks in place." },
  { id: "demo", label: "Demo data", blurb: "Try AdFlo with sample records, or clear everything back to a blank start." },
  { id: "two-factor", label: "Two-factor sign-in", blurb: "A code from your phone as well as your password, for extra protection." },
  { id: "data", label: "Data and account", blurb: "Download everything in your workspace, or close it." },
  { id: "import", label: "Import from this browser", blurb: "Bring records kept in this browser from before your workspace was connected into the workspace." },
] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

export const parseTab = (v: unknown): SettingsTab => SETTINGS_TABS.find((t) => t.id === v)?.id ?? "profile";

export function SettingsPage({ tab: requested, mode, base, preview }: { tab: SettingsTab; mode: "live" | "preview"; base: "/app"; preview?: string }) {
  // Sample data is for the browser-only preview: a real workspace's records are never replaced or wiped from here.
  // Importing is the other way round: it only makes sense where there is a workspace to import into.
  const tabs = SETTINGS_TABS.filter((t) => (mode === "live" ? t.id !== "demo" : t.id !== "import" && t.id !== "two-factor"));
  const tab = tabs.some((t) => t.id === requested) ? requested : "profile";
  const current = SETTINGS_TABS.find((t) => t.id === tab)!;
  return (
    <div className="space-y-5">
<RecordBreadcrumb items={[{ label: "Dashboard", href: "/app/overview" }, { label: "Settings" }]} />
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <nav aria-label="Settings sections">
        <ul className="flex flex-wrap gap-x-5 border-b">
          {tabs.map((t) => (
            <li key={t.id}>
              <Link
                href={`${base}/setup?tab=${t.id}`}
                aria-current={t.id === tab ? "page" : undefined}
                className={cn("-mb-px flex h-10 items-center border-b-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  t.id === tab ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div>
        <h2 className="text-lg font-semibold">{current.label}</h2>
        <p className="text-sm text-muted-foreground">{current.blurb}</p>
      </div>
      {tab === "profile" && <ProfileSection />}
      {tab === "two-factor" && <TwoFactorSection mode={mode} />}
      {tab === "team" && <TeamSection mode={mode} />}
      {tab === "notifications" && <NotificationsSection />}
      {tab === "automations" && <AutomationsSection base={base} />}
      {tab === "approvals" && <ApprovalsSection />}
      {tab === "setup" && <SetupPage base={base} preview={preview} />}
      {tab === "demo" && <DemoDataSection />}
      {tab === "data" && <DataSection mode={mode} />}
      {tab === "import" && <ImportSection />}
    </div>
  );
}
