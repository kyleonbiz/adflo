-- The "you haven't been back" email: when it went to a self-serve trial's owner (once), and the last time that person was seen.
-- "Seen" is the newest of their last sign-in and their newest session refresh, which moves whenever the app is open in a browser,
-- even with no new sign-in. Only the server's service role can ask.

alter table public.clients add column if not exists trial_inactive_sent_at timestamptz;

create or replace function public.trial_last_seen(p_user uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest(
    (select u.last_sign_in_at from auth.users u where u.id = p_user),
    (select max(greatest(s.refreshed_at, s.updated_at, s.created_at)) from auth.sessions s where s.user_id = p_user)
  )
$$;
revoke all on function public.trial_last_seen(uuid) from public, anon, authenticated;
grant execute on function public.trial_last_seen(uuid) to service_role;
