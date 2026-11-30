-- The pre-release sign-up list is read and managed through the API (select, update and delete, each behind a staff policy), and written only by
-- the server with the service role. The signed-in role kept the platform's default TRUNCATE, REFERENCES and TRIGGER privileges on it, which
-- nothing needs: no other table gives them (see least_privilege_grants). Take them away.
revoke truncate, references, trigger on public.early_access_signups from anon, authenticated;
