-- Exact 72-hour payment cut-off. The daily job suspends and emails an overdue client, but it only runs once a day, so the
-- lock itself now also checks the clock: a client whose subscription has been past due or unpaid for 72 hours counts as
-- switched off the moment the 72nd hour passes. The job then records it (status, auto_suspended_at) and sends the notice.
-- A client staff have lifted (auto_suspended_at set) is not locked again by this rule until payment recovers and lapses anew.
-- Nothing is deleted. Payment recovering clears past_due_since (the Stripe webhook), which unlocks at once.

create or replace function public.workspace_suspended(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    where c.workspace_id = ws and (
      c.status in ('suspended', 'cancelled')
      or (c.status = 'active' and c.auto_suspended_at is null and c.billing_status in ('past_due', 'unpaid')
          and c.past_due_since is not null and c.past_due_since <= now() - interval '72 hours')
    )
  )
$$;
revoke all on function public.workspace_suspended(uuid) from public, anon, authenticated;
grant execute on function public.workspace_suspended(uuid) to service_role;

-- The "account paused" screen follows the same rule.
create or replace function public.workspace_standing(p_workspace uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when public.dms_role(p_workspace) is null then null
    else coalesce(
      (select c.status from public.clients c where c.workspace_id = p_workspace and c.status in ('suspended', 'cancelled') limit 1),
      case when public.workspace_suspended(p_workspace) then 'suspended' end,
      'ok') end
$$;
revoke all on function public.workspace_standing(uuid) from public, anon;
grant execute on function public.workspace_standing(uuid) to authenticated;
