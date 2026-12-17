-- Hito 026: galería privada para memoriales de órdenes pagadas.
-- Solo se aplica manualmente; nunca ejecutar contra Supabase remoto desde esta tarea.

alter table public.media_items
  add column if not exists upload_status text not null default 'ready'
    check (upload_status in ('pending','ready')),
  add column if not exists mime_type text,
  add column if not exists content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}
  add column if not exists byte_size bigint check (byte_size is null or byte_size between 1 and 5242880),
  add column if not exists replacement_for uuid references public.media_items(id) on delete set null;

create unique index if not exists media_items_memorial_photo_hash_uidx
  on public.media_items(memorial_id, content_sha256)
  where media_type='photo' and content_sha256 is not null;

create index if not exists media_items_paid_gallery_idx
  on public.media_items(memorial_id, sort_order, created_at)
  where media_type='photo' and upload_status='ready';

-- Los metadatos de galerías pagas se escriben exclusivamente mediante RPCs service_role.
revoke insert, update, delete on public.media_items from anon, authenticated;
grant select on public.media_items to authenticated;
-- La vista previa gratuita conserva su inserción acotada; el trigger diferencia el memorial sin orden.
grant insert (memorial_id, owner_id, media_type, storage_path, caption, sort_order)
  on public.media_items to authenticated;

create or replace function public.reserve_paid_memorial_photo(
  p_memorial_id uuid, p_owner_id uuid, p_storage_path text,
  p_mime_type text, p_byte_size bigint, p_content_sha256 text, p_replacement_id uuid default null
) returns table(media_id uuid, sort_order integer, photo_limit integer)
language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; current_count integer; next_order integer; target public.media_items;
begin
  if p_storage_path is null or p_storage_path !~ ('^'||p_owner_id::text||'/'||p_memorial_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or p_mime_type not in ('image/jpeg','image/png','image/webp')
     or p_byte_size < 1 or p_byte_size > 5242880
     or p_content_sha256 is null or p_content_sha256 !~ '^[0-9a-f]{64}
    raise exception 'INVALID_PAID_PHOTO_METADATA';
  end if;
  select * into m from public.memorials where id=p_memorial_id for update;
  if not found or m.user_id<>p_owner_id or m.order_id is null or not m.is_preview_draft or m.is_public then
    raise exception 'PAID_MEMORIAL_NOT_OWNED';
  end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.slug not in ('esencial','homenaje','legado')
     or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  if p_replacement_id is not null then
    select * into target from public.media_items
      where id=p_replacement_id and memorial_id=p_memorial_id and owner_id=p_owner_id
        and media_type='photo' and upload_status='ready' for update;
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
  end if;
  if exists(select 1 from public.media_items where memorial_id=p_memorial_id and media_type='photo'
      and content_sha256=p_content_sha256 and (p_replacement_id is null or id<>p_replacement_id)) then
    raise exception 'DUPLICATE_PHOTO';
  end if;
  select count(*) into current_count from public.media_items
    where memorial_id=p_memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (p_replacement_id is null or id<>p_replacement_id);
  if current_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  select coalesce(max(mi.sort_order)+1,0) into next_order
    from public.media_items mi where mi.memorial_id=p_memorial_id and mi.media_type='photo';
  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order,upload_status,mime_type,byte_size,content_sha256,replacement_for)
    values(p_memorial_id,p_owner_id,'photo',p_storage_path,next_order,'pending',p_mime_type,p_byte_size,p_content_sha256,p_replacement_id)
    returning id into media_id;
  sort_order:=next_order; photo_limit:=p.max_photos;
  return next;
end; $$;

create or replace function public.finalize_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; replaced_id uuid;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending' for update;
  if not found then return false; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  replaced_id:=item.replacement_for;
  update public.media_items set upload_status='ready',replacement_for=null where id=p_media_id;
  if replaced_id is not null then delete from public.media_items where id=replaced_id and memorial_id=item.memorial_id and owner_id=p_owner_id; end if;
  return true;
