-- Creating an account means agreeing to the Terms, and AdFlo keeps a record of it.
--
-- The sign-up form has a required box. It sends terms_accepted = true with the new account, and the database now refuses a sign-up
-- that does not carry it (after the invitation checks, so the messages people already see do not change). When the account is
-- created the database writes one line per document it agreed to, with the version that was in force that day and the time. The
-- time and the versions are the database's to say, never the browser's. The record is kept even if the account is later deleted.
--
-- Staff (billing and up) can read it. Nobody else can see or change it.

create table public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text not null check (char_length(email) <= 254),
  document text not null check (char_length(document) between 1 and 120),
  version integer,
  effective_date date,
  accepted_at timestamptz not null default now(),
  source text not null default 'signup' check (source in ('signup'))
);
create index terms_acceptances_user_idx on public.terms_acceptances (user_id);
create index terms_acceptances_email_idx on public.terms_acceptances (email);

alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;
grant all on public.terms_acceptances to service_role;
create policy terms_acceptances_read on public.terms_acceptances for select to authenticated using (public.is_staff('billing'));

create or replace function public.auth_signup_must_match()
returns trigger language plpgsql security definer set search_path = '' as $$
declare em text := lower(trim(coalesce(new.email, '')));
begin
  if coalesce(current_setting('adflo.test_fixture', true), '') = 'on' then return new; end if;
  if em ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(em) <= 254 and (
       public.signup_is_open()
    or exists (select 1 from public.staff_members s where lower(s.email) = em)
    or exists (select 1 from public.workspace_invites i where i.email = em and i.accepted_at is null and i.expires_at > now()
               and (not i.needs_confirm or i.confirmed_at is not null))
  ) then
    if coalesce(new.raw_user_meta_data ->> 'terms_accepted', '') <> 'true' then
      raise exception 'terms_not_accepted: agree to the terms to create an account' using errcode = '42501';
    end if;
    return new;
  end if;
  raise exception 'signup_not_invited: sign-up is by invitation only' using errcode = '42501';
end $$;

-- One line per document agreed to: the newest version of each that has taken effect (the same rule the public pages use).
create or replace function public.auth_signup_record_terms()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'terms_accepted', '') <> 'true' then return new; end if;
  insert into public.terms_acceptances (user_id, email, document, version, effective_date)
  select new.id, lower(trim(coalesce(new.email, ''))), d.title, t.version, t.effective_date
  from (values ('Terms of Service'), ('Subscription & Billing Terms'), ('Acceptable Use Policy'), ('Privacy Policy')) as d(title)
  left join lateral (
    select a.version, a.effective_date from public.agreement_templates a
    where a.title = d.title and a.effective_date <= (now() at time zone 'utc')::date and char_length(btrim(a.body)) > 20
    order by a.version desc limit 1
  ) t on true;
  return new;
end $$;
revoke all on function public.auth_signup_record_terms() from public, anon, authenticated;
create trigger auth_signup_record_terms after insert on auth.users for each row execute function public.auth_signup_record_terms();
