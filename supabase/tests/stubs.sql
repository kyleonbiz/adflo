-- Minimal stand-ins for the parts of Supabase the migrations depend on.
-- Used ONLY by supabase/tests/run.sh against a throwaway local Postgres.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists extensions;
create schema if not exists auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb not null default '{}', last_sign_in_at timestamptz, created_at timestamptz not null default now());
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, factor_type text not null default 'totp', status text not null default 'verified');
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null, refreshed_at timestamp, updated_at timestamptz, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

create schema if not exists storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id),
  name text, owner uuid, metadata jsonb, created_at timestamptz default now());
alter table storage.objects enable row level security;

grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, service_role;
-- Supabase gives every new table in public all privileges for anon, authenticated and service_role. Mirror that, so
-- the tests see what a real project sees and a migration that forgets to narrow the grants is caught.
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
-- The same goes for functions: Supabase lets anon, authenticated and service_role run every new function in public
-- (on top of the PostgreSQL default that lets everyone run it). Mirror that, so a migration that forgets to revoke
-- execute from anon or authenticated is caught here instead of only on a real project.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