end; $$;

create or replace function public.release_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  delete from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  return found;
end; $$;

create or replace function public.delete_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready' for update;
  if not found then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  delete from public.media_items where id=p_media_id;
  return item.storage_path;
end; $$;

create or replace function public.reorder_paid_memorial_photos(p_memorial_id uuid,p_owner_id uuid,p_photo_ids uuid[])
returns boolean language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p uuid; i integer:=0; actual_count integer;
begin
  select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select count(*) into actual_count from public.media_items where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready';
  if coalesce(array_length(p_photo_ids,1),0)<>actual_count
     or (select count(distinct x) from unnest(p_photo_ids) x)<>actual_count
     or exists(select 1 from unnest(p_photo_ids) x where not exists(select 1 from public.media_items mi where mi.id=x and mi.memorial_id=p_memorial_id and mi.owner_id=p_owner_id and mi.media_type='photo' and mi.upload_status='ready')) then
    raise exception 'INVALID_PHOTO_ORDER';
  end if;
  foreach p in array p_photo_ids loop
    update public.media_items set sort_order=i where id=p and memorial_id=p_memorial_id and owner_id=p_owner_id;
    i:=i+1;
  end loop;
  return true;
end; $$;

revoke all on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,text,uuid) from public,anon,authenticated;
revoke all on function public.finalize_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,text,uuid) to service_role;
grant execute on function public.finalize_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) to service_role;

-- Reemplaza el límite heredado de 3 fotos: sigue aplicándolo a preview gratis,
-- y permite al backend service_role reservar fotos de órdenes pagadas con el cupo del plan.
create or replace function public.enforce_memorial_photo_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; photo_count integer;
begin
  select * into m from public.memorials where id=new.memorial_id for update;
  if not found then raise exception 'MEMORIAL_NOT_FOUND'; end if;
  if m.order_id is null then
    if m.user_id is distinct from auth.uid() or m.is_preview_draft is not true or m.is_public is not false then
      raise exception 'MEMORIAL_DRAFT_NOT_OWNED';
    end if;
    select count(*) into photo_count from public.media_items
      where memorial_id=new.memorial_id and media_type='photo'
        and (upload_status='ready' or upload_status='pending');
    if photo_count >= 3 then raise exception 'MEMORIAL_PHOTO_LIMIT'; end if;
    return new;
  end if;
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'PAID_GALLERY_BACKEND_ONLY'; end if;
  select * into o from public.orders where id=m.order_id and user_id=m.user_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  select count(*) into photo_count from public.media_items
    where memorial_id=new.memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (new.replacement_for is null or id<>new.replacement_for);
  if photo_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  return new;
end; $$;
),
  add column if not exists byte_size bigint check (byte_size is null or byte_size between 1 and 5242880),
  add column if not exists replacement_for uuid references public.media_items(id) on delete set null;

create index if not exists media_items_paid_gallery_idx
  on public.media_items(memorial_id, sort_order, created_at)
  where media_type='photo' and upload_status='ready';

-- Los metadatos de galerías pagas se escriben exclusivamente mediante RPCs service_role.
revoke insert, update, delete on public.media_items from anon, authenticated;
grant select on public.media_items to authenticated;
-- La vista previa gratuita conserva su inserción acotada; el trigger diferencia el memorial sin orden.
grant insert (memorial_id, owner_id, media_type, storage_path, caption, sort_order)
  on public.media_items to authenticated;

