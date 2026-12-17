-- The message ID of the AdFlo dashboard card in the Discord #dashboard channel, so the daily job edits the same card
-- rather than posting a new one. One row. Holds no client data. Written and read with the service role only.

create table public.discord_dashboard (
  id text primary key default 'main' check (id = 'main'),
  message_id text not null check (char_length(message_id) between 1 and 40),
  updated_at timestamptz not null default now()
);

alter table public.discord_dashboard enable row level security;
revoke all on public.discord_dashboard from public, anon, authenticated;
grant select, insert, update on public.discord_dashboard to service_role;
