-- Hito 036: leased, race-safe and retryable public Storage cleanup.
-- Versioned only. Do not apply remotely without an explicitly authorized migration window.
alter table public.media_items
  add column if not exists public_storage_cleanup_lease_token uuid,
  add column if not exists public_storage_cleanup_lease_expires_at timestamptz,
  add column if not exists public_storage_cleanup_requested_at timestamptz,
  add column if not exists public_storage_cleanup_attempts integer not null default 0,
  add column if not exists public_storage_cleanup_next_attempt_at timestamptz;

update public.media_items
set public_storage_cleanup_requested_at = coalesce(public_storage_cleanup_requested_at, created_at, now()),
    public_storage_cleanup_next_attempt_at = coalesce(public_storage_cleanup_next_attempt_at, now() + interval '15 minutes')
where public_visible = false and public_storage_path is not null;

create index if not exists media_items_public_cleanup_due_idx
  on public.media_items(public_storage_cleanup_next_attempt_at, public_storage_cleanup_requested_at, created_at)
  where public_visible = false and public_storage_path is not null;

create or replace function public.guard_public_storage_cleanup_state()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.public_storage_path is null then
    new.public_storage_cleanup_lease_token := null;
    new.public_storage_cleanup_lease_expires_at := null;
    new.public_storage_cleanup_requested_at := null;
    new.public_storage_cleanup_attempts := 0;
    new.public_storage_cleanup_next_attempt_at := null;
    return new;
  end if;

  if new.public_visible is true and new.public_storage_cleanup_lease_token is not null then
    raise exception 'PUBLIC_STORAGE_CLEANUP_IN_PROGRESS';
  end if;

  if tg_op = 'INSERT' or old.public_storage_path is distinct from new.public_storage_path then
    new.public_storage_cleanup_lease_token := null;
    new.public_storage_cleanup_lease_expires_at := null;
    if new.public_visible is false then
      new.public_storage_cleanup_requested_at := clock_timestamp();
      new.public_storage_cleanup_next_attempt_at := clock_timestamp() + interval '15 minutes';
      new.public_storage_cleanup_attempts := 0;
    end if;
  elsif old.public_visible is true and new.public_visible is false then
    new.public_storage_cleanup_requested_at := clock_timestamp();
    new.public_storage_cleanup_next_attempt_at := clock_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists media_items_public_cleanup_guard on public.media_items;
create trigger media_items_public_cleanup_guard
before insert or update of public_storage_path, public_visible on public.media_items
for each row execute function public.guard_public_storage_cleanup_state();

create or replace function public.claim_pending_public_storage_cleanup(p_limit integer default 100)
returns table(media_id uuid, storage_path text, lease_token uuid, requested_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;
  return query
  with candidates as (
    select mi.id
    from public.media_items mi
    where mi.public_visible = false
      and mi.public_storage_path is not null
      and coalesce(mi.public_storage_cleanup_next_attempt_at, mi.created_at, now()) <= now()
      and (mi.public_storage_cleanup_lease_token is null
        or mi.public_storage_cleanup_lease_expires_at <= now())
    order by mi.public_storage_cleanup_requested_at nulls first, mi.created_at, mi.id
    for update skip locked
    limit p_limit
  ), claimed as (
    update public.media_items mi
    set public_storage_cleanup_lease_token = gen_random_uuid(),
        public_storage_cleanup_lease_expires_at = now() + interval '15 minutes',
        public_storage_cleanup_attempts = mi.public_storage_cleanup_attempts + 1
    from candidates c
    where mi.id = c.id
    returning mi.id, mi.public_storage_path, mi.public_storage_cleanup_lease_token,
      mi.public_storage_cleanup_requested_at
  )
  select c.id, c.public_storage_path, c.public_storage_cleanup_lease_token,
    c.public_storage_cleanup_requested_at from claimed c;
end;
$$;

create or replace function public.complete_public_storage_cleanup(
  p_media_id uuid, p_storage_path text, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_storage_path is null or p_lease_token is null then
    raise exception 'INVALID_CLEANUP_COMPLETION';
  end if;
  update public.media_items
  set public_storage_path = null
  where id = p_media_id and public_storage_path = p_storage_path
    and public_visible = false and public_storage_cleanup_lease_token = p_lease_token;
  return found;
end;
$$;

create or replace function public.release_public_storage_cleanup(
  p_media_id uuid, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_lease_token is null then raise exception 'INVALID_CLEANUP_RELEASE'; end if;
  update public.media_items
  set public_storage_cleanup_lease_token = null,
      public_storage_cleanup_lease_expires_at = null,
      public_storage_cleanup_next_attempt_at = now() + make_interval(
        secs => least(3600, 30 * (2 ^ least(public_storage_cleanup_attempts, 7))::integer)
      )
  where id = p_media_id and public_visible = false
    and public_storage_path is not null
    and public_storage_cleanup_lease_token = p_lease_token;
  return found;
end;
$$;

revoke all on function public.claim_pending_public_storage_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_public_storage_cleanup(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_public_storage_cleanup(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_pending_public_storage_cleanup(integer) to service_role;
grant execute on function public.complete_public_storage_cleanup(uuid,text,uuid) to service_role;
grant execute on function public.release_public_storage_cleanup(uuid,uuid) to service_role;

comment on column public.media_items.public_storage_cleanup_next_attempt_at is
  'New hidden path reservations receive a 15-minute grace period for the in-flight publication upload; revocations become immediately eligible.';

comment on function public.claim_pending_public_storage_cleanup(integer) is
  'Atomically leases hidden public objects with SKIP LOCKED; publication is blocked while a lease exists.';
