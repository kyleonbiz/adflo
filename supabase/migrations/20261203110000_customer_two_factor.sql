-- Optional two-factor sign-in for customers (an authenticator app), enforced where the data lives.
--
-- A person who has turned it on (a verified authenticator factor) can only reach workspace data in a session that has passed the
-- code check (aal2). A password alone is no longer enough, even through the API. Someone who has not turned it on is unchanged.
-- Staff already have this for the Control center (staff_role); this is the same rule for the client app.
--
-- Every table policy, storage policy and data function asks dms_has_role, so one change covers them all (the same way the
-- suspend lock works). dms_role is left alone: it still says who belongs to a workspace, which the "enter your code" screen needs.

-- True when the person has no authenticator turned on, or has just entered its code. Internal: only other functions call it.
create or replace function public.mfa_satisfied()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.factor_type = 'totp' and f.status = 'verified')
$$;
revoke all on function public.mfa_satisfied() from public, anon, authenticated;
grant execute on function public.mfa_satisfied() to service_role;

create or replace function public.dms_has_role(ws uuid, min_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (case public.dms_role(ws) when 'viewer' then 0 when 'editor' then 1 when 'admin' then 2 when 'owner' then 3 end)
    >=
    (case min_role when 'viewer' then 0 when 'editor' then 1 when 'admin' then 2 when 'owner' then 3 end),
    false) and not public.workspace_suspended(ws) and public.mfa_satisfied()
$$;
