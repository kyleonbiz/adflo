-- The 90-day Facebook calendar: each post belongs to one calendar day (its slot), carries the spec of its picture, and records the look it was published with.
alter table public.facebook_posts add column if not exists slot text check (slot ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
alter table public.facebook_posts add column if not exists card jsonb;
alter table public.facebook_posts add column if not exists visual text check (char_length(visual) <= 80);
-- One post per calendar day. Posts made by hand outside the calendar have no slot.
create unique index if not exists facebook_posts_slot_key on public.facebook_posts (slot) where slot is not null;
