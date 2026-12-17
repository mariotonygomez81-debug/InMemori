-- Hito 036: transactional private cleanup queue for paid memorial photos.
-- Versioned only. Do not apply 023/024/025/026/027 in this task.
-- Requires the paid gallery schema from migration 014.

alter table public.media_items
  drop constraint if exists media_items_upload_status_check;
alter table public.media_items
  add constraint media_items_upload_status_check
  check (upload_status in ('pending','ready','deleting'));

create table if not exists public.paid_photo_storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null unique references public.media_items(id),
  owner_id uuid not null,
  memorial_id uuid not null,
  storage_path text not null unique,
  requested_at timestamptz not null default clock_timestamp(),
  next_attempt_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error_code text,
  updated_at timestamptz not null default clock_timestamp(),
  constraint paid_photo_cleanup_error_code_check
    check (last_error_code is null or last_error_code in
      ('STORAGE_REMOVE_FAILED','STORAGE_EXCEPTION','COMPLETION_UNCONFIRMED'))
);

create index if not exists paid_photo_cleanup_due_idx
  on public.paid_photo_storage_cleanup(next_attempt_at,requested_at,id);

alter table public.paid_photo_storage_cleanup enable row level security;
revoke all on public.paid_photo_storage_cleanup from public,anon,authenticated;
grant select,insert,update,delete on public.paid_photo_storage_cleanup to service_role;


-- A queued path is immutable until the worker removes the object and completes.
create or replace function public.guard_paid_photo_cleanup_reference()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from public.paid_photo_storage_cleanup q where q.media_id=old.id)
     and (new.storage_path is distinct from old.storage_path
       or new.owner_id is distinct from old.owner_id
       or new.memorial_id is distinct from old.memorial_id
       or new.upload_status is distinct from 'deleting') then
    raise exception 'PAID_PHOTO_CLEANUP_IN_PROGRESS';
  end if;
  return new;
end;
$$;

drop trigger if exists media_items_paid_photo_cleanup_guard on public.media_items;
create trigger media_items_paid_photo_cleanup_guard
before update of storage_path,owner_id,memorial_id,upload_status on public.media_items
for each row execute function public.guard_paid_photo_cleanup_reference();

create or replace function public.enqueue_paid_photo_storage_cleanup(
  p_media_id uuid, p_owner_id uuid
) returns uuid language plpgsql security definer set search_path=public as $$
declare item public.media_items; queue_id uuid;
begin
  select * into item from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status='deleting' for update;
  if not found or item.storage_path is null then raise exception 'PAID_PHOTO_CLEANUP_NOT_ELIGIBLE'; end if;
  insert into public.paid_photo_storage_cleanup(media_id,owner_id,memorial_id,storage_path)
  values(item.id,item.owner_id,item.memorial_id,item.storage_path)
  on conflict(media_id) do update set updated_at=clock_timestamp()
  returning id into queue_id;
  return queue_id;
end;
$$;

-- Failed uploads keep their storage_path and enter the same retryable queue.
create or replace function public.release_paid_memorial_photo(
  p_media_id uuid, p_owner_id uuid
) returns boolean language plpgsql security definer set search_path=public as $$
declare changed_id uuid;
begin
  update public.media_items set upload_status='deleting'
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status='pending'
  returning id into changed_id;
  if changed_id is null then return false; end if;
  perform public.enqueue_paid_photo_storage_cleanup(changed_id,p_owner_id);
  return true;
end;
$$;

-- Lock order is memorial -> media, matching reserve_paid_memorial_photo and avoiding
-- inversion/deadlocks with concurrent replacement reservations.
create or replace function public.finalize_paid_memorial_photo(
  p_media_id uuid,p_owner_id uuid
) returns boolean language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; replaced public.media_items; target_memorial_id uuid;
begin
  select memorial_id into target_memorial_id from public.media_items
  where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  if target_memorial_id is null then return false; end if;
  select * into m from public.memorials where id=target_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into item from public.media_items
  where id=p_media_id and owner_id=p_owner_id and upload_status='pending' for update;
  if not found then return false; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  if item.replacement_for is not null then
    select * into replaced from public.media_items
    where id=item.replacement_for and memorial_id=item.memorial_id
      and owner_id=p_owner_id and media_type='photo' and upload_status='ready'
    for update;
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
  end if;

  update public.media_items set upload_status='ready',replacement_for=null
  where id=p_media_id and owner_id=p_owner_id;

  if item.replacement_for is not null then
    update public.media_items set upload_status='deleting'
    where id=item.replacement_for and memorial_id=item.memorial_id
      and owner_id=p_owner_id and upload_status='ready';
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
    perform public.enqueue_paid_photo_storage_cleanup(item.replacement_for,p_owner_id);
  end if;
  return true;
end;
$$;

-- DELETE is only a transactionally committed state transition; no HTTP Storage I/O.
create or replace function public.request_delete_paid_memorial_photo(
  p_media_id uuid,p_owner_id uuid
) returns uuid language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; queue_id uuid; target_memorial_id uuid;
begin
  select memorial_id into target_memorial_id from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status in ('ready','deleting');
  if target_memorial_id is null then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into m from public.memorials where id=target_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into item from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status in ('ready','deleting') for update;
  if not found then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  if item.upload_status='ready' then
    update public.media_items set upload_status='deleting' where id=item.id;
  end if;
  queue_id:=public.enqueue_paid_photo_storage_cleanup(item.id,p_owner_id);
  return queue_id;
