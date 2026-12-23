-- funnel_counts and launch_list_signups are read and written only by the server's service role. Both have row-level security on
-- with no policies, so the signed-out and signed-in roles could already read nothing, but they still held table privileges
-- from Supabase's default grants. Take those away so the safe state does not rest on row-level security alone.
-- Nothing in the app uses these tables with the anon or authenticated role. Running this again is harmless.
revoke all on public.funnel_counts from anon, authenticated;
revoke all on public.launch_list_signups from anon, authenticated;
