-- Re-applies the revoke from 20261118160000_revoke_create_workspace.sql. Live had drifted: the API roles
-- still had EXECUTE on create_workspace, so signed-in users could create workspaces outside the Control center.
-- Nothing in src/ calls this function; rls.sql expects authenticated and anon to be unable to execute it.
revoke all on function public.create_workspace(text, text, text) from public, anon, authenticated;
