-- Addresses that asked not to receive AdFlo launch or marketing email (the unsubscribe link on those emails).
-- Only server code with the service role reads or writes this table: RLS is on and no policy is granted to anyone else.
create table if not exists public.marketing_unsubscribes (
  email text primary key check (email = lower(btrim(email)) and length(email) between 3 and 254),
  unsubscribed_at timestamptz not null default now(),
  source text not null default 'link'
);

alter table public.marketing_unsubscribes enable row level security;
