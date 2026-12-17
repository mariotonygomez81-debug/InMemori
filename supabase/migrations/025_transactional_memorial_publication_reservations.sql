-- Hito 036 P0: transactional reservation before any public Storage upload.
-- Versioned only. Do not apply without explicit migration authorization.
create table if not exists public.memorial_publication_reservations (
  memorial_id uuid primary key references public.memorials(id) on delete cascade,
  owner_id uuid not null,
  attempt_id uuid not null unique,
  reserved_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  constraint memorial_publication_reservations_expiry_check check (expires_at > reserved_at)
);

create index if not exists memorial_publication_reservations_expiry_idx
  on public.memorial_publication_reservations(expires_at);

alter table public.memorial_publication_reservations enable row level security;
revoke all on public.memorial_publication_reservations from public, anon, authenticated;
grant select, insert, update, delete on public.memorial_publication_reservations to service_role;

create or replace function public.reserve_memorial_publication(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid,
  p_lease_seconds integer default 900
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  m public.memorials;
  existing public.memorial_publication_reservations;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null
     or p_lease_seconds is null or p_lease_seconds not between 60 and 900 then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;

  select * into m from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if m.is_public is distinct from false or m.is_preview_draft is distinct from true then
    raise exception 'PUBLICATION_STATE_INVALID';
  end if;

  select * into existing from public.memorial_publication_reservations
    where memorial_id=p_memorial_id for update;
  if found and existing.expires_at > clock_timestamp() then
    raise exception 'PUBLICATION_ALREADY_IN_PROGRESS';
  end if;

  -- An expired attempt may have left hidden objects. Never issue another attempt
  -- until the lease worker has removed those exact paths and cleared their refs.
  if exists (
    select 1 from public.media_items
    where memorial_id=p_memorial_id and owner_id=p_owner_id
      and public_visible=false and public_storage_path is not null
  ) then
    raise exception 'PUBLICATION_CLEANUP_PENDING';
  end if;

  delete from public.memorial_publication_reservations where memorial_id=p_memorial_id;
  insert into public.memorial_publication_reservations(
    memorial_id,owner_id,attempt_id,reserved_at,expires_at
  ) values (
    p_memorial_id,p_owner_id,p_attempt_id,clock_timestamp(),
    clock_timestamp()+make_interval(secs=>p_lease_seconds)
  );
  return jsonb_build_object('reserved',true,'attempt_id',p_attempt_id,
    'expires_at',clock_timestamp()+make_interval(secs=>p_lease_seconds));
end;
$$;


create or replace function public.stage_memorial_publication_media_path(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid,
  p_media_id uuid,
  p_storage_path text
) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $
declare
  reservation public.memorial_publication_reservations;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null
     or p_media_id is null or p_storage_path is null
     or p_storage_path !~ ('^'||p_memorial_id::text||'/'||p_media_id::text||'/'||
       p_attempt_id::text||'[.](jpg|png|webp)
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid
) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;
  update public.memorial_publication_reservations
    set expires_at=least(expires_at,clock_timestamp())
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id;
  return found;
end;
$$;

-- Keep the established 024 RPC contract intact. This wrapper adds the reservation
-- fence and invokes it in the same DB transaction; success consumes the reservation.
create or replace function public.publish_memorial_secure_reserved(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid,
  p_consent_version text,
  p_show_birth_date boolean,
  p_show_death_date boolean,
  p_show_epitaph boolean,
  p_show_biography boolean,
  p_show_cemetery boolean,
  p_show_gps boolean,
  p_show_sector_notes boolean,
  p_public_media jsonb
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  reservation public.memorial_publication_reservations;
  result jsonb;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;

  perform 1 from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;

  select * into reservation from public.memorial_publication_reservations
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id
    for update;
  if not found or reservation.expires_at <= clock_timestamp() then
    raise exception 'PUBLICATION_RESERVATION_EXPIRED';
  end if;

  result := public.publish_memorial_secure(
    p_memorial_id,p_owner_id,p_consent_version,p_show_birth_date,p_show_death_date,
    p_show_epitaph,p_show_biography,p_show_cemetery,p_show_gps,p_show_sector_notes,p_public_media
  );
  if coalesce((result->>'published')::boolean,false) is not true then
    raise exception 'PUBLICATION_NOT_CONFIRMED';
  end if;
  delete from public.memorial_publication_reservations
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id;
  return result;
end;
$$;

revoke all on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) from public,anon,authenticated;
revoke all on function public.stage_memorial_publication_media_path(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.release_memorial_publication_reservation(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.publish_memorial_secure_reserved(uuid,uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) to service_role;
grant execute on function public.stage_memorial_publication_media_path(uuid,uuid,uuid,uuid,text) to service_role;
grant execute on function public.release_memorial_publication_reservation(uuid,uuid,uuid) to service_role;
grant execute on function public.publish_memorial_secure_reserved(uuid,uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb) to service_role;

-- Prevent service_role from bypassing the reservation wrapper through the legacy RPC.
-- The SECURITY DEFINER wrapper remains able to invoke it as its owner.
revoke all on function public.publish_memorial_secure(uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb)
  from public,anon,authenticated,service_role;

comment on table public.memorial_publication_reservations is
  'One active publication attempt per memorial. Reservation is acquired transactionally before any public Storage upload and expires after at most 15 minutes.';
) then
    raise exception 'INVALID_PUBLICATION_MEDIA_PATH';
  end if;

  perform 1 from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;

  select * into reservation from public.memorial_publication_reservations
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id
    for update;
  if not found or reservation.expires_at <= clock_timestamp() then
    raise exception 'PUBLICATION_RESERVATION_EXPIRED';
  end if;

  update public.media_items
    set public_storage_path=p_storage_path, public_visible=false
    where id=p_media_id and memorial_id=p_memorial_id and owner_id=p_owner_id
      and media_type='photo' and upload_status='ready'
      and public_storage_cleanup_lease_token is null
      and public_storage_path is null;
  return found;
end;
$;

create or replace function public.release_memorial_publication_reservation(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid
) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;
  update public.memorial_publication_reservations
    set expires_at=least(expires_at,clock_timestamp())
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id;
  return found;
end;
$$;

-- Keep the established 024 RPC contract intact. This wrapper adds the reservation
-- fence and invokes it in the same DB transaction; success consumes the reservation.
create or replace function public.publish_memorial_secure_reserved(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_attempt_id uuid,
  p_consent_version text,
  p_show_birth_date boolean,
  p_show_death_date boolean,
  p_show_epitaph boolean,
  p_show_biography boolean,
  p_show_cemetery boolean,
  p_show_gps boolean,
  p_show_sector_notes boolean,
  p_public_media jsonb
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  reservation public.memorial_publication_reservations;
  result jsonb;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null or p_attempt_id is null then
    raise exception 'INVALID_PUBLICATION_RESERVATION';
  end if;

  perform 1 from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;

  select * into reservation from public.memorial_publication_reservations
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id
    for update;
  if not found or reservation.expires_at <= clock_timestamp() then
    raise exception 'PUBLICATION_RESERVATION_EXPIRED';
  end if;

  result := public.publish_memorial_secure(
    p_memorial_id,p_owner_id,p_consent_version,p_show_birth_date,p_show_death_date,
    p_show_epitaph,p_show_biography,p_show_cemetery,p_show_gps,p_show_sector_notes,p_public_media
  );
  if coalesce((result->>'published')::boolean,false) is not true then
    raise exception 'PUBLICATION_NOT_CONFIRMED';
  end if;
  delete from public.memorial_publication_reservations
    where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id;
  return result;
end;
$$;

revoke all on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) from public,anon,authenticated;
revoke all on function public.release_memorial_publication_reservation(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.publish_memorial_secure_reserved(uuid,uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_memorial_publication(uuid,uuid,uuid,integer) to service_role;
grant execute on function public.release_memorial_publication_reservation(uuid,uuid,uuid) to service_role;
grant execute on function public.publish_memorial_secure_reserved(uuid,uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb) to service_role;

comment on table public.memorial_publication_reservations is
  'One active publication attempt per memorial. Reservation is acquired transactionally before any public Storage upload and expires after at most 15 minutes.';
