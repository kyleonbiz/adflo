-- Two editions of one platform. 'adflo' stays the AdFlo AI edition ($99, everything). New: 'adflo-standard', $69, the same
-- platform without the Claude assistant (Addy), OCR of photos or priority support. Existing clients stay on 'adflo'.
insert into public.plans (name, price_cents, seats_included, features)
values ('adflo-standard', 6900, 1, array[
  'documents','contacts','tasks','setup','licenses_basic','vendors','licenses','forms','invoices','projects','reporting',
  'versioning','assistant_rules','reporting_scheduled','certifications','activity'])
on conflict (lower(name)) do update set price_cents = excluded.price_cents, seats_included = excluded.seats_included,
  features = excluded.features, active = true;

-- A Standard workspace has the same 20 GB as AI (only ever raised).
create or replace function public.clients_plan_storage()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.workspace_id is not null and lower(new.plan) in ('adflo', 'adflo-standard') then
    update public.workspaces w set storage_quota_bytes = 21474836480
     where w.id = new.workspace_id and w.storage_quota_bytes < 21474836480;
  end if;
  return new;
end $$;
revoke all on function public.clients_plan_storage() from public, anon, authenticated;
