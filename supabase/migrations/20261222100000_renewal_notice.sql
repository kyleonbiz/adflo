-- Renewal reminder: renewal_notice_for is the subscription period end the "your card will be charged" email went out for,
-- so each renewal is announced once. Nothing is cleared; a new period has a new end date.
alter table public.clients add column if not exists renewal_notice_for timestamptz;