create or replace function public.reserve_paid_memorial_photo(
  p_memorial_id uuid, p_owner_id uuid, p_storage_path text,
  p_mime_type text, p_byte_size bigint, p_replacement_id uuid default null
) returns table(media_id uuid, sort_order integer, photo_limit integer)
language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; current_count integer; next_order integer; target public.media_items;
begin
  if p_storage_path is null or p_storage_path !~ ('^'||p_owner_id::text||'/'||p_memorial_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or p_mime_type not in ('image/jpeg','image/png','image/webp')
     or p_byte_size < 1 or p_byte_size > 5242880 then
    raise exception 'INVALID_PAID_PHOTO_METADATA';
  end if;
  select * into m from public.memorials where id=p_memorial_id for update;
  if not found or m.user_id<>p_owner_id or m.order_id is null or not m.is_preview_draft or m.is_public then
    raise exception 'PAID_MEMORIAL_NOT_OWNED';
  end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.slug not in ('esencial','homenaje','legado')
     or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  if p_replacement_id is not null then
    select * into target from public.media_items
      where id=p_replacement_id and memorial_id=p_memorial_id and owner_id=p_owner_id
        and media_type='photo' and upload_status='ready' for update;
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
  end if;
  select count(*) into current_count from public.media_items
    where memorial_id=p_memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (p_replacement_id is null or id<>p_replacement_id);
  if current_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  select coalesce(max(mi.sort_order)+1,0) into next_order
    from public.media_items mi where mi.memorial_id=p_memorial_id and mi.media_type='photo';
  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order,upload_status,mime_type,byte_size,replacement_for)
    values(p_memorial_id,p_owner_id,'photo',p_storage_path,next_order,'pending',p_mime_type,p_byte_size,p_replacement_id)
    returning id into media_id;
  sort_order:=next_order; photo_limit:=p.max_photos;
  return next;
end; $$;

create or replace function public.finalize_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; replaced_id uuid;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending' for update;
  if not found then return false; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  replaced_id:=item.replacement_for;
  update public.media_items set upload_status='ready',replacement_for=null where id=p_media_id;
  if replaced_id is not null then delete from public.media_items where id=replaced_id and memorial_id=item.memorial_id and owner_id=p_owner_id; end if;
  return true;
end; $$;

create or replace function public.release_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  delete from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  return found;
end; $$;

create or replace function public.delete_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready' for update;
  if not found then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  delete from public.media_items where id=p_media_id;
  return item.storage_path;
end; $$;

create or replace function public.reorder_paid_memorial_photos(p_memorial_id uuid,p_owner_id uuid,p_photo_ids uuid[])
returns boolean language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p uuid; i integer:=0; actual_count integer;
begin
  select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select count(*) into actual_count from public.media_items where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready';
  if coalesce(array_length(p_photo_ids,1),0)<>actual_count
     or (select count(distinct x) from unnest(p_photo_ids) x)<>actual_count
     or exists(select 1 from unnest(p_photo_ids) x where not exists(select 1 from public.media_items mi where mi.id=x and mi.memorial_id=p_memorial_id and mi.owner_id=p_owner_id and mi.media_type='photo' and mi.upload_status='ready')) then
    raise exception 'INVALID_PHOTO_ORDER';
  end if;
  foreach p in array p_photo_ids loop
    update public.media_items set sort_order=i where id=p and memorial_id=p_memorial_id and owner_id=p_owner_id;
    i:=i+1;
  end loop;
  return true;
end; $$;

revoke all on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) from public,anon,authenticated;
revoke all on function public.finalize_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) to service_role;
grant execute on function public.finalize_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) to service_role;

-- Reemplaza el límite heredado de 3 fotos: sigue aplicándolo a preview gratis,
-- y permite al backend service_role reservar fotos de órdenes pagadas con el cupo del plan.
create or replace function public.enforce_memorial_photo_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; photo_count integer;
begin
  select * into m from public.memorials where id=new.memorial_id for update;
  if not found then raise exception 'MEMORIAL_NOT_FOUND'; end if;
  if m.order_id is null then
    if m.user_id is distinct from auth.uid() or m.is_preview_draft is not true or m.is_public is not false then
      raise exception 'MEMORIAL_DRAFT_NOT_OWNED';
    end if;
    select count(*) into photo_count from public.media_items
      where memorial_id=new.memorial_id and media_type='photo'
        and (upload_status='ready' or upload_status='pending');
    if photo_count >= 3 then raise exception 'MEMORIAL_PHOTO_LIMIT'; end if;
    return new;
  end if;
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'PAID_GALLERY_BACKEND_ONLY'; end if;
  select * into o from public.orders where id=m.order_id and user_id=m.user_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  select count(*) into photo_count from public.media_items
    where memorial_id=new.memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (new.replacement_for is null or id<>new.replacement_for);
  if photo_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  return new;
