-- The payment cut-off now warns first. cutoff_warning_sent_at: when the "your payment is overdue" email went out (once per lapse;
-- cleared when payment is healthy again). Also starts the 72-hour clock now for any client that is already past due or unpaid
-- but has no start time yet (they were past due before the cut-off existed).
alter table public.clients add column cutoff_warning_sent_at timestamptz;

update public.clients
set past_due_since = now()
where past_due_since is null and billing_status in ('past_due', 'unpaid') and status = 'active';
