/** The cookie that remembers which workspace a person picked in the switcher. */
export const WORKSPACE_COOKIE = "adflo_workspace";

export interface MembershipRow {
  workspaceId: string;
  role: string;
  displayName: string;
}

/**
 * Which membership to use: the workspace the person picked, if they still belong to it, otherwise their oldest one
 * (the rows arrive oldest first). Pure, so it is the thing to test.
 */
export function pickMembership<T extends MembershipRow>(rows: T[], preferred: string | null | undefined): T | null {
  if (rows.length === 0) return null;
  return (preferred && rows.find((r) => r.workspaceId === preferred)) || rows[0];
}

/** A cookie value is only used if it looks like a workspace id, so a damaged cookie is simply ignored. */
export function cleanWorkspaceId(value: string | null | undefined): string | null {
  return value && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}