end; $$;
 then
    raise exception 'INVALID_PAID_PHOTO_METADATA';
  end if;
  select * into m from public.memorials where id=p_memorial_id for update;
  if not found or m.user_id<>p_owner_id or m.order_id is null or not m.is_preview_draft or m.is_public then
    raise exception 'PAID_MEMORIAL_NOT_OWNED';
  end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.slug not in ('esencial','homenaje','legado')
     or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  if p_replacement_id is not null then
    select * into target from public.media_items
      where id=p_replacement_id and memorial_id=p_memorial_id and owner_id=p_owner_id
        and media_type='photo' and upload_status='ready' for update;
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
  end if;
  select count(*) into current_count from public.media_items
    where memorial_id=p_memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (p_replacement_id is null or id<>p_replacement_id);
  if current_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  select coalesce(max(mi.sort_order)+1,0) into next_order
    from public.media_items mi where mi.memorial_id=p_memorial_id and mi.media_type='photo';
  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order,upload_status,mime_type,byte_size,replacement_for)
    values(p_memorial_id,p_owner_id,'photo',p_storage_path,next_order,'pending',p_mime_type,p_byte_size,p_replacement_id)
    returning id into media_id;
  sort_order:=next_order; photo_limit:=p.max_photos;
  return next;
end; $$;

create or replace function public.finalize_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; replaced_id uuid;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending' for update;
  if not found then return false; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  replaced_id:=item.replacement_for;
  update public.media_items set upload_status='ready',replacement_for=null where id=p_media_id;
  if replaced_id is not null then delete from public.media_items where id=replaced_id and memorial_id=item.memorial_id and owner_id=p_owner_id; end if;
  return true;
end; $$;

create or replace function public.release_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  delete from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  return found;
end; $$;

create or replace function public.delete_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready' for update;
  if not found then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  delete from public.media_items where id=p_media_id;
  return item.storage_path;
end; $$;

create or replace function public.reorder_paid_memorial_photos(p_memorial_id uuid,p_owner_id uuid,p_photo_ids uuid[])
returns boolean language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p uuid; i integer:=0; actual_count integer;
begin
  select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select count(*) into actual_count from public.media_items where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready';
  if coalesce(array_length(p_photo_ids,1),0)<>actual_count
     or (select count(distinct x) from unnest(p_photo_ids) x)<>actual_count
     or exists(select 1 from unnest(p_photo_ids) x where not exists(select 1 from public.media_items mi where mi.id=x and mi.memorial_id=p_memorial_id and mi.owner_id=p_owner_id and mi.media_type='photo' and mi.upload_status='ready')) then
    raise exception 'INVALID_PHOTO_ORDER';
  end if;
  foreach p in array p_photo_ids loop
    update public.media_items set sort_order=i where id=p and memorial_id=p_memorial_id and owner_id=p_owner_id;
    i:=i+1;
  end loop;
  return true;
end; $$;

revoke all on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) from public,anon,authenticated;
revoke all on function public.finalize_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) to service_role;
grant execute on function public.finalize_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) to service_role;

