-- Several workspaces per person: list the ones they belong to (for the switcher), and leave one.
-- The switcher itself is a cookie the server reads (see src/lib/dms/server/context.ts); nothing here grants access
-- that membership does not already give.

create or replace function public.dms_my_workspaces()
returns table (workspace_id uuid, name text, role text)
language sql stable security definer set search_path = '' as $$
  select m.workspace_id, w.name::text, m.role::text
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = (select auth.uid())
  order by m.created_at, m.workspace_id
$$;
revoke all on function public.dms_my_workspaces() from public, anon;
grant execute on function public.dms_my_workspaces() to authenticated;

-- Leaving removes only your membership. Share links you created are revoked, as when an admin removes you.
-- The last owner cannot leave: they must promote someone else first, so a workspace is never left without an owner.
create or replace function public.dms_leave_workspace(p_workspace uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); cur public.workspace_members; revoked integer;
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.workspace_members m where m.workspace_id = p_workspace and m.role = 'owner' for update;
  select * into cur from public.workspace_members m where m.workspace_id = p_workspace and m.user_id = me for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if cur.role = 'owner'
     and (select count(*) from public.workspace_members m where m.workspace_id = p_workspace and m.role = 'owner') <= 1 then
    raise exception 'last_owner' using errcode = 'P0001';
  end if;
  update public.document_share_links set revoked_at = now()
    where workspace_id = p_workspace and created_by = me and revoked_at is null and expires_at > now();
  get diagnostics revoked = row_count;
  delete from public.workspace_members where workspace_id = p_workspace and user_id = me;
  perform public.dms_audit_write(p_workspace, 'member.left', 'workspace', me,
    jsonb_build_object('role', cur.role, 'linksRevoked', revoked));
end $$;
revoke all on function public.dms_leave_workspace(uuid) from public, anon;
grant execute on function public.dms_leave_workspace(uuid) to authenticated;
