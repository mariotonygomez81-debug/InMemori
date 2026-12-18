-- Hito 036: defer cleanup after ambiguous upload failures.
-- Versioned only. Requires migrations 027 and 032; do not apply without explicit authorization.
-- Upload handlers are bounded to 300 seconds. A 15-minute delay after the
-- failure/tombstone transition prevents cleanup from racing a request still completing.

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
  update public.paid_photo_storage_cleanup
  set next_attempt_at=greatest(next_attempt_at,clock_timestamp()+interval '15 minutes'),
      updated_at=clock_timestamp()
  where media_id=changed_id and lease_token is null;
  return true;
end;
$$;

create or replace function public.release_free_memorial_photo(
  p_media_id uuid,p_owner_id uuid
) returns boolean language plpgsql security definer set search_path=public as $$
declare target_memorial_id uuid; changed boolean := false;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
    raise exception 'FREE_PHOTO_OWNER_MISMATCH';
  end if;
  select memorial_id into target_memorial_id from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo'
    and upload_status in ('pending','deleting');
  if target_memorial_id is null then return false; end if;
  perform 1 from public.memorials
  where id=target_memorial_id and user_id=p_owner_id for update;
  if not found then return false; end if;

  update public.media_items set upload_status='deleting'
  where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  changed := found;
  if changed then
    perform public.enqueue_paid_photo_storage_cleanup(p_media_id,p_owner_id);
    update public.paid_photo_storage_cleanup
    set next_attempt_at=greatest(next_attempt_at,clock_timestamp()+interval '15 minutes'),
        updated_at=clock_timestamp()
    where media_id=p_media_id and lease_token is null;
    return true;
  end if;

  return exists(select 1 from public.media_items
    where id=p_media_id and owner_id=p_owner_id and upload_status='deleting');
end;
$$;

revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_free_memorial_photo(uuid,uuid) from public,anon;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.release_free_memorial_photo(uuid,uuid) to authenticated;

comment on function public.release_paid_memorial_photo(uuid,uuid) is
  'Tombstones an ambiguous paid photo upload and delays queue eligibility for 15 minutes before Storage cleanup.';
comment on function public.release_free_memorial_photo(uuid,uuid) is
  'Tombstones an ambiguous free photo upload and delays queue eligibility for 15 minutes before Storage cleanup.';
