-- The three write privileges with no matching policy stay revoked.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
select t.ok('signed-in users cannot insert into documents', not has_table_privilege('authenticated', 'public.documents', 'insert'));
select t.ok('signed-in users cannot update document_tags', not has_table_privilege('authenticated', 'public.document_tags', 'update'));
select t.ok('signed-in users cannot update document_tag_assignments', not has_table_privilege('authenticated', 'public.document_tag_assignments', 'update'));
select t.ok('documents still allows select, update and delete', has_table_privilege('authenticated', 'public.documents', 'select') and has_table_privilege('authenticated', 'public.documents', 'update') and has_table_privilege('authenticated', 'public.documents', 'delete'));
select t.ok('tags still allow insert and delete', has_table_privilege('authenticated', 'public.document_tags', 'insert') and has_table_privilege('authenticated', 'public.document_tags', 'delete'));
\echo ALL INERT GRANT TESTS PASSED
