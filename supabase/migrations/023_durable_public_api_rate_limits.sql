-- Durable fixed-window throttling for anonymous public write endpoints.
create table if not exists public.public_api_rate_limits (
  scope text not null check (length(scope) between 1 and 64),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  hits integer not null check (hits > 0),
  expires_at timestamptz not null,
  primary key (scope, key_hash, window_started_at)
);

create index if not exists public_api_rate_limits_expires_idx
  on public.public_api_rate_limits (expires_at);

alter table public.public_api_rate_limits enable row level security;
revoke all on public.public_api_rate_limits from public, anon, authenticated;
grant all on public.public_api_rate_limits to service_role;

create or replace function public.consume_public_api_rate_limit(
  p_scope text,
  p_key_hash text,
  p_window_seconds integer,
  p_limit integer
)
returns table (allowed boolean, retry_after_seconds integer, remaining integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window_start timestamptz;
  v_hits integer;
  v_retry integer;
begin
  if p_scope is null or length(p_scope) not between 1 and 64
     or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}
    raise exception 'invalid rate limit arguments' using errcode = '22023';
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );

  insert into public.public_api_rate_limits as limits
    (scope, key_hash, window_started_at, hits, expires_at)
  values
    (p_scope, p_key_hash, v_window_start, 1,
     v_window_start + make_interval(secs => p_window_seconds + 60))
  on conflict (scope, key_hash, window_started_at)
  do update set hits = limits.hits + 1
    where limits.hits < p_limit
  returning hits into v_hits;

  delete from public.public_api_rate_limits
    where expires_at < v_now
      and (extract(epoch from v_now)::bigint % 100 = 0);

  if v_hits is null then
    v_retry := greatest(1, ceil(extract(epoch from
      (v_window_start + make_interval(secs => p_window_seconds) - v_now)
    ))::integer);
    return query select false, v_retry, 0;
  else
    return query select true, 0, greatest(0, p_limit - v_hits);
  end if;
end;
$$;

revoke all on function public.consume_public_api_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_api_rate_limit(text, text, integer, integer) to service_role;

     or p_window_seconds is null or p_window_seconds not between 1 and 86400
     or p_limit is null or p_limit not between 1 and 10000 then
    raise exception 'invalid rate limit arguments' using errcode = '22023';
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );

  insert into public.public_api_rate_limits as limits
    (scope, key_hash, window_started_at, hits, expires_at)
  values
    (p_scope, p_key_hash, v_window_start, 1,
     v_window_start + make_interval(secs => p_window_seconds + 60))
  on conflict (scope, key_hash, window_started_at)
  do update set hits = limits.hits + 1
    where limits.hits < p_limit
  returning hits into v_hits;

  delete from public.public_api_rate_limits
    where expires_at < v_now
      and (extract(epoch from v_now)::bigint % 100 = 0);

  if v_hits is null then
    v_retry := greatest(1, ceil(extract(epoch from
      (v_window_start + make_interval(secs => p_window_seconds) - v_now)
    ))::integer);
    return query select false, v_retry, 0;
  else
    return query select true, 0, greatest(0, p_limit - v_hits);
  end if;
end;
$$;

revoke all on function public.consume_public_api_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_api_rate_limit(text, text, integer, integer) to service_role;
