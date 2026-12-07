-- The unsubscribe list is for server code with the service role only. Row security already blocks anyone else; this also
-- takes the table grants away from the API roles, which the database checks in supabase/tests/open_items.sql require.
revoke all on public.marketing_unsubscribes from anon, authenticated;
