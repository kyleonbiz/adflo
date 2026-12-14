-- Workspace switching and leaving, the document text function, the funnel counter grants and the shared rate limiter.
-- Included after rls.sql (uses its t.* helpers).
\set ann '''00000000-0000-4000-8000-0000000000e1'''
\set ben '''00000000-0000-4000-8000-0000000000e2'''
\set cal '''00000000-0000-4000-8000-0000000000e3'''

reset role;
insert into auth.users (id, email, email_confirmed_at) values
  (:ann, 'ann@sw.test', now()), (:ben, 'ben@sw.test', now()), (:cal, 'cal@sw.test', now());

select t.as_user(:ann);
select public.create_workspace('Ann Roofing', 'Ann', 'ann@sw.test') as ws1 \gset
select t.as_user(:ben);
select public.create_workspace('Ben Plumbing', 'Ben', 'ben@sw.test') as ws2 \gset
reset role;
insert into public.workspace_members (workspace_id, user_id, role, display_name, email) values (:'ws2', :ann, 'editor', 'Ann', 'ann@sw.test');

-- ------------------------------------------------------------ switching and leaving
select t.as_user(:ann);
select t.ok('a person sees every workspace they belong to, with their role in each',
  t.count(format($q$select 1 from public.dms_my_workspaces() where workspace_id in (%L, %L)$q$, :'ws1', :'ws2')) = 2);
select t.ok('and the role for the shared one is editor',
  (select role from public.dms_my_workspaces() where workspace_id = :'ws2') = 'editor');
select t.fails('the last owner cannot leave their workspace', format($q$select public.dms_leave_workspace(%L)$q$, :'ws1'), 'last_owner');
select public.dms_leave_workspace(:'ws2');
select t.ok('after leaving, the workspace is no longer listed',
  t.count(format($q$select 1 from public.dms_my_workspaces() where workspace_id = %L$q$, :'ws2')) = 0);

reset role;
select t.ok('the leave is written to the audit trail',
  t.count(format($q$select 1 from public.audit_logs where workspace_id = %L and action = 'member.left'$q$, :'ws2')) = 1);
select t.ok('the workspace keeps its owner', t.count(format($q$select 1 from public.workspace_members where workspace_id = %L and role = 'owner'$q$, :'ws2')) = 1);

select t.as_user(:cal);
select t.fails('someone outside a workspace cannot leave it', format($q$select public.dms_leave_workspace(%L)$q$, :'ws1'), 'not_found');

-- ------------------------------------------------------------ document text through its function
reset role;
insert into public.documents (workspace_id, original_name, display_name, mime_type, size_bytes, status, content_status, content_text)
  values (:'ws1', 'quote.docx', 'Quote', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 1, 'ready', 'indexed', 'Quote for the north roof, 40 squares')
  returning id as doc \gset

select t.as_user(:ann);
select t.ok('the owner can read a document''s text through the text function',
  (select public.dms_document_text(:'ws1', :'doc')) = 'Quote for the north roof, 40 squares');
select t.ok('search over the text still works', t.count(format($q$select 1 from public.dms_query_documents(%L,'all',null,'north roof',null,null,null,'newest',1,10)$q$, :'ws1')) = 1);
select t.as_user(:cal);
select t.ok('someone outside the workspace gets no text', (select public.dms_document_text(:'ws1', :'doc')) is null);

-- ------------------------------------------------------------ server-only tables and the shared limiter
reset role;
select t.ok('the funnel counters are not truncatable by the API roles',
  not has_table_privilege('authenticated', 'public.funnel_counts', 'truncate') and not has_table_privilege('anon', 'public.funnel_counts', 'truncate'));

select t.as_user(:ann);
select t.fails('a client cannot use the shared rate limiter', $$select * from public.rate_limit_hit('probe', 1, 60)$$, 'permission denied');
reset role;
select t.ok('within the limit, hits are allowed',
  (select allowed from public.rate_limit_hit('test-key', 2, 60)) and (select allowed from public.rate_limit_hit('test-key', 2, 60)));
select t.ok('past the limit, hits are refused with a wait',
  (select not allowed and retry_after_seconds between 1 and 60 from public.rate_limit_hit('test-key', 2, 60)));
select t.ok('other keys have their own counter', (select allowed from public.rate_limit_hit('other-key', 2, 60)));
select t.fails('a rule must make sense', $$select * from public.rate_limit_hit('bad', 0, 60)$$, 'bad_rule');

reset role;
\echo ALL WORKSPACE SWITCH TEXT RATE TESTS PASSED
