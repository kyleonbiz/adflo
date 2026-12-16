-- Launch list: people who asked to hear when AdFlo opens. Written by the server only (service role), so the table has
-- row-level security on and no policies: nobody signed in or anonymous can read or write it directly.
create table if not exists public.launch_list_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (length(email) between 3 and 200),
  name text not null default '' check (length(name) <= 120),
  role text not null default '' check (length(role) <= 40),
  created_at timestamptz not null default now()
);

alter table public.launch_list_signups enable row level security;
