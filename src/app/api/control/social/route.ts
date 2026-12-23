import { NextResponse } from "next/server";
import { fail, staffRoute } from "@/lib/control/api";
import { canReview, MAX_POST_LENGTH, postProblems, POST_STATUSES, type PostStatus } from "@/lib/facebook/posts";

export const dynamic = "force-dynamic";

/** Owner or Support: approve, reject or send back one post, and optionally fix its wording or pick its time. Publishing is the daily job's, never this route's. */
export function PUT(req: Request) {
  return staffRoute(req, async ({ supabase, staff }) => {
    const b = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown; body?: unknown; scheduled_for?: unknown } | null;
    if (!b || typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return fail(400, "invalid", "Send the post to change.");
    const to = b.status === undefined ? undefined : POST_STATUSES.find((s) => s === b.status);
    if (b.status !== undefined && !to) return fail(400, "invalid", "That status does not exist.");
    const { data: row } = await supabase.from("facebook_posts").select("status").eq("id", b.id).maybeSingle();
    if (!row) return fail(404, "not_found", "That post was not found.");
    const from = row.status as PostStatus;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.body !== undefined) {
      if (typeof b.body !== "string") return fail(400, "invalid", "The post text must be text.");
      if (from !== "draft" && from !== "failed") return fail(409, "not_allowed", "Only a draft can be edited.");
      const problems = postProblems(b.body);
      if (problems.length) return fail(422, "invalid", `The post ${problems.join(" and ")}.`);
      patch.body = b.body.trim().slice(0, MAX_POST_LENGTH);
    }
    if (b.scheduled_for !== undefined) {
      const t = b.scheduled_for === null ? null : typeof b.scheduled_for === "string" ? new Date(b.scheduled_for) : undefined;
      if (t === undefined || (t !== null && Number.isNaN(t.getTime()))) return fail(400, "invalid", "That date is not valid.");
      patch.scheduled_for = t ? t.toISOString() : null;
    }
    if (to) {
      if (!canReview(from, to)) return fail(409, "not_allowed", `A ${from} post cannot become ${to}.`);
      patch.status = to;
      patch.reviewed_by = staff.userId;
      if (to === "approved") patch.error = null;
    }
    const { data, error } = await supabase.from("facebook_posts").update(patch).eq("id", b.id).select("id, status").maybeSingle();
    if (error) throw error;
    if (!data) return fail(409, "not_allowed", "That post can no longer be changed.");
    return NextResponse.json({ ok: true, data });
  });
}
