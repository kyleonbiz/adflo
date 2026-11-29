-- Automatic cut-off after 72 hours of no payment.
-- past_due_since: when Stripe first reported the subscription past due or unpaid; cleared as soon as payment is healthy again.
-- auto_suspended_at: set when the daily cut-off job suspends the client; cleared when payment recovers. While it is set, the job
-- does not suspend the client again, so staff can lift a suspension by hand without being overridden the next morning.
-- Written only by the Stripe webhook and the cut-off job (service role). Nothing is deleted when a client is cut off.
alter table public.clients
  add column past_due_since timestamptz,
  add column auto_suspended_at timestamptz;