-- Reemplaza el límite heredado de 3 fotos: sigue aplicándolo a preview gratis,
-- y permite al backend service_role reservar fotos de órdenes pagadas con el cupo del plan.
create or replace function public.enforce_memorial_photo_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; photo_count integer;
begin
  select * into m from public.memorials where id=new.memorial_id for update;
  if not found then raise exception 'MEMORIAL_NOT_FOUND'; end if;
  if m.order_id is null then
    if m.user_id is distinct from auth.uid() or m.is_preview_draft is not true or m.is_public is not false then
      raise exception 'MEMORIAL_DRAFT_NOT_OWNED';
    end if;
    select count(*) into photo_count from public.media_items
      where memorial_id=new.memorial_id and media_type='photo'
        and (upload_status='ready' or upload_status='pending');
    if photo_count >= 3 then raise exception 'MEMORIAL_PHOTO_LIMIT'; end if;
    return new;
  end if;
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'PAID_GALLERY_BACKEND_ONLY'; end if;
  select * into o from public.orders where id=m.order_id and user_id=m.user_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  select count(*) into photo_count from public.media_items
    where memorial_id=new.memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (new.replacement_for is null or id<>new.replacement_for);
  if photo_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  return new;
end; $$;
),
  add column if not exists byte_size bigint check (byte_size is null or byte_size between 1 and 5242880),
  add column if not exists replacement_for uuid references public.media_items(id) on delete set null;

create index if not exists media_items_paid_gallery_idx
  on public.media_items(memorial_id, sort_order, created_at)
  where media_type='photo' and upload_status='ready';

-- Los metadatos de galerías pagas se escriben exclusivamente mediante RPCs service_role.
revoke insert, update, delete on public.media_items from anon, authenticated;
grant select on public.media_items to authenticated;
-- La vista previa gratuita conserva su inserción acotada; el trigger diferencia el memorial sin orden.
grant insert (memorial_id, owner_id, media_type, storage_path, caption, sort_order)
  on public.media_items to authenticated;

create or replace function public.reserve_paid_memorial_photo(
  p_memorial_id uuid, p_owner_id uuid, p_storage_path text,
  p_mime_type text, p_byte_size bigint, p_replacement_id uuid default null
) returns table(media_id uuid, sort_order integer, photo_limit integer)
language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; current_count integer; next_order integer; target public.media_items;
begin
  if p_storage_path is null or p_storage_path !~ ('^'||p_owner_id::text||'/'||p_memorial_id::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
     or p_mime_type not in ('image/jpeg','image/png','image/webp')
     or p_byte_size < 1 or p_byte_size > 5242880 then
    raise exception 'INVALID_PAID_PHOTO_METADATA';
  end if;
  select * into m from public.memorials where id=p_memorial_id for update;
  if not found or m.user_id<>p_owner_id or m.order_id is null or not m.is_preview_draft or m.is_public then
    raise exception 'PAID_MEMORIAL_NOT_OWNED';
  end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.slug not in ('esencial','homenaje','legado')
     or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  if p_replacement_id is not null then
    select * into target from public.media_items
      where id=p_replacement_id and memorial_id=p_memorial_id and owner_id=p_owner_id
        and media_type='photo' and upload_status='ready' for update;
    if not found then raise exception 'PHOTO_REPLACEMENT_NOT_FOUND'; end if;
  end if;
  select count(*) into current_count from public.media_items
    where memorial_id=p_memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (p_replacement_id is null or id<>p_replacement_id);
  if current_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  select coalesce(max(mi.sort_order)+1,0) into next_order
    from public.media_items mi where mi.memorial_id=p_memorial_id and mi.media_type='photo';
  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order,upload_status,mime_type,byte_size,replacement_for)
    values(p_memorial_id,p_owner_id,'photo',p_storage_path,next_order,'pending',p_mime_type,p_byte_size,p_replacement_id)
    returning id into media_id;
  sort_order:=next_order; photo_limit:=p.max_photos;
  return next;
end; $$;