end;
$$;

-- Reconcile abandoned pending uploads after a 15-minute grace, then claim due rows
-- with SKIP LOCKED and a new fencing token. The API route is capped at 300 seconds.

-- Preserve the legacy RPC contract without permitting metadata-only deletion.
create or replace function public.delete_paid_memorial_photo(
  p_media_id uuid,p_owner_id uuid
) returns text language plpgsql security definer set search_path=public as $$
declare object_path text;
begin
  select storage_path into object_path from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status in ('ready','deleting');
  if object_path is null then raise exception 'PHOTO_NOT_FOUND'; end if;
  perform public.request_delete_paid_memorial_photo(p_media_id,p_owner_id);
  return object_path;
end;
$$;

create or replace function public.claim_paid_photo_storage_cleanup(p_limit integer default 100)
returns table(media_id uuid,owner_id uuid,memorial_id uuid,storage_path text,lease_token uuid,requested_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;

  with stale_candidates as (
    select id from public.media_items
    where upload_status='pending' and media_type='photo'
      and created_at <= clock_timestamp() - interval '15 minutes'
    order by created_at,id
    for update skip locked
    limit p_limit
  ), abandoned as (
    update public.media_items mi
    set upload_status='deleting'
    from stale_candidates c
    where mi.id=c.id
    returning mi.id,mi.owner_id,mi.memorial_id,mi.storage_path
  )
  insert into public.paid_photo_storage_cleanup(media_id,owner_id,memorial_id,storage_path)
  select abandoned.id,abandoned.owner_id,abandoned.memorial_id,abandoned.storage_path from abandoned
  on conflict(media_id) do nothing;

  return query
  with candidates as (
    select q.id from public.paid_photo_storage_cleanup q
    where q.next_attempt_at <= clock_timestamp()
      and (q.lease_token is null or q.lease_expires_at <= clock_timestamp())
    order by q.next_attempt_at,q.requested_at,q.id
    for update skip locked limit p_limit
  ), claimed as (
    update public.paid_photo_storage_cleanup q
    set lease_token=gen_random_uuid(),
        lease_expires_at=clock_timestamp()+interval '15 minutes',
        attempts=q.attempts+1,last_error_code=null,updated_at=clock_timestamp()
    from candidates c where q.id=c.id
    returning q.media_id,q.owner_id,q.memorial_id,q.storage_path,q.lease_token,q.requested_at
  )
  select c.media_id,c.owner_id,c.memorial_id,c.storage_path,c.lease_token,c.requested_at from claimed c;
end;
$$;

create or replace function public.complete_paid_photo_storage_cleanup(
  p_media_id uuid,p_storage_path text,p_lease_token uuid
) returns boolean language plpgsql security definer set search_path=public as $$
declare queue_row public.paid_photo_storage_cleanup; deleted_count integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_storage_path is null or p_lease_token is null then
    raise exception 'INVALID_CLEANUP_COMPLETION';
  end if;
  perform 1 from public.media_items
  where id=p_media_id and storage_path=p_storage_path and media_type='photo'
    and upload_status='deleting' for update;
  if not found then raise exception 'PAID_PHOTO_CLEANUP_METADATA_MISMATCH'; end if;
  delete from public.paid_photo_storage_cleanup
  where media_id=p_media_id and storage_path=p_storage_path and lease_token=p_lease_token
  returning * into queue_row;
  if not found then return false; end if;
  delete from public.media_items
  where id=p_media_id and owner_id=queue_row.owner_id and memorial_id=queue_row.memorial_id
    and storage_path=p_storage_path and media_type='photo' and upload_status='deleting';
  get diagnostics deleted_count = row_count;
  if deleted_count <> 1 then raise exception 'PAID_PHOTO_CLEANUP_METADATA_MISMATCH'; end if;
  return true;
end;
$$;

create or replace function public.release_paid_photo_storage_cleanup(
  p_media_id uuid,p_lease_token uuid,p_error_code text
) returns boolean language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_lease_token is null or p_error_code is null
     or p_error_code not in ('STORAGE_REMOVE_FAILED','STORAGE_EXCEPTION','COMPLETION_UNCONFIRMED') then
    raise exception 'INVALID_CLEANUP_RELEASE';
  end if;
  update public.paid_photo_storage_cleanup
  set lease_token=null,lease_expires_at=null,last_error_code=p_error_code,
      next_attempt_at=clock_timestamp()+make_interval(
        secs=>least(21600,30*(2^least(greatest(attempts-1,0),10))::integer)
      ),updated_at=clock_timestamp()
  where media_id=p_media_id and lease_token=p_lease_token;
  return found;
end;
$$;

revoke all on function public.guard_paid_photo_cleanup_reference() from public,anon,authenticated;
revoke all on function public.enqueue_paid_photo_storage_cleanup(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.finalize_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.request_delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.claim_paid_photo_storage_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_paid_photo_storage_cleanup(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_photo_storage_cleanup(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.finalize_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.request_delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.claim_paid_photo_storage_cleanup(integer) to service_role;
grant execute on function public.complete_paid_photo_storage_cleanup(uuid,text,uuid) to service_role;
grant execute on function public.release_paid_photo_storage_cleanup(uuid,uuid,text) to service_role;

comment on table public.paid_photo_storage_cleanup is
  'Private retryable cleanup queue for paid memorial photo objects; service_role only.';
comment on column public.media_items.upload_status is
  'deleting means hidden from gallery and retained until private Storage cleanup is confirmed.';
