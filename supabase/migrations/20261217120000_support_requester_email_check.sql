-- The client_support migration declared a 320-character limit on support_tickets.requester_email, but live was
-- missing that check (schema drift). Every existing row is within the limit, so this constraint cannot fail.
alter table public.support_tickets
  drop constraint if exists support_tickets_requester_email_check,
  add constraint support_tickets_requester_email_check check (char_length(requester_email) <= 320);
