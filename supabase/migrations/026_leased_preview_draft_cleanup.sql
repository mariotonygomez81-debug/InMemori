-- Hito 036: serialize expired preview cleanup against claim and photo reservations.
-- Versioned only. Manual review/application required; this task never applies migrations.
-- Independent of migrations 023/024/025.

alter table public.preview_drafts
  add column if not exists cleanup_lease_token uuid,
  add column if not exists cleanup_lease_expires_at timestamptz,
  add column if not exists claim_lease_token uuid,
  add column if not exists claim_lease_expires_at timestamptz;

create index if not exists preview_drafts_cleanup_lease_idx
  on public.preview_drafts(expires_at, cleanup_lease_expires_at)
  where claimed_at is null;

-- A cleaner owns the row before touching Storage. Expired leases are reclaimable;
-- the token fences stale workers when they attempt completion or release.
create or replace function public.claim_expired_preview_drafts(p_limit integer default 100)
returns table(draft_id uuid, lease_token uuid)
language plpgsql security definer set search_path=public
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'INVALID_PREVIEW_CLEANUP_LIMIT';
  end if;

  return query
  with candidates as (
    select d.id
    from public.preview_drafts d
    where d.claimed_at is null
      and d.expires_at <= clock_timestamp() - interval '15 minutes'
      and (d.cleanup_lease_token is null
        or d.cleanup_lease_expires_at <= clock_timestamp())
      and (d.claim_lease_token is null
        or d.claim_lease_expires_at <= clock_timestamp())
    order by d.expires_at asc, d.created_at asc
    for update skip locked
    limit p_limit
  )
  update public.preview_drafts d
  set cleanup_lease_token = gen_random_uuid(),
      cleanup_lease_expires_at = clock_timestamp() + interval '15 minutes'
  from candidates c
  where d.id = c.id
  returning d.id, d.cleanup_lease_token;
end;
$$;

