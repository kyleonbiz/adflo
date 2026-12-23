-- Tests for 20261228100000_revoke_funnel_launch_grants.sql: tables the server alone uses hold no privileges for anon or authenticated.
-- Run through run.sh after rls.sql (uses its t.* helpers).
\set ON_ERROR_STOP 1
\set QUIET 1
select t.ok('anon holds no privilege on funnel_counts',
  not has_table_privilege('anon', 'public.funnel_counts', 'select,insert,update,delete'));
select t.ok('authenticated holds no privilege on funnel_counts',
  not has_table_privilege('authenticated', 'public.funnel_counts', 'select,insert,update,delete'));
select t.ok('anon holds no privilege on launch_list_signups',
  not has_table_privilege('anon', 'public.launch_list_signups', 'select,insert,update,delete'));
select t.ok('authenticated holds no privilege on launch_list_signups',
  not has_table_privilege('authenticated', 'public.launch_list_signups', 'select,insert,update,delete'));
\echo ALL SERVER ONLY TABLES PASSED
