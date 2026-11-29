-- A Warranties folder in E-Files: a new document category ('warranty'), a standard Warranties folder for every new
-- workspace, and one for every workspace that already exists. Built the same way as the Licenses folder.
--
-- 1. The two category checks gain 'warranty'.
-- 2. The functions that make a new workspace's standard folders (create_workspace, control_provision_workspace) get the Warranties
--    folder, and the document search function (dms_query_documents) learns to match the word "warranty". They are changed in place
--    from their current definitions, and only if they have not been changed already.
-- 3. Every workspace without a Warranties folder gets one. A workspace that already made its own folder with that name keeps it.

alter table public.document_folders drop constraint if exists document_folders_default_category_check;
alter table public.document_folders add constraint document_folders_default_category_check
  check (default_category in ('invoice', 'receipt', 'tax', 'contract', 'hr', 'insurance', 'license', 'warranty', 'other'));
alter table public.documents drop constraint if exists documents_category_check;
alter table public.documents add constraint documents_category_check
  check (category in ('invoice', 'receipt', 'tax', 'contract', 'hr', 'insurance', 'license', 'warranty', 'other'));

do $body$
declare def text; fixed text; r record;
begin
  for r in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('create_workspace', 'control_provision_workspace', 'dms_query_documents')
  loop
    def := pg_get_functiondef(r.oid);
    if r.proname = 'dms_query_documents' then
      fixed := replace(def, 'when ''license'' then ''license'' else ''other'' end', 'when ''license'' then ''license'' when ''warranty'' then ''warranty'' else ''other'' end');
    else
      fixed := regexp_replace(def, '\(ws, ''Licenses'', ''orange'', true, ''license'', (null|uid)\)', '(ws, ''Licenses'', ''orange'', true, ''license'', \1), (ws, ''Warranties'', ''slate'', true, ''warranty'', \1)');
    end if;
    if fixed is distinct from def then execute fixed; end if;
  end loop;
end $body$;

insert into public.document_folders (workspace_id, name, color, is_system, default_category, created_by)
select w.id, 'Warranties', 'slate', true, 'warranty', null
from public.workspaces w
where not exists (select 1 from public.document_folders f where f.workspace_id = w.id and lower(f.name) = 'warranties');
