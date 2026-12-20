import { NextResponse } from "next/server";
import { fail, staffRoute } from "@/lib/control/api";
import { BRIEF_MAX, PRIORITIES, STATUSES, TITLE_MAX } from "@/lib/control/ai-team";
import { ASSIGNMENT_COLUMNS, dbProblem, toAssignment } from "@/lib/control/ai-team-server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Owner only: move an assignment along (status, deadline, priority, outcome). */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return staffRoute(req, async ({ supabase }) => {
    const { id } = await params;
    if (!UUID.test(id)) return fail(404, "not_found", "That assignment does not exist.");
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b || typeof b !== "object") return fail(400, "invalid", "Send what to change.");
    const patch: Record<string, unknown> = {};
    if (b.status !== undefined) { if (!STATUSES.includes(b.status as never)) return fail(400, "invalid", "Unknown status."); patch.status = b.status; }
    if (b.priority !== undefined) { if (!PRIORITIES.includes(b.priority as never)) return fail(400, "invalid", "Priority is normal or high."); patch.priority = b.priority; }
    if (b.dueOn !== undefined) {
      if (b.dueOn !== null && (typeof b.dueOn !== "string" || !isDay(b.dueOn))) return fail(400, "invalid", "Use a real date for the deadline.");
      patch.due_on = b.dueOn;
    }
    if (b.title !== undefined) { const t = String(b.title).trim(); if (!t || t.length > TITLE_MAX) return fail(400, "invalid", `The title needs 1 to ${TITLE_MAX} characters.`); patch.title = t; }
    if (b.brief !== undefined) { const t = String(b.brief).trim(); if (t.length > BRIEF_MAX) return fail(400, "invalid", `Keep the brief under ${BRIEF_MAX} characters.`); patch.brief = t; }
    if (b.outcome !== undefined) { const t = String(b.outcome).trim(); if (t.length > BRIEF_MAX) return fail(400, "invalid", `Keep the outcome under ${BRIEF_MAX} characters.`); patch.outcome = t; }
    if (!Object.keys(patch).length) return fail(400, "invalid", "Nothing to change.");
    const { data, error } = await supabase.from("ai_team_assignments").update(patch).eq("id", id).select(ASSIGNMENT_COLUMNS).maybeSingle();
    if (error) return fail(500, "db_error", `Could not save (${dbProblem(error)}).`);
    if (!data) return fail(404, "not_found", "That assignment does not exist.");
    return NextResponse.json({ ok: true, data: toAssignment(data) });
  }, "owner");
}

/** Owner only: remove an assignment. */
export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return staffRoute(req, async ({ supabase }) => {
    const { id } = await params;
    if (!UUID.test(id)) return fail(404, "not_found", "That assignment does not exist.");
    const { error } = await supabase.from("ai_team_assignments").delete().eq("id", id);
    if (error) return fail(500, "db_error", `Could not save (${dbProblem(error)}).`);
    return NextResponse.json({ ok: true });
  }, "owner");
}
