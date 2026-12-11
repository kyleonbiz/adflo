-- One free trial per business, and a first-party count of the steps before sign-up.
--
-- 1. Trials: the same mailbox written another way (name+tag@gmail.com, na.me@gmail.com) is the same person, so it cannot start a
--    second trial, and throwaway-mail domains are turned away. The company-name check and the one-trial-per-email check stay.
-- 2. Funnel: anonymous daily counters for the public steps (landing visit, demo opened, sign-up page viewed). No cookie, no
--    address, no identifier is stored: only "this event happened on this day, n times". Later steps (trial started, records
--    added, paid) are read from the accounts themselves.

create or replace function public.normalize_email(e text)
returns text language sql immutable set search_path = '' as $$
  select case
    when lower(split_part(btrim(e), '@', 2)) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(lower(btrim(e)), '@', 1), '+', 1), '.', '') || '@gmail.com'
    else split_part(split_part(lower(btrim(e)), '@', 1), '+', 1) || '@' || lower(split_part(btrim(e), '@', 2))
  end
$$;

create or replace function public.is_disposable_email(e text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(split_part(btrim(e), '@', 2)) = any (array[
    'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com', 'tempmail.com', 'temp-mail.org',
    'yopmail.com', 'trashmail.com', 'throwawaymail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc'
  ])
$$;

create table if not exists public.funnel_counts (
  day date not null,
  event text not null check (event in ('visit', 'demo_open', 'signup_view')),
  n bigint not null default 0,
  primary key (day, event)
);
alter table public.funnel_counts enable row level security; -- no policies: only the server's service role reads or writes it

create or replace function public.funnel_bump(p_event text)
returns void language sql security definer set search_path = '' as $$
  insert into public.funnel_counts (day, event, n) values ((now() at time zone 'utc')::date, p_event, 1)
  on conflict (day, event) do update set n = public.funnel_counts.n + 1
$$;
revoke all on function public.funnel_bump(text) from public, anon, authenticated;
grant execute on function public.funnel_bump(text) to service_role;
grant select on public.funnel_counts to service_role;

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
  if exists (select 1 from public.clients x where lower(btrim(x.owner_email)) = em) or exists (
    select 1 from public.clients x where x.self_serve and public.normalize_email(x.owner_email) = public.normalize_email(em)
  ) then
    raise exception 'This email already belongs to a company. Contact support@adflo.pro.' using errcode = '23505';
  end if;
  if public.is_disposable_email(em) then
    raise exception 'Use your business email address to start a trial.' using errcode = '22023';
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
