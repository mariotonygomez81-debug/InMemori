-- Hito 036: durable reservations and leased cleanup for free memorial photos.
-- Versioned only. Requires 014 and 027; never apply as part of static-only work.
-- Persist media_items metadata before Storage so ambiguous writes remain discoverable.

create or replace function public.reserve_free_memorial_photo(
  p_memorial_id uuid,p_owner_id uuid,p_storage_path text,p_mime_type text,p_byte_size bigint
) returns table(media_id uuid,sort_order integer)
language plpgsql security definer set search_path=public as $$
declare memorial_row public.memorials; photo_count integer; next_order integer; new_media_id uuid;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then raise exception 'FREE_PHOTO_OWNER_MISMATCH'; end if;
  if p_memorial_id is null or p_storage_path is null
     or p_storage_path !~ ('^'||p_owner_id::text||'/'||p_memorial_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$')
     or p_mime_type not in ('image/jpeg','image/png','image/webp')
     or (p_mime_type='image/jpeg' and p_storage_path !~ '[.]jpg$')
     or (p_mime_type='image/png' and p_storage_path !~ '[.]png$')
     or (p_mime_type='image/webp' and p_storage_path !~ '[.]webp$')
     or p_byte_size is null or p_byte_size < 1 or p_byte_size > 5242880 then
    raise exception 'INVALID_FREE_PHOTO_METADATA';
  end if;
  select * into memorial_row from public.memorials where id=p_memorial_id for update;
  if not found or memorial_row.user_id is distinct from p_owner_id or memorial_row.order_id is not null
     or memorial_row.is_preview_draft is not true or memorial_row.is_public is not false then
    raise exception 'FREE_MEMORIAL_NOT_OWNED_OR_EDITABLE';
  end if;
  select count(*) into photo_count from public.media_items
  where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo'
    and upload_status in ('ready','pending');
  if photo_count >= 3 then raise exception 'MEMORIAL_PHOTO_LIMIT'; end if;
  select coalesce(max(sort_order)+1,0) into next_order from public.media_items
  where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo';
  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order,upload_status,mime_type,byte_size)
  values(p_memorial_id,p_owner_id,'photo',p_storage_path,next_order,'pending',p_mime_type,p_byte_size)
  returning id into new_media_id;
  return query select new_media_id,next_order;
end;
$$;

create or replace function public.finalize_free_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare target_memorial_id uuid; memorial_row public.memorials; photo_row public.media_items;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then raise exception 'FREE_PHOTO_OWNER_MISMATCH'; end if;
  select memorial_id into target_memorial_id from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status in ('pending','ready');
  if target_memorial_id is null then return false; end if;
  select * into memorial_row from public.memorials
  where id=target_memorial_id and user_id=p_owner_id for update;
  if not found or memorial_row.order_id is not null or memorial_row.is_preview_draft is not true
     or memorial_row.is_public is not false then raise exception 'FREE_MEMORIAL_NOT_OWNED_OR_EDITABLE'; end if;
  select * into photo_row from public.media_items
  where id=p_media_id and owner_id=p_owner_id and memorial_id=target_memorial_id and media_type='photo' for update;
  if not found then return false; end if;
  if photo_row.upload_status='ready' then return true; end if;
  if photo_row.upload_status <> 'pending' then return false; end if;
  update public.media_items set upload_status='ready' where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  return found;
end;
$$;

create or replace function public.release_free_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare target_memorial_id uuid; changed boolean := false;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then raise exception 'FREE_PHOTO_OWNER_MISMATCH'; end if;
  select memorial_id into target_memorial_id from public.media_items
  where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status in ('pending','deleting');
  if target_memorial_id is null then return false; end if;
  perform 1 from public.memorials where id=target_memorial_id and user_id=p_owner_id for update;
  if not found then return false; end if;
  update public.media_items set upload_status='deleting'
  where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  changed := found;
  if changed or exists(select 1 from public.media_items where id=p_media_id and upload_status='deleting') then
    perform public.enqueue_paid_photo_storage_cleanup(p_media_id,p_owner_id);
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.reserve_free_memorial_photo(uuid,uuid,text,text,bigint) from public,anon;
revoke all on function public.finalize_free_memorial_photo(uuid,uuid) from public,anon;
revoke all on function public.release_free_memorial_photo(uuid,uuid) from public,anon;
grant execute on function public.reserve_free_memorial_photo(uuid,uuid,text,text,bigint) to authenticated;
grant execute on function public.finalize_free_memorial_photo(uuid,uuid) to authenticated;
grant execute on function public.release_free_memorial_photo(uuid,uuid) to authenticated;

comment on function public.reserve_free_memorial_photo(uuid,uuid,text,text,bigint) is
  'Reserves one of three free preview photos before Storage upload; authenticated owner only.';
comment on function public.release_free_memorial_photo(uuid,uuid) is
  'Tombstones an ambiguous free photo upload and queues its private Storage path for leased cleanup.';
