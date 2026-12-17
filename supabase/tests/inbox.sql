-- Document inbox: editors of a workspace can read its address and messages; nobody else can, and nobody can write through the API.
-- Runs after rls.sql (reuses its t.* helpers).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\set own '''ac000000-0000-4000-8000-0000000000c1'''
\set edt '''ac000000-0000-4000-8000-0000000000c2'''
\set vwr '''ac000000-0000-4000-8000-0000000000c3'''
\set out '''ac000000-0000-4000-8000-0000000000c4'''
\set ws '''ac000000-0000-4000-8000-0000000000d1'''
\set ws2 '''ac000000-0000-4000-8000-0000000000d2'''

reset role;
insert into auth.users (id, email) values (:own, 'ib-owner@x.test'), (:edt, 'ib-editor@x.test'), (:vwr, 'ib-viewer@x.test'), (:out, 'ib-out@x.test');
insert into public.workspaces (id, name, created_by) values (:ws, 'Inbox Co', null), (:ws2, 'Other Inbox Co', null);
insert into public.workspace_members (workspace_id, user_id, role, display_name, email) values
  (:ws, :own, 'owner', 'Olive Owner', 'ib-owner@x.test'), (:ws, :edt, 'editor', 'Edith Editor', 'ib-editor@x.test'),
  (:ws, :vwr, 'viewer', 'Vic Viewer', 'ib-viewer@x.test'), (:ws2, :out, 'owner', 'Otto Out', 'ib-out@x.test');

-- the server writes with the service role (here: the database owner)
insert into public.workspace_inbox (workspace_id, token) values (:ws, 'abcdefghjk23456789xy'), (:ws2, 'zyxwvutsrq98765432ab');
insert into public.inbox_items (workspace_id, message_id, from_email, subject, body, attachments) values
  (:ws, 'm1', 'a@x.test', 'Insurance', 'attached', '[{"name":"coi.pdf","size":5,"type":"application/pdf","key":"k"}]');
select t.fails('a token must look like a token', $$insert into public.workspace_inbox (workspace_id, token) values ('ac000000-0000-4000-8000-0000000000d2', 'SHORT')$$);
select t.fails('the same message is stored once', $$insert into public.inbox_items (workspace_id, message_id, subject) values ('ac000000-0000-4000-8000-0000000000d1', 'm1', 'again')$$, '23505');
select t.fails('a status must be one of the three', $$update public.inbox_items set status = 'weird'$$);
select t.fails('two workspaces cannot share a token', $$update public.workspace_inbox set token = 'abcdefghjk23456789xy' where workspace_id = 'ac000000-0000-4000-8000-0000000000d2'$$, '23505');

select t.as_user(:edt::uuid);
select t.ok('an editor reads the address', t.count('select 1 from public.workspace_inbox') = 1);
select t.ok('an editor reads the messages', t.count('select 1 from public.inbox_items') = 1);
select t.fails('an editor cannot write a message through the API', $$insert into public.inbox_items (workspace_id, subject) values ('ac000000-0000-4000-8000-0000000000d1', 'forged')$$);
select t.fails('an editor cannot change a message through the API', $$update public.inbox_items set status = 'filed'$$);
reset role;
select t.ok('...and nothing changed', (select status from public.inbox_items where message_id = 'm1') = 'new');

select t.as_user(:own::uuid);
select t.fails('an owner cannot rewrite the address through the API either', $$update public.workspace_inbox set token = 'abcdefghjk23456789zz'$$);
reset role;
select t.ok('...and the address is unchanged', (select token from public.workspace_inbox where workspace_id = :ws) = 'abcdefghjk23456789xy');

select t.as_user(:vwr::uuid);
select t.ok('a viewer sees no address', t.count('select 1 from public.workspace_inbox') = 0);
select t.ok('a viewer sees no mail', t.count('select 1 from public.inbox_items') = 0);

select t.as_user(:out::uuid);
select t.ok('another workspace sees only its own address', t.count('select 1 from public.workspace_inbox') = 1 and (select token from public.workspace_inbox) = 'zyxwvutsrq98765432ab');
select t.ok('another workspace sees none of this mail', t.count('select 1 from public.inbox_items') = 0);

select t.as_anon();
select t.fails('signed-out visitors read nothing', $$select 1 from public.inbox_items$$);
reset role;

-- connected mailboxes: only the server reads or writes them (they hold an encrypted sign-in)
insert into public.workspace_mailboxes (workspace_id, provider, email, refresh_token_enc, synced_until_ms) values (:ws, 'google', 'boss@x.test', 'v1.a.b.c', 1);
select t.fails('a mailbox provider must be google or microsoft', $$insert into public.workspace_mailboxes (workspace_id, provider, email, refresh_token_enc, synced_until_ms) values ('ac000000-0000-4000-8000-0000000000d2', 'yahoo', 'a@x.test', 'v1.a.b.c', 1)$$);
select t.fails('a workspace has one mailbox', $$insert into public.workspace_mailboxes (workspace_id, provider, email, refresh_token_enc, synced_until_ms) values ('ac000000-0000-4000-8000-0000000000d1', 'microsoft', 'a@x.test', 'v1.a.b.c', 1)$$, '23505');
select t.fails('a message source must be known', $$update public.inbox_items set source = 'carrier-pigeon'$$);
select t.as_user(:own::uuid);
select t.fails('even an owner cannot read the mailbox row through the API', $$select 1 from public.workspace_mailboxes$$);
select t.fails('...or write one', $$insert into public.workspace_mailboxes (workspace_id, provider, email, refresh_token_enc, synced_until_ms) values ('ac000000-0000-4000-8000-0000000000d1', 'google', 'a@x.test', 'x', 1)$$);
select t.as_anon();
select t.fails('signed-out visitors read no mailbox', $$select 1 from public.workspace_mailboxes$$);
reset role;

-- deleting the workspace removes its inbox rows
delete from public.workspaces where id = :ws2;
select t.ok('a deleted workspace takes its inbox with it', (select count(*) from public.workspace_inbox where workspace_id = :ws2) = 0);
delete from public.workspaces where id = :ws;
select t.ok('...and its connected mailbox', (select count(*) from public.workspace_mailboxes where workspace_id = :ws) = 0);
\echo ALL INBOX TESTS PASSED
