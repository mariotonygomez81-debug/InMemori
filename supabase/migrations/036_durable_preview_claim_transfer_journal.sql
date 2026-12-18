-- Hito 036: durable journal for anonymous preview photo claim transfers.
-- Versioned only. Review and apply manually; never run automatically.
-- Requires migrations 009, 026 and 031.
alter table public.preview_drafts add column if not exists claim_lease_generation bigint not null default 0 check (claim_lease_generation >= 0);
create table if not exists public.preview_claim_transfers (
 id uuid primary key default gen_random_uuid(), draft_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade, memorial_id uuid not null unique,
 claim_token uuid not null, generation bigint not null check(generation>0),
 status text not null check(status in ('preparing','committed','quarantined')),
 source_photo_count integer not null check(source_photo_count between 0 and 3),
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 committed_at timestamptz, unique(draft_id,generation),
 check((status='committed' and committed_at is not null) or (status<>'committed' and committed_at is null))
);
create index if not exists preview_claim_transfers_draft_status_idx on public.preview_claim_transfers(draft_id,generation desc,status);
create index if not exists preview_claim_transfers_stale_idx on public.preview_claim_transfers(updated_at) where status='preparing';
create table if not exists public.preview_claim_transfer_items (
 id uuid primary key default gen_random_uuid(),
 transfer_id uuid not null references public.preview_claim_transfers(id) on delete cascade,
 photo_id uuid not null, source_storage_path text not null, destination_storage_path text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 byte_size integer not null check(byte_size between 1 and 5242880), sort_order smallint not null check(sort_order between 0 and 2),
 status text not null check(status in ('reserved','uploading','uploaded','ambiguous')),
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 unique(transfer_id,photo_id), unique(transfer_id,sort_order)
);
create index if not exists preview_claim_transfer_items_status_idx on public.preview_claim_transfer_items(transfer_id,status);
alter table public.preview_claim_transfers enable row level security;
alter table public.preview_claim_transfer_items enable row level security;
revoke all on public.preview_claim_transfers,public.preview_claim_transfer_items from public,anon,authenticated,service_role;
grant select on public.preview_claim_transfers,public.preview_claim_transfer_items to service_role;