create or replace function public.complete_expired_preview_draft_cleanup(
  p_draft_id uuid, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public
as $$
declare deleted_count integer;
begin
  delete from public.preview_drafts
  where id = p_draft_id
    and claimed_at is null
    and expires_at <= clock_timestamp() - interval '15 minutes'
    and cleanup_lease_token = p_lease_token;
  get diagnostics deleted_count = row_count;
  return deleted_count = 1;
end;
$$;

create or replace function public.release_expired_preview_draft_cleanup(
  p_draft_id uuid, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public
as $$
declare updated_count integer;
begin
  update public.preview_drafts
  set cleanup_lease_token = null, cleanup_lease_expires_at = null
  where id = p_draft_id and claimed_at is null
    and cleanup_lease_token = p_lease_token;
  get diagnostics updated_count = row_count;
  return updated_count = 1;
end;
$$;

-- Existing upload/claim RPCs must fail closed while a cleaner owns the draft.
create or replace function public.reserve_preview_photo(
  p_draft_id uuid, p_storage_path text, p_mime_type text, p_byte_size integer
)
returns table(photo_id uuid, sort_order smallint)
language plpgsql security definer set search_path=public
as $$
declare next_order integer;
begin
  perform 1 from public.preview_drafts
   where id=p_draft_id and claimed_at is null and expires_at > now()
     and cleanup_lease_token is null
   for update;
  if not found then raise exception 'PREVIEW_DRAFT_NOT_AVAILABLE'; end if;
  if p_mime_type not in ('image/jpeg','image/png','image/webp')
     or p_byte_size < 1 or p_byte_size > 5242880
     or p_storage_path not like p_draft_id::text || '/%' then
    raise exception 'INVALID_PREVIEW_PHOTO';
  end if;
  select count(*) into next_order from public.preview_draft_photos where draft_id=p_draft_id;
  if next_order >= 3 then raise exception 'PREVIEW_PHOTO_LIMIT'; end if;
  return query
    insert into public.preview_draft_photos(draft_id,storage_path,mime_type,byte_size,sort_order)
    values(p_draft_id,p_storage_path,p_mime_type,p_byte_size,next_order)
    returning id, public.preview_draft_photos.sort_order;
end;
$$;

create or replace function public.claim_preview_draft(p_draft_id uuid, p_memorial_id uuid, p_token_hash text)
returns uuid language plpgsql security definer set search_path=public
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
  if draft_row.expires_at <= now() then raise exception 'PREVIEW_DRAFT_EXPIRED'; end if;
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
  from public.preview_draft_photos where draft_id=p_draft_id order by sort_order;

  update public.preview_drafts
  set claimed_user_id=auth.uid(),claimed_memorial_id=p_memorial_id,claimed_at=now()
  where id=p_draft_id;
  return p_memorial_id;
end;
$$;

revoke all on function public.claim_expired_preview_drafts(integer) from public, anon, authenticated;
revoke all on function public.reserve_preview_draft_claim(uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.release_preview_draft_claim(uuid,uuid) from public, anon, authenticated;
revoke all on function public.claim_preview_draft(uuid,uuid,text,uuid) from public, anon;
revoke all on function public.complete_expired_preview_draft_cleanup(uuid,uuid) from public, anon, authenticated;
revoke all on function public.release_expired_preview_draft_cleanup(uuid,uuid) from public, anon, authenticated;
revoke all on function public.reserve_preview_photo(uuid,text,text,integer) from public, anon, authenticated;
revoke all on function public.claim_preview_draft(uuid,uuid,text) from public, anon;
grant execute on function public.claim_expired_preview_drafts(integer) to service_role;
grant execute on function public.reserve_preview_draft_claim(uuid,text,uuid) to service_role;
grant execute on function public.release_preview_draft_claim(uuid,uuid) to service_role;
grant execute on function public.claim_preview_draft(uuid,uuid,text,uuid) to authenticated;
grant execute on function public.complete_expired_preview_draft_cleanup(uuid,uuid) to service_role;
grant execute on function public.release_expired_preview_draft_cleanup(uuid,uuid) to service_role;
grant execute on function public.reserve_preview_photo(uuid,text,text,integer) to service_role;
grant execute on function public.claim_preview_draft(uuid,uuid,text) to authenticated;

-- Claiming a preview copies source objects before its final DB transaction. Hold a
-- separate claim lease during that transfer so the cleanup worker cannot remove
-- source photos mid-copy. The HTTP handler has a hard 5-minute execution ceiling.
create or replace function public.reserve_preview_draft_claim(
  p_draft_id uuid, p_token_hash text, p_claim_token uuid
) returns boolean
language plpgsql security definer set search_path=public
as $$
declare draft_row public.preview_drafts;
begin
  select * into draft_row from public.preview_drafts where id=p_draft_id for update;
  if not found or p_token_hash is null or draft_row.token_hash <> p_token_hash
     or draft_row.claimed_at is not null
     or draft_row.expires_at <= clock_timestamp()
     or draft_row.cleanup_lease_token is not null
     or (draft_row.claim_lease_token is not null
         and draft_row.claim_lease_expires_at > clock_timestamp()) then
    raise exception 'PREVIEW_DRAFT_NOT_AVAILABLE';
  end if;
  update public.preview_drafts
  set claim_lease_token=p_claim_token,
      claim_lease_expires_at=clock_timestamp() + interval '15 minutes'
  where id=p_draft_id;
  return true;
end;
$$;

create or replace function public.release_preview_draft_claim(
  p_draft_id uuid, p_claim_token uuid
) returns boolean
language plpgsql security definer set search_path=public
as $$
declare updated_count integer;
begin
  update public.preview_drafts
  set claim_lease_token=null, claim_lease_expires_at=null
  where id=p_draft_id and claimed_at is null and claim_lease_token=p_claim_token;
  get diagnostics updated_count = row_count;
  return updated_count = 1;
end;
$$;

-- Replace the legacy three-argument claim RPC: a claim must own its transfer lease.
drop function if exists public.claim_preview_draft(uuid,uuid,text);
create or replace function public.claim_preview_draft(
  p_draft_id uuid, p_memorial_id uuid, p_token_hash text, p_claim_token uuid
) returns uuid language plpgsql security definer set search_path=public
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
  if draft_row.claim_lease_token is distinct from p_claim_token
     or draft_row.claim_lease_expires_at <= clock_timestamp() then
    raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID';
  end if;
  if draft_row.expires_at <= now() then raise exception 'PREVIEW_DRAFT_EXPIRED'; end if;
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
  from public.preview_draft_photos where draft_id=p_draft_id order by sort_order;

  update public.preview_drafts
  set claimed_user_id=auth.uid(),claimed_memorial_id=p_memorial_id,claimed_at=now(),
      claim_lease_token=null,claim_lease_expires_at=null
  where id=p_draft_id;
  return p_memorial_id;
end;
$$;

