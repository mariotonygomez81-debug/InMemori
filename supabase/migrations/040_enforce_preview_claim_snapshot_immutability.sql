-- Hito 036: protect immutable snapshot identity and terminal journal states.
-- Versioned only. No remote application is performed by this change.

create or replace function public.guard_preview_claim_transfer_snapshot()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.draft_id is distinct from old.draft_id
    or new.user_id is distinct from old.user_id
    or new.memorial_id is distinct from old.memorial_id
    or new.claim_token is distinct from old.claim_token
    or new.generation is distinct from old.generation
    or new.source_photo_count is distinct from old.source_photo_count
    or new.created_at is distinct from old.created_at then
    raise exception 'PREVIEW_CLAIM_TRANSFER_SNAPSHOT_IMMUTABLE';
  end if;

  if old.status <> 'preparing' then
    raise exception 'PREVIEW_CLAIM_TRANSFER_TERMINAL_IMMUTABLE';
  end if;

  if new.status not in ('committed', 'quarantined') then
    raise exception 'PREVIEW_CLAIM_TRANSFER_TRANSITION_INVALID';
  end if;

  if new.status = 'committed' then
    if new.committed_at is null or new.committed_at < old.created_at then
      raise exception 'PREVIEW_CLAIM_TRANSFER_COMMIT_TIME_INVALID';
    end if;
    -- Separate clock_timestamp() calls in the existing finalize UPDATE may
    -- differ by microseconds. Normalize updated_at so history remains ordered.
    new.updated_at := greatest(new.updated_at, new.committed_at);
  elsif new.committed_at is not null then
    raise exception 'PREVIEW_CLAIM_TRANSFER_COMMIT_TIME_INVALID';
  end if;

  if new.updated_at < old.updated_at then
    raise exception 'PREVIEW_CLAIM_TRANSFER_UPDATED_AT_INVALID';
  end if;

  return new;
end;
$$;

create or replace function public.guard_preview_claim_transfer_item_snapshot()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.transfer_id is distinct from old.transfer_id
    or new.photo_id is distinct from old.photo_id
    or new.source_storage_path is distinct from old.source_storage_path
    or new.destination_storage_path is distinct from old.destination_storage_path
    or new.mime_type is distinct from old.mime_type
    or new.byte_size is distinct from old.byte_size
    or new.sort_order is distinct from old.sort_order
    or new.created_at is distinct from old.created_at then
    raise exception 'PREVIEW_CLAIM_ITEM_SNAPSHOT_IMMUTABLE';
  end if;

  if old.status = 'reserved' then
    if new.status <> 'uploading' then
      raise exception 'PREVIEW_CLAIM_ITEM_TRANSITION_INVALID';
    end if;
  elsif old.status = 'uploading' then
    if new.status not in ('uploaded', 'ambiguous') then
      raise exception 'PREVIEW_CLAIM_ITEM_TRANSITION_INVALID';
    end if;
  else
    raise exception 'PREVIEW_CLAIM_ITEM_TERMINAL_IMMUTABLE';
  end if;

  if new.updated_at < old.updated_at then
    raise exception 'PREVIEW_CLAIM_ITEM_UPDATED_AT_INVALID';
  end if;

  return new;
end;
$$;

drop trigger if exists preview_claim_transfer_snapshot_guard
  on public.preview_claim_transfers;
create trigger preview_claim_transfer_snapshot_guard
  before update on public.preview_claim_transfers
  for each row execute function public.guard_preview_claim_transfer_snapshot();

drop trigger if exists preview_claim_transfer_item_snapshot_guard
  on public.preview_claim_transfer_items;
create trigger preview_claim_transfer_item_snapshot_guard
  before update on public.preview_claim_transfer_items
  for each row execute function public.guard_preview_claim_transfer_item_snapshot();

revoke all on function public.guard_preview_claim_transfer_snapshot()
  from public, anon, authenticated, service_role;
revoke all on function public.guard_preview_claim_transfer_item_snapshot()
  from public, anon, authenticated, service_role;

comment on function public.guard_preview_claim_transfer_snapshot() is
  'Protects transfer identity and permits only preparing-to-committed or preparing-to-quarantined transitions.';
comment on function public.guard_preview_claim_transfer_item_snapshot() is
  'Protects immutable source/destination metadata and permits only reserved-to-uploading and uploading-to-uploaded/ambiguous transitions.';
