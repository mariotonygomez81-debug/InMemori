-- Hito 194: preserve the explicit life-first story model through anonymous preview drafts and claim.
-- Existing anonymous drafts remain backward compatible with the memorial/not-specified defaults.
alter table public.preview_drafts
  add column if not exists story_purpose text not null default 'memorial',
  add column if not exists life_status text not null default 'not_specified';

do $preview_lifecycle_constraints$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.preview_drafts'::regclass and conname='preview_drafts_story_purpose_check') then
    alter table public.preview_drafts add constraint preview_drafts_story_purpose_check
      check (story_purpose in ('memorial','personal_story','pet_profile','family_album','celebration','legacy'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.preview_drafts'::regclass and conname='preview_drafts_life_status_check') then
    alter table public.preview_drafts add constraint preview_drafts_life_status_check
      check (life_status in ('alive','deceased','not_specified'));
  end if;
end
$preview_lifecycle_constraints$;

comment on column public.preview_drafts.story_purpose is 'Purpose explicitly selected by the anonymous visitor; copied unchanged to the owned private draft on claim.';
comment on column public.preview_drafts.life_status is 'Optional sensitive lifecycle state explicitly selected by the anonymous visitor; never inferred and never projected publicly by this migration.';

create or replace function public.finalize_preview_claim_transfer(p_transfer_id uuid,p_token_hash text,p_claim_token uuid,p_generation bigint)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.preview_claim_transfers; d public.preview_drafts; v_count integer;
begin
 if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
 select * into t from public.preview_claim_transfers where id=p_transfer_id;
 if not found or t.user_id<>auth.uid() then raise exception 'PREVIEW_CLAIM_TRANSFER_NOT_FOUND'; end if;
 if t.status='committed' then
  select * into d from public.preview_drafts where id=t.draft_id;
  if not found or d.token_hash is distinct from p_token_hash or d.claimed_user_id is distinct from auth.uid()
    or d.claimed_memorial_id is distinct from t.memorial_id
    or t.claim_token is distinct from p_claim_token or t.generation is distinct from p_generation then
    raise exception 'PREVIEW_CLAIM_TRANSFER_NOT_FOUND';
  end if;
  return t.memorial_id;
 end if;
 select * into d from public.preview_drafts where id=t.draft_id for update;
 if not found then raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID'; end if;
 select * into t from public.preview_claim_transfers where id=p_transfer_id for update;
 if not found or t.user_id<>auth.uid() then raise exception 'PREVIEW_CLAIM_TRANSFER_NOT_FOUND'; end if;
 if t.status='committed' then
  if d.token_hash is distinct from p_token_hash or d.claimed_user_id is distinct from auth.uid()
    or d.claimed_memorial_id is distinct from t.memorial_id
    or t.claim_token is distinct from p_claim_token or t.generation is distinct from p_generation then
    raise exception 'PREVIEW_CLAIM_TRANSFER_NOT_FOUND';
  end if;
  return t.memorial_id;
 end if;
 if t.status<>'preparing' or t.claim_token is distinct from p_claim_token or t.generation is distinct from p_generation then raise exception 'PREVIEW_CLAIM_TRANSFER_NOT_ACTIVE'; end if;
 if d.token_hash is distinct from p_token_hash or d.claimed_at is not null or d.cleanup_lease_token is not null
  or d.claim_lease_token is distinct from p_claim_token or d.claim_lease_generation is distinct from p_generation
  or d.claim_lease_expires_at is null or d.claim_lease_expires_at<=clock_timestamp() or d.expires_at<=clock_timestamp() then
  raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID'; end if;
 select count(*) into v_count from public.preview_claim_transfer_items where transfer_id=p_transfer_id and status='uploaded';
 if v_count<>t.source_photo_count or exists(select 1 from public.preview_claim_transfer_items where transfer_id=p_transfer_id and status<>'uploaded') then raise exception 'PREVIEW_CLAIM_TRANSFER_INCOMPLETE'; end if;
 if exists(select 1 from public.preview_draft_photos where draft_id=t.draft_id and upload_status<>'ready') then raise exception 'PREVIEW_PHOTO_UPLOAD_PENDING'; end if;
 if (select count(*) from public.preview_draft_photos where draft_id=t.draft_id)<>t.source_photo_count then raise exception 'PREVIEW_CLAIM_SNAPSHOT_CHANGED'; end if;
 if exists(select 1 from public.preview_claim_transfer_items i join public.preview_draft_photos p on p.id=i.photo_id
  where i.transfer_id=p_transfer_id and (p.draft_id<>t.draft_id or p.storage_path<>i.source_storage_path
   or p.mime_type<>i.mime_type or p.byte_size<>i.byte_size
   or i.destination_storage_path<>t.user_id::text||'/'||t.memorial_id::text||'/'||p.id::text||
    case p.mime_type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end)) then raise exception 'PREVIEW_CLAIM_SNAPSHOT_CHANGED'; end if;
 if exists(select 1 from public.memorials where id=t.memorial_id) then raise exception 'MEMORIAL_ID_ALREADY_EXISTS'; end if;
 insert into public.memorials(id,user_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,is_public,is_preview_draft)
 values(t.memorial_id,auth.uid(),'preview-'||replace(t.memorial_id::text,'-',''),d.category,d.story_purpose,d.life_status,d.full_name,d.birth_date,d.death_date,d.epitaph,d.biography_raw,false,true);
 insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order)
 select t.memorial_id,t.user_id,'photo',i.destination_storage_path,i.sort_order from public.preview_claim_transfer_items i
 where i.transfer_id=p_transfer_id and i.status='uploaded' order by i.sort_order;
 update public.preview_drafts set claimed_user_id=auth.uid(),claimed_memorial_id=t.memorial_id,claimed_at=clock_timestamp(),
  claim_lease_token=null,claim_lease_expires_at=null where id=t.draft_id;
 update public.preview_claim_transfers set status='committed',updated_at=clock_timestamp(),committed_at=clock_timestamp()
  where id=p_transfer_id and status='preparing';
 return t.memorial_id;
end; $$;

revoke all on function public.finalize_preview_claim_transfer(uuid,text,uuid,bigint) from public,anon;
grant execute on function public.finalize_preview_claim_transfer(uuid,text,uuid,bigint) to authenticated;
