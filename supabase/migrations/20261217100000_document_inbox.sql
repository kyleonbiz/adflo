-- Document inbox: each workspace gets a private email address; documents mailed to it wait here until someone files them in
-- E-Files or dismisses them. Nothing reaches E-Files by itself.
--
--  * workspace_inbox: the workspace's secret address token. Members can read it; only the server (service role) writes it.
--  * inbox_items: one received email (sender, subject, text and the attachments' names, sizes and storage keys).
--  * storage bucket "inbox": the attachments. Private, with no policies: only the server reads or writes it, after checking membership.

create table public.workspace_inbox (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  token text not null unique check (token ~ '^[a-z0-9]{12,32}$'),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- The sending service's message id: the same message delivered twice is stored once.
  message_id text not null default '' check (char_length(message_id) <= 300),
  received_at timestamptz not null default now(),
  from_email text not null default '' check (char_length(from_email) <= 320),
  from_name text not null default '' check (char_length(from_name) <= 200),
  subject text not null default '' check (char_length(subject) <= 300),
  body text not null default '' check (char_length(body) <= 20000),
  -- [{ "name": text, "size": int, "type": text, "key": text }] for stored files, plus "skipped": [text] for ones not kept.
  attachments jsonb not null default '[]' check (jsonb_typeof(attachments) = 'array' and octet_length(attachments::text) <= 20000),
  skipped jsonb not null default '[]' check (jsonb_typeof(skipped) = 'array' and octet_length(skipped::text) <= 4000),
  status text not null default 'new' check (status in ('new', 'filed', 'dismissed')),
  handled_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null
);
create unique index inbox_items_message_idx on public.inbox_items (workspace_id, message_id) where message_id <> '';
create index inbox_items_recent_idx on public.inbox_items (workspace_id, received_at desc);
create index inbox_items_handled_by_idx on public.inbox_items (handled_by) where handled_by is not null;

alter table public.workspace_inbox enable row level security;
alter table public.inbox_items enable row level security;

revoke all on public.workspace_inbox, public.inbox_items from anon, authenticated;
grant select on public.workspace_inbox, public.inbox_items to authenticated;
grant all on public.workspace_inbox, public.inbox_items to service_role;

create policy inbox_select on public.workspace_inbox for select to authenticated
  using (public.dms_has_role(workspace_id, 'editor'));
create policy inbox_items_select on public.inbox_items for select to authenticated
  using (public.dms_has_role(workspace_id, 'editor'));
-- No insert, update or delete policy: the server writes through the service role, after checking who is asking.

-- Private bucket for the attachments. No object policies, so signed-in users cannot touch it directly.
insert into storage.buckets (id, name, public, file_size_limit)
values ('inbox', 'inbox', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
