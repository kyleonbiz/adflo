import "server-only";
import { cookies } from "next/headers";
import { isPaused, parseStanding, pausedText, type Standing } from "@/lib/dms/standing";
import { DocumentService } from "../service";
import { DmsError } from "../errors";
import { loadUploadLimits } from "../config";
import { SupabaseRepository } from "../supabase/repository";
import { SupabaseStorage } from "../supabase/storage";
import { DEV_USER_ID, DEV_WORKSPACE_ID } from "../memory/workspace";
import { devModeAllowed, getSupabaseEnv } from "@/lib/supabase/env";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Role } from "../types";
import { getDevKit } from "./dev-store";
import { WORKSPACE_COOKIE, cleanWorkspaceId, pickMembership } from "@/lib/dms/memberships";

export interface Dms {
  mode: "live" | "dev";
  userId: string;
  /** The caller's role in the workspace. Read-only roles may look but not change anything. */
  role: Role;
  service: DocumentService;
}

export interface Membership {
  workspaceId: string;
  role: Role;
  displayName: string;
}

/** The workspace the person last picked in the switcher, if the request carries that cookie. */
async function pickedWorkspaceId(): Promise<string | null> {
  try {
    return cleanWorkspaceId((await cookies()).get(WORKSPACE_COOKIE)?.value);
  } catch {
    return null; // no request scope (tests, background jobs): the oldest workspace applies
  }
}

/**
 * The signed-in user's workspace: the one they picked in the switcher while they still belong to it, otherwise their
 * oldest. Null if they have none yet.
 */
export async function findMembership(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  userId: string,
): Promise<Membership | null> {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id, role, display_name")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw new DmsError("internal", "Could not load your workspace.");
  const row = pickMembership(
    (data ?? []).map((r) => ({ workspaceId: r.workspace_id as string, role: r.role as string, displayName: r.display_name as string })),
    await pickedWorkspaceId(),
  );
  return row ? { workspaceId: row.workspaceId, role: row.role as Role, displayName: row.displayName } : null;
}

/**
 * Joins the signed-in user to workspaces that invited their verified email.
 * Failure must never block sign-in, so errors are swallowed.
 */
export async function acceptPendingInvites(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  displayName: string,
): Promise<number> {
  const { data, error } = await supabase.rpc("dms_accept_invites", { p_display_name: displayName });
  return error ? 0 : Number(data ?? 0);
}

/**
 * Resolves the caller. With Supabase configured the user is authenticated by
 * the auth server (never trusted from a cookie alone) and all data access runs
 * under their session, so RLS applies.
 */
/** 'ok', 'suspended' or 'cancelled' for the caller's workspace. A failed lookup reads as 'ok'; the database enforces the lock regardless. */
export async function getWorkspaceStanding(supabase: Awaited<ReturnType<typeof createServerSupabase>>, workspaceId: string): Promise<Standing> {
  const { data, error } = await supabase.rpc("workspace_standing", { p_workspace: workspaceId });
  return error ? "ok" : parseStanding(data);
}

export async function getDms(): Promise<Dms> {
  if (getSupabaseEnv()) {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new DmsError("unauthenticated", "Please sign in.");
    const membership = await findMembership(supabase, data.user.id);
    if (!membership) throw new DmsError("not_found", "You do not belong to a workspace yet.");
    const standing = await getWorkspaceStanding(supabase, membership.workspaceId);
    if (isPaused(standing)) throw new DmsError("forbidden", pausedText(standing).body);
    const email = data.user.email ?? "";
    const repo = new SupabaseRepository(supabase);
    return {
      mode: "live",
      userId: data.user.id,
      role: membership.role,
      service: new DocumentService({
        repo,
        team: repo,
        storage: new SupabaseStorage(supabase),
        limits: loadUploadLimits(),
        userEmail: email,
        ctx: {
          workspaceId: membership.workspaceId,
          userId: data.user.id,
          userName: membership.displayName || email.split("@")[0] || "User",
          role: membership.role,
        },
      }),
    };
  }
  if (!devModeAllowed()) {
    throw new DmsError("unavailable", "The document service is not configured.");
  }
  const kit = getDevKit();
  return {
    mode: "dev",
    userId: DEV_USER_ID,
    role: "owner",
    service: new DocumentService({
      repo: kit.repo,
      team: kit.repo,
      storage: kit.storage,
      limits: loadUploadLimits(),
      userEmail: "dev@localhost",
      ctx: { workspaceId: DEV_WORKSPACE_ID, userId: DEV_USER_ID, userName: "Dev User", role: "owner" },
    }),
  };
}
