-- Customer two-factor: once a person has turned on an authenticator app, the password alone no longer opens workspace data.
-- Reuses the Alpha Co workspace and people that rls.sql left behind.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\set dave '''00000000-0000-4000-8000-00000000000d'''
\set alice '''00000000-0000-4000-8000-00000000000a'''

reset role;
select id as wsa from public.workspaces where name = 'Alpha Co' \gset
select t.as_user(:dave);
select t.ok('without two-factor, a member reads the workspace as before', (select count(*) from public.document_folders where workspace_id = :'wsa') > 0);
reset role;
insert into auth.mfa_factors (user_id, factor_type, status) values (:dave, 'totp', 'unverified');
select t.as_user(:dave);
select t.ok('a half-finished setup (never verified) changes nothing', (select count(*) from public.document_folders where workspace_id = :'wsa') > 0);
reset role;
update auth.mfa_factors set status = 'verified' where user_id = :dave;

select t.as_user(:dave);
select t.ok('with two-factor on and only a password session, workspace data is closed', (select count(*) from public.document_folders where workspace_id = :'wsa') = 0);
select t.ok('...and so are the records and documents', (select count(*) from public.documents where workspace_id = :'wsa') = 0 and (select count(*) from public.workspace_records where workspace_id = :'wsa') = 0);
select t.ok('...but the person can still see that they belong, so the app can ask for the code', public.dms_role(:'wsa') is not null);
select t.fails('...and cannot write', format($$insert into public.document_folders (workspace_id, name, color, default_category) values (%L, 'Sneaky', 'violet', 'other')$$, :'wsa'), 'row-level security');

reset role;
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select t.as_user(:dave);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select t.ok('after entering the code (aal2) the workspace opens again', (select count(*) from public.document_folders where workspace_id = :'wsa') > 0);
reset role;
select set_config('request.jwt.claims', '', false);

select t.as_user(:alice);
select t.ok('another member who has not turned it on is not affected', (select count(*) from public.document_folders where workspace_id = :'wsa') > 0);
reset role;

delete from auth.mfa_factors where user_id = :dave;
select t.as_user(:dave);
select t.ok('turning it off restores a password-only session', (select count(*) from public.document_folders where workspace_id = :'wsa') > 0);
reset role;
select t.ok('the check cannot be called by a signed-in user', not has_function_privilege('authenticated', 'public.mfa_satisfied()', 'execute'));
\echo ALL TWO FACTOR TESTS PASSED
