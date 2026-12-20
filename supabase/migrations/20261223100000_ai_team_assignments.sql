-- AI operations team: the assignment board. Work Kyle (or one of the AI seats, with his approval) hands to a seat,
-- with a deadline and a result. Owner only: is_staff('owner') already requires the second factor, and nobody else
-- (support, billing, clients, anonymous) can read or write it. Inserts and updates are written to the staff audit log.
create table public.ai_team_assignments (
  id uuid primary key default gen_random_uuid(),
  agent text not null check (agent in ('operations', 'marketing', 'product', 'cfo', 'consultant')),
  title text not null check (char_length(title) between 1 and 140),
  brief text not null default '' check (char_length(brief) <= 4000),
  due_on date,
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  status text not null default 'todo' check (status in ('todo', 'doing', 'blocked', 'done')),
  requested_by text not null default 'kyle' check (requested_by in ('kyle', 'operations', 'marketing', 'product', 'cfo', 'consultant')),
  outcome text not null default '' check (char_length(outcome) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_team_assignments_open_idx on public.ai_team_assignments (status, due_on);
create index ai_team_assignments_created_by_idx on public.ai_team_assignments (created_by);

alter table public.ai_team_assignments enable row level security;
revoke all on public.ai_team_assignments from anon, authenticated;
grant select, insert, update, delete on public.ai_team_assignments to authenticated;
create policy ai_team_read on public.ai_team_assignments for select to authenticated using (public.is_staff('owner'));
create policy ai_team_insert on public.ai_team_assignments for insert to authenticated with check (public.is_staff('owner'));
create policy ai_team_update on public.ai_team_assignments for update to authenticated using (public.is_staff('owner')) with check (public.is_staff('owner'));
create policy ai_team_delete on public.ai_team_assignments for delete to authenticated using (public.is_staff('owner'));

create or replace function public.ai_team_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger ai_team_assignments_touch before update on public.ai_team_assignments for each row execute function public.ai_team_touch();
create trigger ai_team_assignments_audit after insert or update on public.ai_team_assignments for each row execute function public.staff_audit_generic('ai_team_assignment');
