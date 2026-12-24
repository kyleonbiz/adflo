import { FolderTree, Upload, Users } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { StorageUsage } from "@/lib/dms/types";
import { StorageUsageIndicator } from "./storage-usage-indicator";

export function DashboardHeader({
  usage,
  canUpload,
  onUpload,
  onTeam,
  headingLevel = 1,
}: {
  usage: StorageUsage | null;
  canUpload: boolean;
  onUpload: () => void;
  /** Present only when the caller may manage the team. */
  onTeam?: () => void;
  /** 2 when the page is embedded under another page title (the landing page demo). */
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return (
    <header className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <Heading className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">E-Files</Heading>
        <p className="mt-1 text-sm text-muted-foreground">
          Organize, store, and manage your business documents securely.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        {usage && (
          <div className="rounded-xl border bg-card px-4 py-2.5 shadow-sm sm:w-56">
            <StorageUsageIndicator usage={usage} compact />
          </div>
        )}
        <Button variant="outline" asChild className="w-full sm:w-auto">
          <Link href="/app/file-reset"><FolderTree /> Tidy Up Files</Link>
        </Button>
        {onTeam && (
          <Button variant="outline" onClick={onTeam} className="w-full sm:w-auto">
            <Users /> Team
          </Button>
        )}
        <Button
         
          onClick={onUpload}
          disabled={!canUpload}
          title={canUpload ? undefined : "Your role cannot upload documents"}
          className="max-lg:min-h-[40px] w-full sm:w-auto"
        >
          <Upload /> Upload
        </Button>
      </div>
    </header>
  );
}