create or replace function public.reserve_preview_draft_claim(p_draft_id uuid,p_token_hash text,p_claim_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.preview_drafts;
begin
 select * into d from public.preview_drafts where id=p_draft_id for update;
 if not found or p_token_hash is null or p_claim_token is null or d.token_hash<>p_token_hash
  or d.claimed_at is not null or d.expires_at<=clock_timestamp() or d.cleanup_lease_token is not null
  or (d.claim_lease_token is not null and d.claim_lease_expires_at>clock_timestamp()) then raise exception 'PREVIEW_DRAFT_NOT_AVAILABLE'; end if;
 update public.preview_drafts set claim_lease_token=p_claim_token,
  claim_lease_expires_at=clock_timestamp()+interval '15 minutes',claim_lease_generation=claim_lease_generation+1
  where id=p_draft_id;
 return true;
end; $$;

create or replace function public.begin_preview_claim_transfer(p_draft_id uuid,p_token_hash text,p_claim_token uuid,p_user_id uuid,p_memorial_id uuid)
returns table(transfer_id uuid,generation bigint,photo_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.preview_drafts; v_generation bigint; v_transfer uuid; v_count integer;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_user_id is null or p_memorial_id is null then raise exception 'INVALID_PREVIEW_CLAIM_TRANSFER'; end if;
 select * into d from public.preview_drafts where id=p_draft_id for update;
 if not found or d.token_hash is distinct from p_token_hash or d.claimed_at is not null or d.expires_at<=clock_timestamp()
  or d.cleanup_lease_token is not null or d.claim_lease_token is distinct from p_claim_token
  or d.claim_lease_expires_at is null or d.claim_lease_expires_at<=clock_timestamp() then raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID'; end if;
 v_generation:=d.claim_lease_generation;
 if v_generation<1 then raise exception 'PREVIEW_CLAIM_GENERATION_INVALID'; end if;
 if exists(select 1 from public.preview_draft_photos where draft_id=p_draft_id and upload_status<>'ready') then raise exception 'PREVIEW_PHOTO_UPLOAD_PENDING'; end if;
 select count(*) into v_count from public.preview_draft_photos where draft_id=p_draft_id;
 if v_count>3 then raise exception 'PREVIEW_PHOTO_SNAPSHOT_INVALID'; end if;
 update public.preview_claim_transfers set status='quarantined',updated_at=clock_timestamp()
  where draft_id=p_draft_id and status='preparing' and generation<v_generation;
 update public.preview_claim_transfer_items i set status='ambiguous',updated_at=clock_timestamp()
  from public.preview_claim_transfers t
  where i.transfer_id=t.id and t.draft_id=p_draft_id and t.status='quarantined'
    and t.generation<v_generation and i.status='uploading';
 insert into public.preview_claim_transfers(draft_id,user_id,memorial_id,claim_token,generation,status,source_photo_count)
  values(p_draft_id,p_user_id,p_memorial_id,p_claim_token,v_generation,'preparing',v_count) returning id into v_transfer;
 insert into public.preview_claim_transfer_items(transfer_id,photo_id,source_storage_path,destination_storage_path,mime_type,byte_size,sort_order,status)
 select v_transfer,p.id,p.storage_path,p_user_id::text||'/'||p_memorial_id::text||'/'||p.id::text||
  case p.mime_type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end,
  p.mime_type,p.byte_size,p.sort_order,'reserved'
 from public.preview_draft_photos p where p.draft_id=p_draft_id and p.upload_status='ready' order by p.sort_order;
 return query select v_transfer,v_generation,v_count;
end; $$;

create or replace function public.mark_preview_claim_item_uploading(p_transfer_id uuid,p_photo_id uuid,p_claim_token uuid,p_generation bigint)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 update public.preview_claim_transfer_items i set status='uploading',updated_at=clock_timestamp()
 from public.preview_claim_transfers t,public.preview_drafts d
 where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and t.id=i.transfer_id and t.status='preparing'
  and t.claim_token=p_claim_token and t.generation=p_generation and d.id=t.draft_id
  and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
  and d.claim_lease_expires_at>clock_timestamp() and i.status='reserved';
 v:=found; if v then return true; end if;
 return exists(select 1 from public.preview_claim_transfer_items i
  join public.preview_claim_transfers t on t.id=i.transfer_id
  join public.preview_drafts d on d.id=t.draft_id
  where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and i.status in ('uploading','uploaded')
  and t.status='preparing' and t.claim_token=p_claim_token and t.generation=p_generation
  and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
  and d.claim_lease_expires_at>clock_timestamp());
end; $$;

create or replace function public.ack_preview_claim_item_upload(p_transfer_id uuid,p_photo_id uuid,p_claim_token uuid,p_generation bigint)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 update public.preview_claim_transfer_items i set status='uploaded',updated_at=clock_timestamp()
 from public.preview_claim_transfers t,public.preview_drafts d
 where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and t.id=i.transfer_id and t.status='preparing'
  and t.claim_token=p_claim_token and t.generation=p_generation and d.id=t.draft_id
  and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
  and d.claim_lease_expires_at>clock_timestamp() and i.status='uploading';
 v:=found; if v then return true; end if;
 return exists(select 1 from public.preview_claim_transfer_items i
  join public.preview_claim_transfers t on t.id=i.transfer_id
  join public.preview_drafts d on d.id=t.draft_id
  where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and i.status='uploaded'
  and t.status='preparing' and t.claim_token=p_claim_token and t.generation=p_generation
  and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
  and d.claim_lease_expires_at>clock_timestamp());
end; $$;

create or replace function public.quarantine_preview_claim_transfer(p_transfer_id uuid,p_claim_token uuid,p_generation bigint)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_draft uuid;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 select draft_id into v_draft from public.preview_claim_transfers
  where id=p_transfer_id and claim_token=p_claim_token and generation=p_generation;
 if not found then return false; end if;
 perform 1 from public.preview_drafts where id=v_draft for update;
 select draft_id into v_draft from public.preview_claim_transfers
  where id=p_transfer_id and claim_token=p_claim_token and generation=p_generation
    and status in ('preparing','quarantined') for update;
 if not found then return false; end if;
 update public.preview_claim_transfers set status='quarantined',updated_at=clock_timestamp()
  where id=p_transfer_id and claim_token=p_claim_token and generation=p_generation and status='preparing';
 update public.preview_claim_transfer_items set status='ambiguous',updated_at=clock_timestamp()
  where transfer_id=p_transfer_id and status='uploading';
 update public.preview_drafts set claim_lease_token=null,claim_lease_expires_at=null
  where id=v_draft and claim_lease_token=p_claim_token and claim_lease_generation=p_generation;
 return true;
end; $$;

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
 insert into public.memorials(id,user_id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,is_public,is_preview_draft)
 values(t.memorial_id,auth.uid(),'preview-'||replace(t.memorial_id::text,'-',''),d.category,d.full_name,d.birth_date,d.death_date,d.epitaph,d.biography_raw,false,true);
 insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order)
 select t.memorial_id,t.user_id,'photo',i.destination_storage_path,i.sort_order from public.preview_claim_transfer_items i
 where i.transfer_id=p_transfer_id and i.status='uploaded' order by i.sort_order;
 update public.preview_drafts set claimed_user_id=auth.uid(),claimed_memorial_id=t.memorial_id,claimed_at=clock_timestamp(),
  claim_lease_token=null,claim_lease_expires_at=null where id=t.draft_id;
 update public.preview_claim_transfers set status='committed',updated_at=clock_timestamp(),committed_at=clock_timestamp()
  where id=p_transfer_id and status='preparing';
 return t.memorial_id;
end; $$;

revoke all on function public.claim_preview_draft(uuid,uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.begin_preview_claim_transfer(uuid,text,uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.mark_preview_claim_item_uploading(uuid,uuid,uuid,bigint) from public,anon,authenticated;
revoke all on function public.ack_preview_claim_item_upload(uuid,uuid,uuid,bigint) from public,anon,authenticated;
revoke all on function public.quarantine_preview_claim_transfer(uuid,uuid,bigint) from public,anon,authenticated;
revoke all on function public.finalize_preview_claim_transfer(uuid,text,uuid,bigint) from public,anon;
grant execute on function public.begin_preview_claim_transfer(uuid,text,uuid,uuid,uuid) to service_role;
grant execute on function public.mark_preview_claim_item_uploading(uuid,uuid,uuid,bigint) to service_role;
grant execute on function public.ack_preview_claim_item_upload(uuid,uuid,uuid,bigint) to service_role;
grant execute on function public.quarantine_preview_claim_transfer(uuid,uuid,bigint) to service_role;
grant execute on function public.finalize_preview_claim_transfer(uuid,text,uuid,bigint) to authenticated;
comment on table public.preview_claim_transfers is 'Durable journal of anonymous preview claim attempts. Quarantined attempts are retained; no Storage object is deleted based on an ambiguous result.';
comment on table public.preview_claim_transfer_items is 'Immutable source/destination snapshot registered before any permanent Storage upload.';
