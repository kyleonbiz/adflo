-- Free pre-release sign-ups from the public /early-access page. The server route writes them with the service role (the table has no
-- insert policy for anyone else); AdFlo staff read and manage them in Control center > Pre-release list.
create table public.early_access_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 200),
  name text not null check (length(name) between 1 and 120),
  company text not null default '' check (length(company) <= 160),
  type text not null check (length(type) <= 80),
  status text not null default 'new' check (status in ('new', 'invited')),
  created_at timestamptz not null default now(),
  invited_at timestamptz,
  unique (email)
);
alter table public.early_access_signups enable row level security;

create policy early_access_read on public.early_access_signups for select to authenticated using (public.is_staff('billing'));
create policy early_access_update on public.early_access_signups for update to authenticated
  using (public.is_staff('support')) with check (public.is_staff('support'));
create policy early_access_delete on public.early_access_signups for delete to authenticated using (public.is_staff('owner'));

revoke all on public.early_access_signups from anon;
grant select, update, delete on public.early_access_signups to authenticated;
