-- Edición controlada de borradores y límite transaccional de tres fotos.
-- Aplicar después de 001 y 002 en Supabase de desarrollo.

drop policy if exists memorials_update_owner_admin on public.memorials;
create policy memorials_update_draft_owner on public.memorials
  for update to authenticated
  using (user_id = auth.uid() and is_preview_draft = true and is_public = false)
  with check (user_id = auth.uid() and is_preview_draft = true and is_public = false);

revoke update on public.memorials from anon, authenticated;
grant update (
  slug, category, full_name, birth_date, death_date, epitaph, biography_raw
) on public.memorials to authenticated;

-- Los archivos se guardan en {user_id}/{memorial_id}/{uuid}.{ext}.
drop policy if exists memorial_uploads_owner_read on storage.objects;
drop policy if exists memorial_uploads_owner_insert on storage.objects;
drop policy if exists memorial_uploads_owner_update on storage.objects;
drop policy if exists memorial_uploads_owner_delete on storage.objects;

create policy memorial_uploads_draft_owner_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'memorial-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.memorials m
      where m.id::text = (storage.foldername(name))[2]
        and m.user_id = auth.uid()
        and m.is_preview_draft = true
        and m.is_public = false
    )
  );

create policy memorial_uploads_draft_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'memorial-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.memorials m
      where m.id::text = (storage.foldername(name))[2]
        and m.user_id = auth.uid()
        and m.is_preview_draft = true
        and m.is_public = false
    )
  );

create policy memorial_uploads_draft_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'memorial-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.memorials m
      where m.id::text = (storage.foldername(name))[2]
        and m.user_id = auth.uid()
    )
  );

-- Garantiza el máximo de 3 fotos incluso ante solicitudes concurrentes.
create or replace function public.enforce_memorial_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare photo_count integer;
begin
  perform 1 from public.memorials
    where id = new.memorial_id and user_id = auth.uid()
      and is_preview_draft = true and is_public = false
    for update;
  if not found then
    raise exception 'Memorial draft not found or not owned by current user';
  end if;

  select count(*) into photo_count
    from public.media_items
    where memorial_id = new.memorial_id and media_type = 'photo';

  if photo_count >= 3 then
    raise exception 'MEMORIAL_PHOTO_LIMIT';
  end if;
  return new;
end;
$$;

drop trigger if exists memorial_photo_limit_before_insert on public.media_items;
create trigger memorial_photo_limit_before_insert
  before insert on public.media_items
  for each row when (new.media_type = 'photo')
  execute function public.enforce_memorial_photo_limit();

revoke insert, update, delete on public.media_items from anon;
revoke insert, update, delete on public.media_items from authenticated;
grant select on public.media_items to authenticated;
grant insert (memorial_id, owner_id, media_type, storage_path, caption, sort_order)
  on public.media_items to authenticated;

drop policy if exists media_insert_owner on public.media_items;
create policy media_insert_draft_photo_owner on public.media_items
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and media_type = 'photo'
    and exists (
      select 1 from public.memorials m
      where m.id = memorial_id and m.user_id = auth.uid()
        and m.is_preview_draft = true and m.is_public = false
    )
  );

-- Limitar tamaño y tipos permitidos también en la configuración del bucket.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id = 'memorial-uploads';
