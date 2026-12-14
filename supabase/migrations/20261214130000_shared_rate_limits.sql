-- A rate limiter that every server instance shares. The app's in-memory limiter counts each serverless instance
-- separately; this keeps one fixed-window counter per key in the database, used by the public routes.
-- Only the server's service role may touch it. Old counters are dropped as the limiter runs.

create table if not exists public.rate_limit_hits (
  key text primary key check (char_length(key) between 1 and 200),
  window_start timestamptz not null,
  hits integer not null check (hits >= 0)
);
alter table public.rate_limit_hits enable row level security; -- no policies: the service role is the only user
revoke all on public.rate_limit_hits from public, anon, authenticated;
grant all on public.rate_limit_hits to service_role;

-- Counts one hit for `p_key` and says whether it is within `p_max` hits per `p_window_seconds`.
create or replace function public.rate_limit_hit(p_key text, p_max integer, p_window_seconds integer)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare r public.rate_limit_hits; win interval := make_interval(secs => p_window_seconds);
begin
  if p_key is null or p_max < 1 or p_window_seconds < 1 then raise exception 'bad_rule' using errcode = '22023'; end if;
  insert into public.rate_limit_hits as h (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when h.window_start <= now() - win then now() else h.window_start end,
    hits = case when h.window_start <= now() - win then 1 else h.hits + 1 end
  returning * into r;
  if random() < 0.01 then
    delete from public.rate_limit_hits where window_start < now() - interval '1 day';
  end if;
  allowed := r.hits <= p_max;
  retry_after_seconds := case when allowed then 0
    else greatest(1, ceil(extract(epoch from (r.window_start + win - now())))::integer) end;
  return next;
end $$;
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
