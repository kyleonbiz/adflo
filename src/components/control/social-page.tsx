"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pictureUrl } from "@/lib/facebook/card-spec";
import { canDelete, canReview, postProblems, type FacebookPost, type PostStatus } from "@/lib/facebook/posts";

const LABEL: Record<PostStatus, string> = { draft: "Needs review", approved: "Approved", published: "Published", rejected: "Rejected", failed: "Failed" };

/** The queue for AdFlo's Facebook Page: the daily job drafts posts, staff approve, edit or reject them, and approved ones go out on the next run. */
export function SocialPage({ posts, canEdit, isOwner = false, connected, sample }: { posts: FacebookPost[]; canEdit: boolean; isOwner?: boolean; connected: boolean; sample?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});

  async function send(id: string, change: { status?: PostStatus; body?: string; picture?: boolean }) {
    setBusy(id); setMessage("");
    try {
      const res = await fetch("/api/control/social", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...change }) });
      const json = await res.json().catch(() => null);
      if (res.ok) { setEdits((e) => { const n = { ...e }; delete n[id]; return n; }); router.refresh(); }
      else setMessage(json?.error?.message ?? "Could not save. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(null); }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this post? It is removed from the queue and cannot be brought back.")) return;
    setBusy(id); setMessage("");
    try {
      const res = await fetch("/api/control/social", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      const json = await res.json().catch(() => null);
      if (res.ok) router.refresh();
      else setMessage(json?.error?.message ?? "Could not delete. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(null); }
  }

  async function run(body: { action: "draft" } | { action: "publish"; id: string }, key: string) {
    setBusy(key); setMessage("");
    try {
      const res = await fetch("/api/control/social/now", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (res.ok) router.refresh();
      else setMessage(json?.error?.message ?? "That did not work. Try again.");
    } catch { setMessage("Could not reach the server. Try again."); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Social posts</h1>
        <p className="text-sm text-muted-foreground">
          The agent follows the 90-day calendar: four posts a week (Monday, Tuesday, Thursday, Friday), each drafted ahead with its picture. Nothing is published until you approve it. An approved post goes out on its own day, at about that day&apos;s planned time.
        </p>
        {canEdit && <Button className="mt-3" size="sm" variant="outline" disabled={busy !== null} onClick={() => run({ action: "draft" }, "draft")}>{busy === "draft" ? "Drafting…" : "Draft a post now"}</Button>}
      </div>
      {sample && <p role="note" className="rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">Sample view: with a database connected, drafts appear here.</p>}
      {!connected && !sample && <p role="note" className="rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">Facebook is not connected. Drafts still appear here, but nothing is published until FACEBOOK_PAGE_ID and FACEBOOK_PAGE_TOKEN are set in Vercel.</p>}
      {message && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{message}</p>}
      {posts.length === 0 ? (
        <p className="rounded-2xl border bg-card px-4 py-6 text-sm text-muted-foreground shadow-panel">No posts yet. The first draft appears after the next daily run.</p>
      ) : (
        <ul className="space-y-3" aria-label="Facebook posts" data-testid="social-list">
          {posts.map((p) => {
            const editable = canEdit && (p.status === "draft" || p.status === "failed");
            const text = edits[p.id] ?? p.body;
            const problems = postProblems(text);
            const dirty = text !== p.body;
            const disabled = busy !== null;
            return (
              <li key={p.id} className="space-y-3 rounded-2xl border bg-card p-4 shadow-panel" data-testid="social-row">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{p.slot ? `${new Date(`${p.slot}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })} · ` : ""}{p.topic}</span>
                  <span className="text-muted-foreground">{p.status === "published" && p.published_at && new Date(p.published_at) > new Date() ? `Scheduled · ${new Date(p.published_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : `${LABEL[p.status]}${p.published_at ? ` · ${new Date(p.published_at).toLocaleDateString("en-US")}` : ""}`}</span>
                </div>
                {pictureUrl(p.card?.shot) && !p.card?.none && (
                  <div className="space-y-2">
                    <a href={pictureUrl(p.card?.shot) ?? ""} target="_blank" rel="noopener noreferrer" aria-label="Open the picture full size in a new tab" className="block w-full max-w-xs cursor-zoom-in">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={pictureUrl(p.card?.shot) ?? ""} alt={`Screenshot for: ${p.topic}`} loading="lazy" className="aspect-[4/5] w-full rounded-xl border bg-muted/30 object-cover" />
                    </a>
                    {canEdit && p.status !== "published" && <Button size="sm" variant="outline" disabled={disabled} onClick={() => send(p.id, { picture: false })}>Remove picture</Button>}
                  </div>
                )}
                {p.card?.none && (
                  <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    <span>No picture. This post goes out as text only.</span>
                    {canEdit && p.status !== "published" && <Button size="sm" variant="outline" disabled={disabled} onClick={() => send(p.id, { picture: true })}>Add picture back</Button>}
                  </div>
                )}
                {editable ? (
                  <textarea aria-label={`Post text: ${p.topic}`} value={text} rows={7} onChange={(e) => setEdits((x) => ({ ...x, [p.id]: e.target.value }))} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" />
                ) : (
                  <p className="whitespace-pre-wrap text-sm">{p.body}</p>
                )}
                {editable && problems.length > 0 && <p className="text-sm text-destructive">This post {problems.join(" and ")}.</p>}
                {p.error && <p className="text-sm text-destructive">Facebook said: {p.error}</p>}
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    {editable && dirty && <Button size="sm" variant="outline" disabled={disabled || problems.length > 0} onClick={() => send(p.id, { body: text })}>Save changes</Button>}
                    {canReview(p.status, "approved") && <Button size="sm" disabled={disabled || dirty || problems.length > 0} onClick={() => send(p.id, { status: "approved" })}>{p.status === "failed" ? "Approve and retry" : "Approve"}</Button>}
                    {isOwner && connected && p.status === "approved" && <Button size="sm" disabled={disabled} onClick={() => { if (window.confirm("Post this to the AdFlo Facebook Page now? It goes live immediately.")) run({ action: "publish", id: p.id }, p.id); }}>Post now</Button>}
                    {canReview(p.status, "draft") && <Button size="sm" variant="outline" disabled={disabled} onClick={() => send(p.id, { status: "draft" })}>Back to draft</Button>}
                    {canReview(p.status, "rejected") && <Button size="sm" variant="outline" disabled={disabled} onClick={() => send(p.id, { status: "rejected" })}>Reject</Button>}
                    {canDelete(p.status) && <Button size="sm" variant="outline" className="text-destructive" disabled={disabled} onClick={() => remove(p.id)}>Delete</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
