-- People (the roster of employees and crew): another service saved to the workspace. Access is unchanged: members read; editors and above write.
-- Credentials and certifications stay in Licenses, linked to a person, so no new table is needed.
alter table public.workspace_records drop constraint workspace_records_kind_check;
alter table public.workspace_records add constraint workspace_records_kind_check check (kind in (
  'licenses', 'projects', 'invoices', 'vendors', 'contacts', 'equipment', 'forms', 'submissions', 'people',
  'todos', 'reminders', 'signing', 'packets', 'schedules', 'projecttypes',
  'settings', 'setup', 'chains'));

alter table public.workspace_record_sets drop constraint workspace_record_sets_kind_check;
alter table public.workspace_record_sets add constraint workspace_record_sets_kind_check check (kind in (
  'licenses', 'projects', 'invoices', 'vendors', 'contacts', 'equipment', 'forms', 'submissions', 'people',
  'todos', 'reminders', 'signing', 'packets', 'schedules', 'projecttypes',
  'settings', 'setup', 'chains'));
