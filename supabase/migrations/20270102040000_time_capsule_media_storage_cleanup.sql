-- Hito 371: durable, token-fenced cleanup for traditional capsule media.
-- Versioned for review/CI only. Never apply to remote Supabase without explicit authorization.
begin;

create table if not exists public.time_capsule_media_storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  memorial_id uuid not null,
  capsule_id uuid not null,
  storage_path text not null unique,
  reason text not null check (reason in ('upload_intent','attachment_delete','capsule_delete')),
  requested_at timestamptz not null default clock_timestamp(),
  next_attempt_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  lease_until timestamptz,
  last_error text,
  created_at timestamptz not null default clock_timestamp(),
  constraint time_capsule_media_cleanup_path check (
    storage_path = owner_id::text || '/' || memorial_id::text || '/' || capsule_id::text || '/' ||
      split_part(storage_path,'/',4)
    and split_part(storage_path,'/',4) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and array_length(string_to_array(storage_path,'/'),1)=4
  )
);
create index if not exists time_capsule_media_cleanup_due_idx
  on public.time_capsule_media_storage_cleanup(next_attempt_at,requested_at,id);

alter table public.time_capsule_media_storage_cleanup enable row level security;
revoke all on public.time_capsule_media_storage_cleanup from public,anon,authenticated;
grant select,insert,update,delete on public.time_capsule_media_storage_cleanup to service_role;

create or replace function public.enqueue_time_capsule_media_storage_cleanup(
  p_owner_id uuid,p_memorial_id uuid,p_capsule_id uuid,p_storage_path text,p_reason text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_owner_id is null or p_memorial_id is null or p_capsule_id is null or p_storage_path is null
    or p_reason is null or p_reason not in ('upload_intent','attachment_delete','capsule_delete')
    or p_storage_path !~ ('^'||p_owner_id::text||'/'||p_memorial_id::text||'/'||p_capsule_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    then raise exception 'TIME_CAPSULE_MEDIA_CLEANUP_INVALID'; end if;
  if not exists(select 1 from public.time_capsules tc
    where tc.id=p_capsule_id and tc.memorial_id=p_memorial_id and tc.owner_id=p_owner_id)
    then raise exception 'TIME_CAPSULE_NOT_OWNED'; end if;
  insert into public.time_capsule_media_storage_cleanup(owner_id,memorial_id,capsule_id,storage_path,reason,next_attempt_at)
  values(p_owner_id,p_memorial_id,p_capsule_id,p_storage_path,p_reason,
    case when p_reason='upload_intent' then clock_timestamp()+interval '30 minutes' else clock_timestamp() end)
  on conflict(storage_path) do update set
    reason=case when public.time_capsule_media_storage_cleanup.reason='upload_intent'
      then excluded.reason else public.time_capsule_media_storage_cleanup.reason end,
    next_attempt_at=least(public.time_capsule_media_storage_cleanup.next_attempt_at,clock_timestamp())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.confirm_time_capsule_media_upload(p_storage_path text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  delete from public.time_capsule_media_storage_cleanup
    where storage_path=p_storage_path and reason='upload_intent' and lease_token is null;
  return found;
end;
$$;

create or replace function public.claim_time_capsule_media_storage_cleanup(p_limit integer default 100)
returns table(cleanup_id uuid,owner_id uuid,memorial_id uuid,capsule_id uuid,
  storage_path text,reason text,requested_at timestamptz,lease_token uuid)
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'TIME_CAPSULE_MEDIA_CLEANUP_LIMIT_INVALID'; end if;
  -- A committed metadata row proves an upload intent became a live attachment.
  -- Reconcile that intent without deleting the referenced object.
  delete from public.time_capsule_media_storage_cleanup c
    using public.time_capsule_media m
    where c.reason='upload_intent' and m.storage_path=c.storage_path;

  return query
  with due as (
    select c.id from public.time_capsule_media_storage_cleanup c
    where c.next_attempt_at<=clock_timestamp()
      and (c.lease_token is null or c.lease_until<=clock_timestamp())
      and not exists (select 1 from public.time_capsule_media m where m.storage_path=c.storage_path)
    order by c.requested_at,c.id for update skip locked limit p_limit
  )
  update public.time_capsule_media_storage_cleanup c
    set lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '5 minutes',
        attempts=c.attempts+1
  from due where c.id=due.id
  returning c.id,c.owner_id,c.memorial_id,c.capsule_id,c.storage_path,c.reason,c.requested_at,c.lease_token;
end;
$$;

create or replace function public.complete_time_capsule_media_storage_cleanup(
  p_cleanup_id uuid,p_storage_path text,p_lease_token uuid
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  delete from public.time_capsule_media_storage_cleanup
    where id=p_cleanup_id and storage_path=p_storage_path and lease_token=p_lease_token;
  return found;
end;
$$;

create or replace function public.release_time_capsule_media_storage_cleanup(
  p_cleanup_id uuid,p_lease_token uuid,p_error_code text
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.time_capsule_media_storage_cleanup
    set lease_token=null,lease_until=null,
        next_attempt_at=clock_timestamp()+make_interval(secs=>least(3600,30*(2^least(attempts,7))::integer)),
        last_error=left(coalesce(p_error_code,'STORAGE_REMOVE_FAILED'),80)
    where id=p_cleanup_id and lease_token=p_lease_token;
  return found;
end;
$$;

revoke all on function public.enqueue_time_capsule_media_storage_cleanup(uuid,uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.confirm_time_capsule_media_upload(text) from public,anon,authenticated;
revoke all on function public.claim_time_capsule_media_storage_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_time_capsule_media_storage_cleanup(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_time_capsule_media_storage_cleanup(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.enqueue_time_capsule_media_storage_cleanup(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.confirm_time_capsule_media_upload(text) to service_role;
grant execute on function public.claim_time_capsule_media_storage_cleanup(integer) to service_role;
grant execute on function public.complete_time_capsule_media_storage_cleanup(uuid,text,uuid) to service_role;
grant execute on function public.release_time_capsule_media_storage_cleanup(uuid,uuid,text) to service_role;

comment on table public.time_capsule_media_storage_cleanup is
  'Durable private capsule media deletion intents. Storage absence is confirmed before token-fenced DB acknowledgement.';

commit;
