-- Free trials keep a real workspace. A new trial starts with an empty workspace (the usual folders and a few example
-- records, added by the app), so the owner's records are kept if they subscribe. When the trial ends the workspace is
-- read-only: people can still see, search and download, but cannot change anything. The owner can still close it
-- (the 30-day deletion) or cancel that. A paused (suspended or cancelled) client still locks everything.

-- Is this workspace a free trial that has run out and has not subscribed? Internal: only other functions call it.
create or replace function public.workspace_trial_expired(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    where c.workspace_id = ws and c.self_serve and c.status = 'trial'
      and c.trial_ends_at is not null and c.trial_ends_at <= now()
  )
$$;
revoke all on function public.workspace_trial_expired(uuid) from public, anon, authenticated;

-- Every table policy, storage policy and data function asks dms_has_role. An expired trial may still read (any role),
-- but writing needs the trial to be running.
create or replace function public.dms_has_role(ws uuid, min_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (case public.dms_role(ws) when 'viewer' then 0 when 'editor' then 1 when 'admin' then 2 when 'owner' then 3 end)
    >=
    (case min_role when 'viewer' then 0 when 'editor' then 1 when 'admin' then 2 when 'owner' then 3 end),
    false)
    and not public.workspace_suspended(ws)
    and public.mfa_satisfied()
    and (min_role = 'viewer' or not public.workspace_trial_expired(ws))
$$;

-- Closing and cancelling the closure are the owner's own choices, so they still work after a trial ends.
-- A suspended client still cannot do either, as before.
create or replace function public.workspace_request_deletion(p_workspace uuid, p_confirm text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare w public.workspaces;
begin
  if not coalesce(public.dms_role(p_workspace) = 'owner' and not public.workspace_suspended(p_workspace), false) then
    raise exception 'Only the owner can close this workspace.' using errcode = '42501';
  end if;
  select * into w from public.workspaces where id = p_workspace for update;
  if not found then raise exception 'Workspace not found.' using errcode = 'P0002'; end if;
  if lower(trim(coalesce(p_confirm, ''))) <> lower(trim(w.name)) then raise exception 'The name you typed does not match.' using errcode = '22023'; end if;
  if w.deletion_requested_at is null then
    update public.workspaces set deletion_requested_at = now(), deletion_requested_by = (select auth.uid()) where id = p_workspace
      returning deletion_requested_at into w.deletion_requested_at;
    insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id)
      values (p_workspace, (select auth.uid()), 'workspace.deletion_requested', 'workspace', p_workspace);
  end if;
  return w.deletion_requested_at;
end $$;
revoke all on function public.workspace_request_deletion(uuid, text) from public, anon, authenticated;
grant execute on function public.workspace_request_deletion(uuid, text) to authenticated;

create or replace function public.workspace_cancel_deletion(p_workspace uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.dms_role(p_workspace) = 'owner' and not public.workspace_suspended(p_workspace), false) then
    raise exception 'Only the owner can cancel this.' using errcode = '42501';
  end if;
  if exists (select 1 from public.workspaces where id = p_workspace and deletion_requested_at is not null) then
    update public.workspaces set deletion_requested_at = null, deletion_requested_by = null where id = p_workspace;
    insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id)
      values (p_workspace, (select auth.uid()), 'workspace.deletion_cancelled', 'workspace', p_workspace);
  end if;
end $$;

