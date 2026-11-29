import { NextResponse } from "next/server";
import { staffRoute } from "@/lib/control/api";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/;

/** Mark a pre-release sign-up as invited (or back to new). */
export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return staffRoute(req, async ({ supabase }) => {
    const { id } = await params;
    const body = await req.json().catch(() => null) as { status?: unknown } | null;
    if (!UUID.test(id) || (body?.status !== "new" && body?.status !== "invited")) return NextResponse.json({ ok: false, error: { code: "invalid", message: "Check the request." } }, { status: 400 });
    const { error } = await supabase.from("early_access_signups").update({ status: body.status, invited_at: body.status === "invited" ? new Date().toISOString() : null }).eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  });
}

/** Remove a sign-up. Owner only. */
export function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return staffRoute(req, async ({ supabase }) => {
    const { id } = await params;
    if (!UUID.test(id)) return NextResponse.json({ ok: false, error: { code: "invalid", message: "Check the request." } }, { status: 400 });
    const { error } = await supabase.from("early_access_signups").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  }, "owner");
}
