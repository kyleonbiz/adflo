-- Posts for AdFlo's own Facebook Page. The daily facebook-agent job writes drafts; staff approve, edit or reject them in
-- Control center > Social posts; approved posts are published once their time comes. Holds no client data.
create table public.facebook_posts (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (char_length(topic) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'draft' check (status in ('draft', 'approved', 'published', 'rejected', 'failed')),
  scheduled_for timestamptz,
  facebook_post_id text check (char_length(facebook_post_id) <= 80),
  error text check (char_length(error) <= 300),
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index facebook_posts_status_idx on public.facebook_posts (status, scheduled_for);
create index facebook_posts_reviewed_by_idx on public.facebook_posts (reviewed_by);

alter table public.facebook_posts enable row level security;
revoke all on public.facebook_posts from public, anon;
grant select, update on public.facebook_posts to authenticated;
grant select, insert, update on public.facebook_posts to service_role;

-- Staff read the queue; Owner and Support review it. Only the job (service role) creates drafts and marks posts published.
create policy facebook_posts_read on public.facebook_posts for select to authenticated using (public.is_staff());
create policy facebook_posts_review on public.facebook_posts for update to authenticated using (public.is_staff('support') and status in ('draft', 'approved', 'failed')) with check (public.is_staff('support') and status in ('draft', 'approved', 'rejected'));