create or replace function public.finalize_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders; replaced_id uuid;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending' for update;
  if not found then return false; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  replaced_id:=item.replacement_for;
  update public.media_items set upload_status='ready',replacement_for=null where id=p_media_id;
  if replaced_id is not null then delete from public.media_items where id=replaced_id and memorial_id=item.memorial_id and owner_id=p_owner_id; end if;
  return true;
end; $$;

create or replace function public.release_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  delete from public.media_items where id=p_media_id and owner_id=p_owner_id and upload_status='pending';
  return found;
end; $$;

create or replace function public.delete_paid_memorial_photo(p_media_id uuid,p_owner_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare item public.media_items; m public.memorials; o public.orders;
begin
  select * into item from public.media_items where id=p_media_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready' for update;
  if not found then raise exception 'PHOTO_NOT_FOUND'; end if;
  select * into m from public.memorials where id=item.memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  delete from public.media_items where id=p_media_id;
  return item.storage_path;
end; $$;

create or replace function public.reorder_paid_memorial_photos(p_memorial_id uuid,p_owner_id uuid,p_photo_ids uuid[])
returns boolean language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p uuid; i integer:=0; actual_count integer;
begin
  select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_MEMORIAL_NOT_OWNED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select count(*) into actual_count from public.media_items where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo' and upload_status='ready';
  if coalesce(array_length(p_photo_ids,1),0)<>actual_count
     or (select count(distinct x) from unnest(p_photo_ids) x)<>actual_count
     or exists(select 1 from unnest(p_photo_ids) x where not exists(select 1 from public.media_items mi where mi.id=x and mi.memorial_id=p_memorial_id and mi.owner_id=p_owner_id and mi.media_type='photo' and mi.upload_status='ready')) then
    raise exception 'INVALID_PHOTO_ORDER';
  end if;
  foreach p in array p_photo_ids loop
    update public.media_items set sort_order=i where id=p and memorial_id=p_memorial_id and owner_id=p_owner_id;
    i:=i+1;
  end loop;
  return true;
end; $$;

revoke all on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) from public,anon,authenticated;
revoke all on function public.finalize_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.release_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.delete_paid_memorial_photo(uuid,uuid) from public,anon,authenticated;
revoke all on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,uuid) to service_role;
grant execute on function public.finalize_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.release_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.delete_paid_memorial_photo(uuid,uuid) to service_role;
grant execute on function public.reorder_paid_memorial_photos(uuid,uuid,uuid[]) to service_role;

-- Reemplaza el límite heredado de 3 fotos: sigue aplicándolo a preview gratis,
-- y permite al backend service_role reservar fotos de órdenes pagadas con el cupo del plan.
create or replace function public.enforce_memorial_photo_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; photo_count integer;
begin
  select * into m from public.memorials where id=new.memorial_id for update;
  if not found then raise exception 'MEMORIAL_NOT_FOUND'; end if;
  if m.order_id is null then
    if m.user_id is distinct from auth.uid() or m.is_preview_draft is not true or m.is_public is not false then
      raise exception 'MEMORIAL_DRAFT_NOT_OWNED';
    end if;
    select count(*) into photo_count from public.media_items
      where memorial_id=new.memorial_id and media_type='photo'
        and (upload_status='ready' or upload_status='pending');
    if photo_count >= 3 then raise exception 'MEMORIAL_PHOTO_LIMIT'; end if;
    return new;
  end if;
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'PAID_GALLERY_BACKEND_ONLY'; end if;
  select * into o from public.orders where id=m.order_id and user_id=m.user_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.price_ars<>o.amount_ars or p.max_photos not in (15,30,60) then
    raise exception 'ORDER_PLAN_INVALID';
  end if;
  select count(*) into photo_count from public.media_items
    where memorial_id=new.memorial_id and media_type='photo'
      and (upload_status='ready' or upload_status='pending')
      and (new.replacement_for is null or id<>new.replacement_for);
  if photo_count >= p.max_photos then raise exception 'PAID_PHOTO_LIMIT'; end if;
  return new;
end; $$;
