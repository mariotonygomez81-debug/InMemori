-- Hito 036: preserve preview photo metadata across ambiguous/late Storage uploads.
-- Versioned only. Requires 009 and 026; do not apply without explicit authorization.
-- Existing rows predate the upload state and therefore start ready; new reservations default pending.

alter table public.preview_draft_photos
  add column if not exists upload_status text not null default 'ready'
  check (upload_status in ('pending','ready','deleting'));
alter table public.preview_draft_photos
  alter column upload_status set default 'pending';

create or replace function public.finalize_preview_photo_upload(p_photo_id uuid)
returns boolean
language plpgsql security definer set search_path=public,pg_temp
as $$
declare draft_row public.preview_drafts;
declare photo_row public.preview_draft_photos;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_photo_id is null then raise exception 'INVALID_PREVIEW_PHOTO'; end if;

  select d.* into draft_row
  from public.preview_draft_photos p
  join public.preview_drafts d on d.id=p.draft_id
  where p.id=p_photo_id
  for update of d;
  if not found or draft_row.claimed_at is not null
     or draft_row.expires_at <= clock_timestamp()
     or draft_row.cleanup_lease_token is not null
     or draft_row.claim_lease_token is not null then
    raise exception 'PREVIEW_DRAFT_NOT_AVAILABLE';
  end if;

  update public.preview_draft_photos
  set upload_status='ready'
  where id=p_photo_id and upload_status='pending';
  if found then return true; end if;

  select * into photo_row from public.preview_draft_photos
  where id=p_photo_id and upload_status='ready';
  return found;
end;
$$;

-- A failed/ambiguous upload is retained as a tombstone, never unlinked from its
-- possible late Storage write. Expired-draft cleanup owns the eventual remove.
create or replace function public.release_preview_photo(p_photo_id uuid)
returns void
language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  update public.preview_draft_photos
  set upload_status='deleting'
  where id=p_photo_id and upload_status in ('pending','ready');
end;
$$;

-- Claim transfers only a complete snapshot. A pending/deleting row blocks the
-- claim while its upload is ambiguous; this serializes with finalization via draft lock.
create or replace function public.claim_preview_draft(
  p_draft_id uuid, p_memorial_id uuid, p_token_hash text, p_claim_token uuid
) returns uuid
language plpgsql security definer set search_path=public,pg_temp
as $$
declare draft_row public.preview_drafts;
declare generated_slug text;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select * into draft_row from public.preview_drafts where id=p_draft_id for update;
  if not found or p_token_hash is null or draft_row.token_hash <> p_token_hash then
    raise exception 'PREVIEW_DRAFT_NOT_FOUND';
  end if;
  if draft_row.claimed_at is not null then
    if draft_row.claimed_user_id=auth.uid() then return draft_row.claimed_memorial_id; end if;
    raise exception 'PREVIEW_DRAFT_ALREADY_CLAIMED';
  end if;
  if draft_row.cleanup_lease_token is not null then raise exception 'PREVIEW_DRAFT_CLEANUP_IN_PROGRESS'; end if;
  if p_claim_token is null or draft_row.claim_lease_token is distinct from p_claim_token
     or draft_row.claim_lease_expires_at is null
     or draft_row.claim_lease_expires_at <= clock_timestamp() then
    raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID';
  end if;
  if draft_row.expires_at <= now() then raise exception 'PREVIEW_DRAFT_EXPIRED'; end if;
  if exists(select 1 from public.preview_draft_photos
            where draft_id=p_draft_id and upload_status <> 'ready') then
    raise exception 'PREVIEW_PHOTO_UPLOAD_PENDING';
  end if;
  if exists(select 1 from public.memorials where id=p_memorial_id) then
    raise exception 'MEMORIAL_ID_ALREADY_EXISTS';
  end if;

  generated_slug := 'preview-' || replace(p_memorial_id::text,'-','');
  insert into public.memorials(
    id,user_id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,is_public,is_preview_draft
  ) values (
    p_memorial_id,auth.uid(),generated_slug,draft_row.category,draft_row.full_name,
    draft_row.birth_date,draft_row.death_date,draft_row.epitaph,draft_row.biography_raw,false,true
  );

  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order)
  select p_memorial_id,auth.uid(),'photo',
    auth.uid()::text || '/' || p_memorial_id::text || '/' || id::text ||
      case mime_type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end,
    sort_order
  from public.preview_draft_photos where draft_id=p_draft_id and upload_status='ready'
  order by sort_order;

  update public.preview_drafts
  set claimed_user_id=auth.uid(),claimed_memorial_id=p_memorial_id,claimed_at=now(),
      claim_lease_token=null,claim_lease_expires_at=null
  where id=p_draft_id;
  return p_memorial_id;
end;
$$;

revoke all on function public.finalize_preview_photo_upload(uuid) from public,anon,authenticated;
revoke all on function public.release_preview_photo(uuid) from public,anon,authenticated;
grant execute on function public.finalize_preview_photo_upload(uuid) to service_role;
grant execute on function public.release_preview_photo(uuid) to service_role;
revoke all on function public.claim_preview_draft(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.claim_preview_draft(uuid,uuid,text,uuid) to authenticated;

comment on column public.preview_draft_photos.upload_status is
  'pending uploads are not claimable; failed/ambiguous uploads remain referenced until expired-draft Storage cleanup confirms deletion.';
