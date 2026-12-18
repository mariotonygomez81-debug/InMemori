-- Hito 036: delay staged public-object cleanup until after reservation expiry.
-- Versioned only. Requires migrations 024 and 025; do not apply without authorization.

create or replace function public.stage_memorial_publication_media_path(p_memorial_id uuid,p_owner_id uuid,p_attempt_id uuid,p_media_id uuid,p_storage_path text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare reservation public.memorial_publication_reservations; expected_prefix text; staged boolean := false;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_memorial_id is null or p_owner_id is null or p_attempt_id is null or p_media_id is null or p_storage_path is null then raise exception 'INVALID_PUBLICATION_MEDIA_PATH'; end if;
 expected_prefix := p_memorial_id::text || '/' || p_media_id::text || '/' || p_attempt_id::text || '.';
 if left(p_storage_path,length(expected_prefix)) <> expected_prefix or p_storage_path !~ '[.](jpg|png|webp)$' then raise exception 'INVALID_PUBLICATION_MEDIA_PATH'; end if;
 perform 1 from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
 if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
 select * into reservation from public.memorial_publication_reservations where memorial_id=p_memorial_id and owner_id=p_owner_id and attempt_id=p_attempt_id for update;
 if not found or reservation.expires_at <= clock_timestamp() then raise exception 'PUBLICATION_RESERVATION_EXPIRED'; end if;
 update public.media_items set public_storage_path=p_storage_path,public_visible=false where id=p_media_id and memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready' and public_storage_cleanup_lease_token is null and public_storage_path is null;
 staged := found;
 if staged then update public.media_items set public_storage_cleanup_next_attempt_at=greatest(coalesce(public_storage_cleanup_next_attempt_at,clock_timestamp()),reservation.expires_at+interval '15 minutes') where id=p_media_id and memorial_id=p_memorial_id and owner_id=p_owner_id and public_storage_path=p_storage_path and public_visible=false; end if;
 return staged;
end; $$;

create or replace function public.claim_pending_public_storage_cleanup(p_limit integer default 100)
returns table(media_id uuid,storage_path text,lease_token uuid,requested_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;
 return query with candidates as (
  select mi.id from public.media_items mi where mi.public_visible=false and mi.public_storage_path is not null
   and coalesce(mi.public_storage_cleanup_next_attempt_at,mi.created_at,clock_timestamp()) <= clock_timestamp()
   and (mi.public_storage_cleanup_lease_token is null or mi.public_storage_cleanup_lease_expires_at <= clock_timestamp())
   and not exists(select 1 from public.memorial_publication_reservations r where r.memorial_id=mi.memorial_id and r.expires_at > clock_timestamp())
  order by mi.public_storage_cleanup_requested_at nulls first,mi.created_at,mi.id for update of mi skip locked limit p_limit
 ), claimed as (update public.media_items mi set public_storage_cleanup_lease_token=gen_random_uuid(),public_storage_cleanup_lease_expires_at=clock_timestamp()+interval '15 minutes',public_storage_cleanup_attempts=mi.public_storage_cleanup_attempts+1 from candidates c where mi.id=c.id returning mi.id,mi.public_storage_path,mi.public_storage_cleanup_lease_token,mi.public_storage_cleanup_requested_at)
 select c.id,c.public_storage_path,c.public_storage_cleanup_lease_token,c.public_storage_cleanup_requested_at from claimed c;
end; $$;

revoke all on function public.stage_memorial_publication_media_path(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.claim_pending_public_storage_cleanup(integer) from public,anon,authenticated;
grant execute on function public.stage_memorial_publication_media_path(uuid,uuid,uuid,uuid,text) to service_role;
grant execute on function public.claim_pending_public_storage_cleanup(integer) to service_role;
comment on function public.stage_memorial_publication_media_path(uuid,uuid,uuid,uuid,text) is 'Stages an immutable attempt path and delays cleanup until 15 minutes after reservation expiry.';
comment on function public.claim_pending_public_storage_cleanup(integer) is 'Claims hidden public objects after post-reservation grace; live publication reservations exclude cleanup.'