-- Hito 036: serialize paid-gallery mutations against an in-flight publication.
-- Versioned only; do not apply 023/024/025/026/027/028 in this task.
-- Requires 025_transactional_memorial_publication_reservations.sql and 027 queue schema.

create or replace function public.guard_paid_photo_gallery_during_publication()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_memorial_id uuid;
  target_media_type text;
  paid_order boolean := false;
  gallery_mutation boolean := false;
begin
  if tg_op = 'DELETE' then
    target_memorial_id := old.memorial_id;
    target_media_type := old.media_type;
    gallery_mutation := old.upload_status in ('pending','ready');
  elsif tg_op = 'INSERT' then
    target_memorial_id := new.memorial_id;
    target_media_type := new.media_type;
    gallery_mutation := true;
  else
    if old.media_type = 'photo' and (
      new.memorial_id is distinct from old.memorial_id
      or new.owner_id is distinct from old.owner_id
      or new.media_type is distinct from old.media_type
    ) then
      raise exception 'PAID_PHOTO_IDENTITY_IMMUTABLE';
    end if;
    target_memorial_id := new.memorial_id;
    target_media_type := new.media_type;
    gallery_mutation :=
      new.memorial_id is distinct from old.memorial_id
      or new.owner_id is distinct from old.owner_id
      or new.media_type is distinct from old.media_type
      or new.storage_path is distinct from old.storage_path
      or new.sort_order is distinct from old.sort_order
      or new.upload_status is distinct from old.upload_status
      or new.mime_type is distinct from old.mime_type
      or new.byte_size is distinct from old.byte_size
      or new.content_sha256 is distinct from old.content_sha256
      or new.replacement_for is distinct from old.replacement_for
      or new.caption is distinct from old.caption;
  end if;

  if not gallery_mutation or target_media_type is distinct from 'photo' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Acquire the same memorial mutex used by publication reservation and paid-gallery RPCs.
  -- This also serializes direct service-role writes that reach this trigger.
  perform 1 from public.memorials m where m.id = target_memorial_id for update;
  if not found then raise exception 'MEMORIAL_NOT_FOUND'; end if;
  select m.order_id is not null into paid_order
  from public.memorials m where m.id = target_memorial_id;

  if coalesce(paid_order,false) and exists (
    select 1
    from public.memorial_publication_reservations r
    where r.memorial_id = target_memorial_id
      and r.expires_at > clock_timestamp()
  ) then
    raise exception 'PAID_PHOTO_PUBLICATION_IN_PROGRESS';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists media_items_paid_photo_publication_guard on public.media_items;
create trigger media_items_paid_photo_publication_guard
before insert or update or delete on public.media_items
for each row execute function public.guard_paid_photo_gallery_during_publication();

-- A publication must not take a snapshot while a paid upload is still pending.
-- The memorial row lock is shared with reserve_paid_memorial_photo and the trigger
-- above, so either the pending reservation wins and publication rejects, or
-- publication wins and the subsequent gallery mutation is rejected.
create or replace function public.reserve_memorial_publication(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid,
  p_lease_seconds integer default 900
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  m public.memorials;
  existing public.memorial_publication_reservations;
  reservation_expiry timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null
     or p_lease_seconds is null or p_lease_seconds not between 60 and 900 then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;

  select * into m
  from public.memorials
  where id = p_memorial_id and user_id = p_owner_id
  for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if m.is_public is distinct from false or m.is_preview_draft is distinct from true then
    raise exception 'PUBLICATION_STATE_INVALID';
  end if;

  select * into existing
  from public.memorial_publication_reservations
  where memorial_id = p_memorial_id
  for update;
  if found and existing.expires_at > clock_timestamp() then
    raise exception 'PUBLICATION_ALREADY_IN_PROGRESS';
  end if;

  if exists (
    select 1 from public.media_items mi
    where mi.memorial_id = p_memorial_id
      and mi.owner_id = p_owner_id
      and mi.media_type = 'photo'
      and mi.upload_status = 'pending'
  ) then
    raise exception 'PUBLICATION_PHOTO_UPLOAD_PENDING';
  end if;

  if exists (
    select 1
    from public.media_items mi
    where mi.memorial_id = p_memorial_id
      and mi.owner_id = p_owner_id
      and mi.public_visible = false
      and mi.public_storage_path is not null
  ) then
    raise exception 'PUBLICATION_CLEANUP_PENDING';
  end if;

  delete from public.memorial_publication_reservations
  where memorial_id = p_memorial_id;

  reservation_expiry := clock_timestamp() + make_interval(secs => p_lease_seconds);
  insert into public.memorial_publication_reservations (
    memorial_id, owner_id, attempt_id, reserved_at, expires_at
  ) values (
    p_memorial_id, p_owner_id, p_attempt_id, clock_timestamp(), reservation_expiry
  );

  return jsonb_build_object(
    'reserved', true,
    'attempt_id', p_attempt_id,
    'expires_at', reservation_expiry
  );
end;
$$;

revoke all on function public.guard_paid_photo_gallery_during_publication() from public, anon, authenticated;
revoke all on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) to service_role;

comment on function public.guard_paid_photo_gallery_during_publication() is
  'Rejects paid photo insert/update/reorder/delete while an unexpired publication reservation owns the memorial.';
comment on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) is
  'Reserves one publication attempt only after all paid photo uploads are finalized; serializes gallery mutations through the memorial lock and trigger.';
