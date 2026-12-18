-- Hito 036: transfer journal and item snapshots are durable evidence.
-- Versioned only; requires 036. Review/apply manually; never applied by this task.
-- Draft/photo rows may be deleted independently: draft_id and photo_id in the
-- journal are intentionally historical identifiers, not cascading FKs.
-- Deleting a transfer must never cascade-delete its immutable item evidence.

alter table public.preview_claim_transfer_items
  drop constraint if exists preview_claim_transfer_items_transfer_id_fkey;

alter table public.preview_claim_transfer_items
  add constraint preview_claim_transfer_items_transfer_id_fkey
  foreign key (transfer_id)
  references public.preview_claim_transfers(id)
  on delete restrict;

create or replace function public.prevent_preview_claim_journal_delete()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'PREVIEW_CLAIM_JOURNAL_DELETE_FORBIDDEN';
end;
$$;

drop trigger if exists preview_claim_transfers_prevent_delete
  on public.preview_claim_transfers;
create trigger preview_claim_transfers_prevent_delete
  before delete on public.preview_claim_transfers
  for each row execute function public.prevent_preview_claim_journal_delete();

drop trigger if exists preview_claim_transfer_items_prevent_delete
  on public.preview_claim_transfer_items;
create trigger preview_claim_transfer_items_prevent_delete
  before delete on public.preview_claim_transfer_items
  for each row execute function public.prevent_preview_claim_journal_delete();

revoke all on function public.prevent_preview_claim_journal_delete()
  from public, anon, authenticated, service_role;

comment on function public.prevent_preview_claim_journal_delete() is
  'Blocks deletion of durable preview claim transfer and item evidence; state transitions remain governed by the existing RPCs.';
