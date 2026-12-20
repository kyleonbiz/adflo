import { NextResponse } from "next/server";
import { fail, staffRoute } from "@/lib/control/api";
import { validateAssignment } from "@/lib/control/ai-team";
import { ASSIGNMENT_COLUMNS, dbProblem, toAssignment } from "@/lib/control/ai-team-server";

export const dynamic = "force-dynamic";

/** Owner only: add an assignment to the board, typed by Kyle or approved from an agent's proposal. */
export function POST(req: Request) {
  return staffRoute(req, async ({ supabase, staff }) => {
    const today = new Date().toISOString().slice(0, 10);
    const checked = validateAssignment(await req.json().catch(() => null), today);
    if (!checked.ok) return fail(400, "invalid", checked.message);
    const v = checked.value;
    const { data, error } = await supabase.from("ai_team_assignments")
      .insert({ agent: v.agent, title: v.title, brief: v.brief, due_on: v.dueOn, priority: v.priority, requested_by: v.from, created_by: staff.userId })
      .select(ASSIGNMENT_COLUMNS).single();
    if (error) return fail(500, "db_error", `Could not save (${dbProblem(error)}).`);
    return NextResponse.json({ ok: true, data: toAssignment(data) });
  }, "owner");
}
