-- Hito 036: coordinate private paid-photo deletion with public Storage cleanup.
-- Versioned only. Requires migrations 024 and 027; do not apply without explicit authorization.
-- Prevents the private cleanup worker from deleting the media_items row while a
-- memorial-public object still needs its independent leased cleanup.

create or replace function public.hide_public_copy_when_paid_photo_deleting()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.upload_status is distinct from 'deleting'
     and new.upload_status = 'deleting'
     and new.media_type = 'photo'
     and new.public_storage_path is not null
     and new.public_visible is true then
    -- This nested UPDATE fires migration 024's public cleanup guard. It marks
    -- the object immediately eligible without touching Storage in this transaction.
    update public.media_items
    set public_visible = false
    where id = new.id
      and public_storage_path = new.public_storage_path
      and public_visible is true;
  end if;
  return new;
end;
$$;

drop trigger if exists media_items_hide_public_copy_on_paid_delete on public.media_items;
create trigger media_items_hide_public_copy_on_paid_delete
after update of upload_status on public.media_items
for each row
execute function public.hide_public_copy_when_paid_photo_deleting();

create or replace function public.prevent_paid_photo_metadata_delete_before_public_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.media_type = 'photo'
     and old.upload_status = 'deleting'
     and old.public_storage_path is not null then
    -- The private cleanup completion transaction rolls back, retaining its
    -- queue row and media reference until worker 024 clears this public path.
    raise exception 'PUBLIC_STORAGE_CLEANUP_PENDING';
  end if;
  return old;
end;
$$;

drop trigger if exists media_items_require_public_cleanup_before_paid_delete on public.media_items;
create trigger media_items_require_public_cleanup_before_paid_delete
before delete on public.media_items
for each row
execute function public.prevent_paid_photo_metadata_delete_before_public_cleanup();

revoke all on function public.hide_public_copy_when_paid_photo_deleting() from public, anon, authenticated;
revoke all on function public.prevent_paid_photo_metadata_delete_before_public_cleanup() from public, anon, authenticated;

comment on function public.hide_public_copy_when_paid_photo_deleting() is
  'Hides a published paid photo when private deletion/replacement is queued, activating migration 024 cleanup.';
comment on function public.prevent_paid_photo_metadata_delete_before_public_cleanup() is
  'Keeps media_items metadata and private cleanup queue retryable until the public Storage path is confirmed cleared.';
