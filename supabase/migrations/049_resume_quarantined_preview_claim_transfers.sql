-- Hito 054: resume quarantined preview claim transfers without changing memorial identity.
-- Versioned only. CI applies this migration only to disposable PostgreSQL; never apply remotely here.
-- Requires durable preview claim journal migrations 036 and 040.
create or replace function public.guard_preview_claim_transfer_snapshot()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.id is distinct from old.id or new.draft_id is distinct from old.draft_id
    or new.user_id is distinct from old.user_id or new.memorial_id is distinct from old.memorial_id
    or new.source_photo_count is distinct from old.source_photo_count
    or new.created_at is distinct from old.created_at then
    raise exception 'PREVIEW_CLAIM_TRANSFER_SNAPSHOT_IMMUTABLE';
  end if;
  if old.status='preparing' then
    if new.status not in ('committed','quarantined')
      or new.claim_token is distinct from old.claim_token
      or new.generation is distinct from old.generation then
      raise exception 'PREVIEW_CLAIM_TRANSFER_TRANSITION_INVALID';
    end if;
  elsif old.status='quarantined' then
    if new.status<>'preparing' or new.generation<=old.generation
      or new.claim_token is not distinct from old.claim_token or new.committed_at is not null then
      raise exception 'PREVIEW_CLAIM_TRANSFER_RESUME_INVALID';
    end if;
  else
    raise exception 'PREVIEW_CLAIM_TRANSFER_TERMINAL_IMMUTABLE';
  end if;
  if new.status='committed' then
    if new.committed_at is null or new.committed_at<old.created_at then
      raise exception 'PREVIEW_CLAIM_TRANSFER_COMMIT_TIME_INVALID';
    end if;
    new.updated_at:=greatest(new.updated_at,new.committed_at);
  elsif new.committed_at is not null then
    raise exception 'PREVIEW_CLAIM_TRANSFER_COMMIT_TIME_INVALID';
  end if;
  if new.updated_at<old.updated_at then
    raise exception 'PREVIEW_CLAIM_TRANSFER_UPDATED_AT_INVALID';
  end if;
  return new;
end; $$;

create or replace function public.guard_preview_claim_transfer_item_snapshot()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.id is distinct from old.id or new.transfer_id is distinct from old.transfer_id
    or new.photo_id is distinct from old.photo_id or new.source_storage_path is distinct from old.source_storage_path
    or new.destination_storage_path is distinct from old.destination_storage_path
    or new.mime_type is distinct from old.mime_type or new.byte_size is distinct from old.byte_size
    or new.sort_order is distinct from old.sort_order or new.created_at is distinct from old.created_at then
    raise exception 'PREVIEW_CLAIM_ITEM_SNAPSHOT_IMMUTABLE';
  end if;
  if old.status='reserved' and new.status<>'uploading' then
    raise exception 'PREVIEW_CLAIM_ITEM_TRANSITION_INVALID';
  elsif old.status='uploading' and new.status not in ('uploaded','ambiguous') then
    raise exception 'PREVIEW_CLAIM_ITEM_TRANSITION_INVALID';
  elsif old.status='ambiguous' and new.status<>'uploading' then
    raise exception 'PREVIEW_CLAIM_ITEM_TRANSITION_INVALID';
  elsif old.status not in ('reserved','uploading','ambiguous') then
    raise exception 'PREVIEW_CLAIM_ITEM_TERMINAL_IMMUTABLE';
  end if;
  if new.updated_at<old.updated_at then
    raise exception 'PREVIEW_CLAIM_ITEM_UPDATED_AT_INVALID';
  end if;
  return new;
end; $$;

