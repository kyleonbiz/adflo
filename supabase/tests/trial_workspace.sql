-- A free trial owns a real workspace. While it runs the owner can write; once it ends the workspace is read-only
-- (reads still work), the owner can still close it and cancel that, and a subscription puts writing back.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\set own '''ee100000-0000-4000-8000-0000000000a1'''

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values (:own, 'owner@trialws.test', now(), '{"terms_accepted": true}');
update public.signup_settings set open = true;
set adflo.test_fixture = off;

select t.as_user(:own::uuid);
select * from public.start_trial('Trial Works Co', 'Tina Trial');
reset role;

-- Customers cannot read the clients table, so the workspace id is looked up here and passed on.
select workspace_id as wsid from public.clients where owner_email = 'owner@trialws.test' \gset
select set_config('trialws.wsid', :'wsid', false);

select t.ok('the trial has its own workspace, linked to the client',
  (select c.workspace_id is not null and c.status = 'trial' from public.clients c where c.owner_email = 'owner@trialws.test'));
select t.ok('and the owner is its owner, with the standard folders',
  (select m.role = 'owner' from public.workspace_members m where m.workspace_id = :'wsid'::uuid and m.user_id = :own::uuid)
  and (select count(*) from public.document_folders f where f.workspace_id = :'wsid'::uuid and f.is_system) = 6);

-- While the trial runs, the owner can save a record.
select t.as_user(:own::uuid);
insert into public.workspace_records (workspace_id, kind, id, data)
  values (:'wsid'::uuid, 'licenses', 'trial-lic-1', '{"name":"Example license"}');
select t.ok('a running trial can save a record', (select count(*) from public.workspace_records where id = 'trial-lic-1') = 1);
reset role;

-- The trial runs out: the owner can still read, but cannot write.
update public.clients set trial_ends_at = now() - interval '1 minute' where owner_email = 'owner@trialws.test';
select t.as_user(:own::uuid);
select t.ok('an expired trial can still read its records',
  (select count(*) from public.workspace_records r where r.workspace_id = :'wsid'::uuid and r.id = 'trial-lic-1') = 1);
select t.fails('an expired trial cannot save a record',
  $$insert into public.workspace_records (workspace_id, kind, id, data) values (current_setting('trialws.wsid')::uuid, 'licenses', 'trial-lic-2', '{}')$$, 'row-level security');
-- An update to a record the expired trial cannot write matches no rows (row security), so it changes nothing.
update public.workspace_records set data = '{"name":"changed"}' where workspace_id = :'wsid'::uuid and id = 'trial-lic-1';
select t.ok('and the change did not happen', (select count(*) from public.workspace_records where id = 'trial-lic-1' and data->>'name' = 'Example license') = 1);
-- Closing the workspace (and cancelling it) is still the owner's choice.
select public.workspace_request_deletion(:'wsid'::uuid, 'Trial Works Co');
select t.ok('the owner can close the workspace after the trial ends',
  (select deletion_requested_at is not null from public.workspaces w where w.id = :'wsid'::uuid));
select public.workspace_cancel_deletion(:'wsid'::uuid);
select t.ok('and cancel it again', (select deletion_requested_at is null from public.workspaces w where w.id = :'wsid'::uuid));
reset role;

-- A subscription (status active) puts writing back, because the trial is no longer a trial.
update public.clients set status = 'active', stripe_subscription_id = 'sub_trialws', billing_status = 'active' where owner_email = 'owner@trialws.test';
select t.as_user(:own::uuid);
insert into public.workspace_records (workspace_id, kind, id, data)
  values (:'wsid'::uuid, 'licenses', 'trial-lic-3', '{}');
select t.ok('a subscribed workspace can save again', (select count(*) from public.workspace_records where id = 'trial-lic-3') = 1);
reset role;

-- A paused client still locks the whole workspace, expired trial or not.
update public.clients set status = 'suspended' where owner_email = 'owner@trialws.test';
select t.as_user(:own::uuid);
select t.ok('a paused workspace cannot be read, even by its owner',
  (select count(*) from public.workspace_records r where r.workspace_id = :'wsid'::uuid) = 0);
reset role;

select 'ALL TRIAL WORKSPACE TESTS PASSED';
