"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EarlyAccessSignup } from "@/lib/control/data";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

/** Everyone who signed up for the free pre-release on the public site. */
export function EarlyAccessListPage({ signups, canEdit, canDelete, sample }: { signups: EarlyAccessSignup[]; canEdit: boolean; canDelete: boolean; sample?: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "new" | "invited">("all");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const shown = signups.filter((s) => filter === "all" || s.status === filter);
  const waiting = signups.filter((s) => s.status === "new").length;

  async function call(id: string, init: RequestInit) {
    setBusy(id); setMessage("");
    try {
      const res = await fetch(`/api/control/early-access/${id}`, { ...init, headers: { "content-type": "application/json" } });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) router.refresh(); else setMessage(json?.error?.message ?? "Could not save. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(""); }
  }

  function exportCsv() {
    const rows = [["Name", "Email", "Company", "Type", "Status", "Signed up"], ...shown.map((s) => [s.name, s.email, s.company, s.type, s.status, s.createdAt.slice(0, 10)])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "pre-release-list.csv"; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pre-release list</h1>
          <p className="mt-1 text-sm text-muted-foreground">People who signed up free on the public site. {signups.length} in all, {waiting} not yet invited.{sample && " Sample data."}</p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={shown.length === 0}>Export CSV</Button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Filter">
        {(["all", "new", "invited"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} aria-pressed={filter === f}>{f === "all" ? "All" : f === "new" ? "Not invited" : "Invited"}</Button>
        ))}
      </div>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      {shown.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">No sign-ups here yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {shown.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">{s.name}{s.company && <span className="font-normal text-muted-foreground"> · {s.company}</span>}</p>
                <p className="truncate text-sm text-muted-foreground"><a href={`mailto:${s.email}`} className="hover:underline">{s.email}</a> · {s.type} · {when(s.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={s.status === "invited" ? "muted" : "default"}>{s.status === "invited" ? "Invited" : "New"}</Badge>
                {canEdit && <Button size="sm" variant="outline" disabled={busy === s.id} onClick={() => call(s.id, { method: "PATCH", body: JSON.stringify({ status: s.status === "invited" ? "new" : "invited" }) })}>{s.status === "invited" ? "Mark not invited" : "Mark invited"}</Button>}
                {canDelete && <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => { if (confirm(`Remove ${s.name} from the list?`)) void call(s.id, { method: "DELETE" }); }}>Remove</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
