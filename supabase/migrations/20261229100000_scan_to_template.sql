-- Scan to Template: a business's own forms as fillable templates, and the paperwork filled in from them.
-- They are workspace records like the other services, so access is unchanged: members read; editors and above write.
-- The scanned files themselves are E-Files documents.
alter table public.workspace_records drop constraint workspace_records_kind_check;
alter table public.workspace_records add constraint workspace_records_kind_check check (kind in (
  'licenses', 'projects', 'invoices', 'vendors', 'contacts', 'equipment', 'people', 'expenses', 'supplies', 'forms', 'submissions',
  'scantemplates', 'paperwork', 'todos', 'reminders', 'signing', 'packets', 'schedules', 'projecttypes',
  'settings', 'setup', 'chains'));

alter table public.workspace_record_sets drop constraint workspace_record_sets_kind_check;
alter table public.workspace_record_sets add constraint workspace_record_sets_kind_check check (kind in (
  'licenses', 'projects', 'invoices', 'vendors', 'contacts', 'equipment', 'people', 'expenses', 'supplies', 'forms', 'submissions',
  'scantemplates', 'paperwork', 'todos', 'reminders', 'signing', 'packets', 'schedules', 'projecttypes',
  'settings', 'setup', 'chains'));