create or replace function public.mark_preview_claim_item_uploading(
 p_transfer_id uuid,p_photo_id uuid,p_claim_token uuid,p_generation bigint
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 update public.preview_claim_transfer_items i set status='uploading',updated_at=clock_timestamp()
 from public.preview_claim_transfers t,public.preview_drafts d
 where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and t.id=i.transfer_id
  and t.status='preparing' and t.claim_token=p_claim_token and t.generation=p_generation
  and d.id=t.draft_id and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
  and d.claim_lease_expires_at>clock_timestamp() and i.status in ('reserved','ambiguous');
 v:=found; if v then return true; end if;
 return exists(select 1 from public.preview_claim_transfer_items i
  join public.preview_claim_transfers t on t.id=i.transfer_id join public.preview_drafts d on d.id=t.draft_id
  where i.transfer_id=p_transfer_id and i.photo_id=p_photo_id and i.status in ('uploading','uploaded')
   and t.status='preparing' and t.claim_token=p_claim_token and t.generation=p_generation
   and d.claim_lease_token=p_claim_token and d.claim_lease_generation=p_generation
   and d.claim_lease_expires_at>clock_timestamp());
end; $$;

create or replace function public.resume_preview_claim_transfer(
 p_draft_id uuid,p_token_hash text,p_claim_token uuid,p_user_id uuid,p_generation bigint
) returns table(transfer_id uuid,generation bigint,memorial_id uuid,photo_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.preview_drafts; t public.preview_claim_transfers; v_count integer;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_user_id is null or p_claim_token is null or p_generation is null then
  raise exception 'INVALID_PREVIEW_CLAIM_RESUME';
 end if;
 select * into d from public.preview_drafts where id=p_draft_id for update;
 if not found or d.token_hash is distinct from p_token_hash or d.claimed_at is not null
  or d.expires_at<=clock_timestamp() or d.cleanup_lease_token is not null
  or d.claim_lease_token is distinct from p_claim_token or d.claim_lease_generation<>p_generation
  or d.claim_lease_expires_at is null or d.claim_lease_expires_at<=clock_timestamp() then
  raise exception 'PREVIEW_DRAFT_CLAIM_LEASE_INVALID';
 end if;
 update public.preview_claim_transfers set status='quarantined',updated_at=clock_timestamp()
  where draft_id=p_draft_id and user_id=p_user_id and status='preparing' and generation<p_generation;
 update public.preview_claim_transfer_items i set status='ambiguous',updated_at=clock_timestamp()
  from public.preview_claim_transfers x
  where i.transfer_id=x.id and x.draft_id=p_draft_id and x.user_id=p_user_id
   and x.status='quarantined' and x.generation<p_generation and i.status='uploading';
 select * into t from public.preview_claim_transfers
  where draft_id=p_draft_id and user_id=p_user_id and status='quarantined'
  order by generation desc,created_at desc,id desc limit 1 for update;
 if not found then return; end if;
 select count(*) into v_count from public.preview_claim_transfer_items i where i.transfer_id=t.id;
 if v_count<>t.source_photo_count
  or v_count<>(select count(*) from public.preview_draft_photos where draft_id=p_draft_id)
  or exists(select 1 from public.preview_claim_transfer_items i
   left join public.preview_draft_photos p on p.id=i.photo_id
   where i.transfer_id=t.id and (p.id is null or p.draft_id<>p_draft_id
    or p.storage_path<>i.source_storage_path or p.mime_type<>i.mime_type
    or p.byte_size<>i.byte_size or p.sort_order<>i.sort_order or p.upload_status<>'ready')) then
  raise exception 'PREVIEW_CLAIM_SNAPSHOT_CHANGED';
 end if;
 update public.preview_claim_transfers set status='preparing',claim_token=p_claim_token,
  generation=p_generation,updated_at=clock_timestamp(),committed_at=null
  where id=t.id and status='quarantined';
 if not found then raise exception 'PREVIEW_CLAIM_RESUME_RACE'; end if;
 return query select t.id,p_generation,t.memorial_id,t.source_photo_count;
end; $$;

revoke all on function public.resume_preview_claim_transfer(uuid,text,uuid,uuid,bigint)
 from public,anon,authenticated;
grant execute on function public.resume_preview_claim_transfer(uuid,text,uuid,uuid,bigint) to service_role;
comment on function public.resume_preview_claim_transfer(uuid,text,uuid,uuid,bigint) is
 'Resumes the latest same-user quarantined transfer only when the draft photo snapshot is unchanged; preserves memorial ID and immutable destinations.';
