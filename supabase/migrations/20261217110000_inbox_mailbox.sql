-- Connect a real mailbox (Gmail or Outlook) to the Inbox, so documents sent to the customer's own email address show up
-- without a made-up forwarding address, and replies go out from that same address.
--
--  * workspace_mailboxes: at most one connected mailbox per workspace. The refresh token is stored encrypted (AES-256-GCM, key in
--    the server's environment), and nothing but the server (service role) can read this table.
--  * inbox_items: remembers where a message came from and which provider thread it belongs to, so a reply can be threaded.

create table public.workspace_mailboxes (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null check (char_length(email) between 3 and 320),
  refresh_token_enc text not null check (char_length(refresh_token_enc) <= 4000),
  -- Only mail received after this moment (milliseconds since 1970) is pulled in. Moves forward after each check.
  synced_until_ms bigint not null,
  status text not null default 'connected' check (status in ('connected', 'needs_reconnect')),
  connected_by uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  last_error text not null default '' check (char_length(last_error) <= 300)
);
create index workspace_mailboxes_connected_by_idx on public.workspace_mailboxes (connected_by) where connected_by is not null;

alter table public.workspace_mailboxes enable row level security;
revoke all on public.workspace_mailboxes from anon, authenticated;
grant all on public.workspace_mailboxes to service_role;
-- No policies and no grants for signed-in users: the server reads and writes it after checking who is asking.

alter table public.inbox_items
  add column source text not null default 'forward' check (source in ('forward', 'google', 'microsoft')),
  add column thread_ref text not null default '' check (char_length(thread_ref) <= 300),
  add column replied_at timestamptz;
