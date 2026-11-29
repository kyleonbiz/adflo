import type { Role } from "./types";

/**
 * What a role is called in AdFlo. The stored values stay viewer, editor, admin and owner (every permission in the database is written
 * against them), and these are the plain names people see: Read-only, Employee, Administrator and Owner.
 */
export const ROLE_LABELS: Record<Role, string> = { viewer: "Read-only", editor: "Employee", admin: "Administrator", owner: "Owner" };

/** One line for the role picker. */
export const ROLE_HELP: Record<Role, string> = {
  viewer: "Can view and download, but not change anything",
  editor: "Can add, edit and delete records and documents",
  admin: "Also manages the team, exports data and permanently deletes",
  owner: "Full control, including other administrators and closing the workspace",
};

/** What each role can do, each one building on the one before. Shown beside the invite form so the levels are clear. */
export const ROLE_CAN: { role: Role; label: string; adds: string[] }[] = [
  { role: "viewer", label: ROLE_LABELS.viewer, adds: ["See every record and document", "Download documents and reports"] },
  { role: "editor", label: ROLE_LABELS.editor, adds: ["Upload, edit, share and delete documents", "Create and change invoices, licenses, vendors, equipment, projects and contacts"] },
  { role: "admin", label: ROLE_LABELS.admin, adds: ["Invite and remove Employees and Read-only members", "Export the whole workspace", "Permanently delete documents", "Create the private calendar link"] },
  { role: "owner", label: ROLE_LABELS.owner, adds: ["Invite and remove Administrators and other Owners", "Close the workspace"] },
];
