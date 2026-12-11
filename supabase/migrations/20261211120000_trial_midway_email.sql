-- The mid-trial summary email: when it went to a self-serve trial's owner. Claimed by the daily job the same way as the
-- ending and ended emails, so a rerun never sends it twice.
alter table public.clients add column if not exists trial_midway_sent_at timestamptz;
