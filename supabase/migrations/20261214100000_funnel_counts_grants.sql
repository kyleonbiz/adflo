-- The funnel counters are written and read only by the server's service role. Row security already blocks other
-- roles, but TRUNCATE ignores row security, and the platform's default grants let the API roles truncate the table.
-- Take those grants away, as the other server-only tables already do (see 20261207130000_marketing_unsubscribes_grants).
revoke all on public.funnel_counts from public, anon, authenticated;
