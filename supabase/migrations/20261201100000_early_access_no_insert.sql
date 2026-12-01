-- Nobody signs in to add themselves to the pre-release list: sign-ups are written only by the server, with the service role. The signed-in role
-- kept the platform's default INSERT privilege on the table; row-level security already refused it (there is no insert policy), but a missing
-- policy should not be the only thing standing in the way. Now the grants match the policies: select, update and delete, each behind staff.
revoke insert on public.early_access_signups from anon, authenticated;