-- Start a free trial (14 days), only for a confirmed email. The trial also gets its own empty workspace, owned by the person.
create or replace function public.start_trial(p_company text, p_name text)
returns table (client_id uuid, trial_ends_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); em text; confirmed timestamptz; co text := btrim(coalesce(p_company, '')); nm text := btrim(coalesce(p_name, '')); c public.clients; ws uuid;
begin
  if uid is null then raise exception 'unauthenticated' using errcode = '42501'; end if;
  select lower(btrim(u.email)), u.email_confirmed_at into em, confirmed from auth.users u where u.id = uid;
  if em is null or em = '' then raise exception 'Your account has no email.' using errcode = '42501'; end if;
  if confirmed is null then raise exception 'Confirm your email address first. We sent you a link.' using errcode = '42501'; end if;
  -- Asking again returns the trial that already exists (it now has a workspace, so this check comes first).
  select * into c from public.clients x where x.self_serve and lower(btrim(x.owner_email)) = em;
  if found then return query select c.id, c.trial_ends_at; return; end if;
  if exists (select 1 from public.workspace_members m where m.user_id = uid) then raise exception 'You already have a workspace.' using errcode = '23505'; end if;
  if not public.signup_is_open() then raise exception 'Sign-up is by invitation only.' using errcode = '42501'; end if;
  if exists (select 1 from public.staff_members s where s.user_id = uid) then raise exception 'Staff accounts do not start trials.' using errcode = '42501'; end if;
  if exists (select 1 from public.workspace_invites i where i.email = em and i.accepted_at is null and i.expires_at > now()) then
    raise exception 'You have an invitation. Open the invitation to join your company''s workspace.' using errcode = '23505';
  end if;
  if char_length(co) < 2 or char_length(co) > 80 then raise exception 'Enter your company name (2 to 80 characters).' using errcode = '22023'; end if;
  if char_length(nm) > 120 then nm := left(nm, 120); end if;
  if exists (select 1 from public.clients x where lower(x.name) = lower(co)) then
    raise exception 'A company with that name already exists. Add a detail such as your city, or ask your owner to invite you.' using errcode = '23505';
  end if;
  if exists (select 1 from public.clients x where lower(btrim(x.owner_email)) = em) then
    raise exception 'This email already belongs to a company. Contact support@adflo.pro.' using errcode = '23505';
  end if;
  insert into public.clients (name, status, plan, seats_limit, owner_name, owner_email, started_on, created_by, self_serve, trial_ends_at)
  values (co, 'trial', 'adflo', 1, nm, em, current_date, uid, true, now() + interval '14 days') returning * into c;
  -- The workspace is created the same way activate_trial_workspace always did: provisioning switched on for this transaction only.
  perform set_config('adflo.provisioning', 'on', true);
  insert into public.workspaces (name, created_by) values (left(co, 80), uid) returning id into ws;
  perform set_config('adflo.provisioning', 'off', true);
  update public.clients set workspace_id = ws where id = c.id returning * into c;
  insert into public.workspace_members (workspace_id, user_id, role, display_name, email) values (ws, uid, 'owner', nm, em);
  insert into public.document_folders (workspace_id, name, color, is_system, default_category, created_by) values
    (ws, 'Invoices', 'violet', true, 'invoice', uid), (ws, 'Receipts', 'emerald', true, 'receipt', uid),
    (ws, 'Tax Documents', 'amber', true, 'tax', uid), (ws, 'Contracts', 'blue', true, 'contract', uid),
    (ws, 'HR Documents', 'rose', true, 'hr', uid), (ws, 'Insurance', 'sky', true, 'insurance', uid);
  perform public.dms_audit_write(ws, 'workspace.created', 'workspace', ws, jsonb_build_object('name', co, 'self_serve', true));
  return query select c.id, c.trial_ends_at;
end $$;
revoke all on function public.start_trial(text, text) from public, anon;
grant execute on function public.start_trial(text, text) to authenticated;

-- A trial now has its workspace from the start, so activation only has to prove the caller owns the trial. The owner check
-- comes before the early return, so a stranger cannot learn anything from it. Kept for trials started before this change.
create or replace function public.activate_trial_workspace(p_client uuid, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.clients; em text; ws uuid;
begin
  select * into c from public.clients where id = p_client for update;
  if not found or not c.self_serve then raise exception 'Not a trial account.' using errcode = 'P0002'; end if;
  select lower(btrim(u.email)) into em from auth.users u where u.id = p_user and u.email_confirmed_at is not null;
  if em is null or em <> lower(btrim(c.owner_email)) then raise exception 'That account does not own this trial.' using errcode = '42501'; end if;
  if c.workspace_id is not null then return c.workspace_id; end if;
  if c.stripe_subscription_id is null or coalesce(c.billing_status, '') not in ('active', 'trialing', 'past_due') then
    raise exception 'Payment has not been confirmed yet.' using errcode = '42501';
  end if;
  perform set_config('adflo.provisioning', 'on', true); -- this transaction only
  insert into public.workspaces (name, created_by) values (c.name, p_user) returning id into ws;
  perform set_config('adflo.provisioning', 'off', true);
  update public.clients set workspace_id = ws, status = 'active', trial_ends_at = null where id = c.id;
  insert into public.workspace_members (workspace_id, user_id, role, display_name, email) values (ws, p_user, 'owner', c.owner_name, em);
  insert into public.document_folders (workspace_id, name, color, is_system, default_category, created_by) values
    (ws, 'Invoices', 'violet', true, 'invoice', p_user), (ws, 'Receipts', 'emerald', true, 'receipt', p_user),
    (ws, 'Tax Documents', 'amber', true, 'tax', p_user), (ws, 'Contracts', 'blue', true, 'contract', p_user),
    (ws, 'HR Documents', 'rose', true, 'hr', p_user), (ws, 'Insurance', 'sky', true, 'insurance', p_user);
  perform public.dms_audit_write(ws, 'workspace.created', 'workspace', ws, jsonb_build_object('name', c.name, 'self_serve', true));
  return ws;
end $$;
revoke all on function public.activate_trial_workspace(uuid, uuid) from public, anon, authenticated;
grant execute on function public.activate_trial_workspace(uuid, uuid) to service_role;
