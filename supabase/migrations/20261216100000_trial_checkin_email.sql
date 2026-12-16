-- The day-7 check-in email (a short note asking how the trial is going): when it went to a self-serve trial's owner, once.
alter table public.clients add column if not exists trial_checkin_sent_at timestamptz;
