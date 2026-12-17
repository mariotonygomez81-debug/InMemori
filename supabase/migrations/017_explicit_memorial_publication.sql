-- Hito 029: publicación explícita, lista blanca pública y copia selectiva de fotografías.
-- Versionada para revisión. No aplicar a Supabase remoto desde este hito.

create table if not exists public.memorial_publications (
  memorial_id uuid primary key references public.memorials(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  consent_version text not null check (consent_version = 'inmemori-publication-v1'),
  consent_at timestamptz not null default now(),
  revoked_at timestamptz,
  show_birth_date boolean not null default false,
  show_death_date boolean not null default false,
  show_epitaph boolean not null default false,
  show_biography boolean not null default false,
  show_cemetery boolean not null default false,
  show_gps boolean not null default false,
  show_sector_notes boolean not null default false,
  public_photo_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.memorial_publications enable row level security;
revoke all on public.memorial_publications from public, anon, authenticated;
grant select, insert, update, delete on public.memorial_publications to service_role;

create table if not exists public.memorial_publication_events (
  id uuid primary key default gen_random_uuid(),
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('published','revoked')),
  consent_version text not null check (consent_version='inmemori-publication-v1'),
  event_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists memorial_publication_events_memorial_idx
  on public.memorial_publication_events(memorial_id,created_at desc);
alter table public.memorial_publication_events enable row level security;
revoke all on public.memorial_publication_events from public,anon,authenticated;
grant select,insert on public.memorial_publication_events to service_role;

alter table public.memorials
  add column if not exists published_at timestamptz;

alter table public.media_items
  add column if not exists public_storage_path text,
  add column if not exists public_visible boolean not null default false;

create index if not exists memorial_publications_owner_idx
  on public.memorial_publications(owner_id, created_at desc);
create index if not exists media_items_public_gallery_idx
  on public.media_items(memorial_id, sort_order)
  where public_visible = true and public_storage_path is not null;

-- Impide publicar/despublicar o convertir un borrador desde una sesión cliente.
create or replace function public.prevent_client_memorial_publication()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.is_public is distinct from old.is_public
      or new.is_preview_draft is distinct from old.is_preview_draft
      or new.published_at is distinct from old.published_at)
     and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'MEMORIAL_PUBLICATION_REQUIRES_EXPLICIT_SERVER_CONSENT';
  end if;
  return new;
end;
$$;
drop trigger if exists memorial_publication_server_only on public.memorials;
create trigger memorial_publication_server_only
before update of is_public,is_preview_draft,published_at on public.memorials
for each row execute function public.prevent_client_memorial_publication();

-- Un bucket público separado; solo service_role puede escribir/cambiar objetos.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('memorial-public','memorial-public',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update
set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

-- El bucket público permite lectura anónima, pero toda escritura/cambio de objetos
-- se realiza exclusivamente mediante endpoints de servidor con service_role.
drop policy if exists memorial_public_admin_insert on storage.objects;

-- No exponer filas completas de memorials ni media_items al rol anónimo.
drop policy if exists memorials_read_public_owner on public.memorials;
drop policy if exists memorials_read_owner_only on public.memorials;
create policy memorials_read_owner_only on public.memorials
  for select to authenticated using(user_id=auth.uid() or public.is_admin());
revoke select on public.memorials from anon;
grant select on public.memorials to authenticated;

drop policy if exists media_read_public_owner on public.media_items;
drop policy if exists media_read_owner_only on public.media_items;
create policy media_read_owner_only on public.media_items
  for select to authenticated using(owner_id=auth.uid() or public.is_admin());
revoke select on public.media_items from anon;
grant select on public.media_items to authenticated;

-- Vista de seguridad: solo campos expresamente aprobados por el propietario.
-- No incluye PIN, rutas privadas, IDs/URLs de YouTube, datos de pago, IDs internos ni notas no consentidas.
drop view if exists public.public_memorial_profiles;
create view public.public_memorial_profiles
with (security_barrier=true) as
select
  m.slug,
  m.category,
  m.full_name,
  case when p.show_birth_date then m.birth_date else null end as birth_date,
  case when p.show_death_date then m.death_date else null end as death_date,
  case when p.show_epitaph then m.epitaph else null end as epitaph,
  case when p.show_biography then coalesce(m.biography_ai_enhanced,m.biography_raw) else null end as biography,
  case when p.show_cemetery then m.cemetery_name else null end as cemetery_name,
  case when p.show_gps then m.grave_lat else null end as grave_lat,
  case when p.show_gps then m.grave_lng else null end as grave_lng,
  case when p.show_sector_notes then m.grave_sector_notes else null end as grave_sector_notes,
  coalesce((
    select jsonb_agg(jsonb_build_object('path',mi.public_storage_path,'sort_order',mi.sort_order)
                     order by mi.sort_order,mi.created_at)
    from public.media_items mi
    where mi.memorial_id=m.id and mi.public_visible=true
      and mi.public_storage_path is not null and mi.media_type='photo'
      and mi.upload_status='ready'
  ),'[]'::jsonb) as photos,
  exists(select 1 from public.render_jobs r where r.memorial_id=m.id
    and (r.youtube_upload_status='uploaded' or r.generated_video_storage_path is not null)) as has_private_video,
  m.published_at
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null;
revoke all on public.public_memorial_profiles from public;
grant select on public.public_memorial_profiles to anon,authenticated;

create or replace function public.publish_memorial_secure(
  p_memorial_id uuid,
  p_owner_id uuid,
  p_consent_version text,
  p_show_birth_date boolean,
  p_show_death_date boolean,
  p_show_epitaph boolean,
  p_show_biography boolean,
  p_show_cemetery boolean,
  p_show_gps boolean,
  p_show_sector_notes boolean,
  p_public_media jsonb
) returns jsonb
language plpgsql security definer set search_path=public as $$
declare
  m public.memorials;
  o public.orders;
  plan_row public.plans;
  media_count integer;
  item record;
  selected_ids uuid[] := '{}';
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_memorial_id is null or p_owner_id is null
     or p_consent_version is distinct from 'inmemori-publication-v1'
     or jsonb_typeof(p_public_media) is distinct from 'array' then
    raise exception 'INVALID_PUBLICATION_REQUEST';
  end if;

  select * into m from public.memorials
  where id=p_memorial_id and user_id=p_owner_id
  for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;

  if m.is_public=true and m.is_preview_draft=false then
    if exists(select 1 from public.memorial_publications where memorial_id=m.id and owner_id=p_owner_id and revoked_at is null) then
      return jsonb_build_object('published',true,'already_published',true);
    end if;
    raise exception 'PUBLICATION_STATE_INCONSISTENT';
  end if;
  if m.is_public is distinct from false or m.is_preview_draft is distinct from true
     or m.order_id is null or m.category not in ('person','pet')
     or m.full_name is null or char_length(btrim(m.full_name)) not between 2 and 120
     or m.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'MEMORIAL_CONTENT_INCOMPLETE';
  end if;

  select * into o from public.orders
  where id=m.order_id and user_id=p_owner_id
  for update;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or o.paid_at is null or o.mp_payment_id is null
     or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into plan_row from public.plans where id=o.plan_id;
  if not found or o.amount_ars<>plan_row.price_ars
     or (plan_row.slug='esencial' and (plan_row.price_ars<>35000 or plan_row.max_photos<>15))
     or (plan_row.slug='homenaje' and (plan_row.price_ars<>50000 or plan_row.max_photos<>30))
     or (plan_row.slug='legado' and (plan_row.price_ars<>70000 or plan_row.max_photos<>60))
     or plan_row.slug not in ('esencial','homenaje','legado') then
    raise exception 'ORDER_PLAN_PRICE_MISMATCH';
  end if;

  if p_show_birth_date and m.birth_date is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_death_date and m.death_date is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_epitaph and nullif(btrim(m.epitaph),'') is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_biography and nullif(btrim(coalesce(m.biography_ai_enhanced,m.biography_raw)),'') is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_cemetery and nullif(btrim(m.cemetery_name),'') is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_gps and (m.grave_lat is null or m.grave_lng is null) then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;
  if p_show_sector_notes and nullif(btrim(m.grave_sector_notes),'') is null then raise exception 'PUBLIC_FIELD_NOT_AVAILABLE'; end if;

  if jsonb_array_length(p_public_media)>plan_row.max_photos then raise exception 'PUBLIC_PHOTO_LIMIT'; end if;
  if (select count(distinct x.media_id) from jsonb_to_recordset(p_public_media) as x(media_id uuid,path text))
       <> jsonb_array_length(p_public_media) then raise exception 'DUPLICATE_PUBLIC_PHOTO'; end if;
  select count(*) into media_count from jsonb_to_recordset(p_public_media) as x(media_id uuid,path text);
  if media_count > 0 then
    for item in select x.media_id,x.path from jsonb_to_recordset(p_public_media) as x(media_id uuid,path text)
    loop
      if item.path !~ ('^'||p_memorial_id::text||'/'||item.media_id::text||'[.](jpg|png|webp)$') then
        raise exception 'INVALID_PUBLIC_STORAGE_PATH';
      end if;
      if not exists(select 1 from public.media_items mi
        where mi.id=item.media_id and mi.memorial_id=p_memorial_id and mi.owner_id=p_owner_id
          and mi.media_type='photo' and mi.upload_status='ready') then
        raise exception 'PUBLIC_PHOTO_NOT_OWNED';
      end if;
      selected_ids:=array_append(selected_ids,item.media_id);
      update public.media_items set public_storage_path=item.path,public_visible=true
        where id=item.media_id and memorial_id=p_memorial_id and owner_id=p_owner_id;
    end loop;
  end if;

  update public.media_items set public_storage_path=null,public_visible=false
  where memorial_id=p_memorial_id and owner_id=p_owner_id and media_type='photo'
    and not (id=any(selected_ids));

  insert into public.memorial_publications(
    memorial_id,owner_id,consent_version,consent_at,show_birth_date,show_death_date,
    show_epitaph,show_biography,show_cemetery,show_gps,show_sector_notes,public_photo_ids
  ) values (
    p_memorial_id,p_owner_id,p_consent_version,now(),p_show_birth_date,p_show_death_date,
    p_show_epitaph,p_show_biography,p_show_cemetery,p_show_gps,p_show_sector_notes,selected_ids
  )
  on conflict (memorial_id) do update set
    owner_id=excluded.owner_id,consent_version=excluded.consent_version,consent_at=now(),revoked_at=null,
    show_birth_date=excluded.show_birth_date,show_death_date=excluded.show_death_date,
    show_epitaph=excluded.show_epitaph,show_biography=excluded.show_biography,
    show_cemetery=excluded.show_cemetery,show_gps=excluded.show_gps,
    show_sector_notes=excluded.show_sector_notes,public_photo_ids=excluded.public_photo_ids;
  insert into public.memorial_publication_events(memorial_id,owner_id,event_type,consent_version,event_data)
  values(p_memorial_id,p_owner_id,'published',p_consent_version,
    jsonb_build_object('show_birth_date',p_show_birth_date,'show_death_date',p_show_death_date,
      'show_epitaph',p_show_epitaph,'show_biography',p_show_biography,'show_cemetery',p_show_cemetery,
      'show_gps',p_show_gps,'show_sector_notes',p_show_sector_notes,'public_photo_ids',selected_ids));
  update public.memorials set is_public=true,is_preview_draft=false,published_at=now()
  where id=p_memorial_id and user_id=p_owner_id;

  return jsonb_build_object('published',true,'already_published',false);
end;
$$;
revoke all on function public.publish_memorial_secure(uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb)
  from public,anon,authenticated;
grant execute on function public.publish_memorial_secure(uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb)
  to service_role;

comment on table public.memorial_publications is
  'Registro de consentimiento explícito y lista de campos/fotografías autorizados para el perfil público.';
comment on view public.public_memorial_profiles is
  'Lista blanca pública. No exponer la tabla memorials directamente a anon.';

-- Revocación idempotente: el perfil deja de estar visible antes de borrar los objetos públicos.
-- Las rutas se conservan hasta que el endpoint confirme el borrado del bucket.
create or replace function public.unpublish_memorial_secure(
  p_memorial_id uuid,p_owner_id uuid
) returns jsonb
language plpgsql security definer set search_path=public as $$
declare m public.memorials; paths jsonb;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if m.is_public=true and not exists(
    select 1 from public.memorial_publications p where p.memorial_id=m.id and p.owner_id=p_owner_id and p.revoked_at is null
  ) then
    raise exception 'PUBLICATION_STATE_INCONSISTENT';
  end if;
  if exists(select 1 from public.memorial_publications where memorial_id=p_memorial_id
      and owner_id=p_owner_id and revoked_at is null) then
    insert into public.memorial_publication_events(memorial_id,owner_id,event_type,consent_version,event_data)
    values(p_memorial_id,p_owner_id,'revoked','inmemori-publication-v1','{}'::jsonb);
  end if;
  update public.memorial_publications set revoked_at=coalesce(revoked_at,now())
    where memorial_id=p_memorial_id and owner_id=p_owner_id;
  update public.memorials set is_public=false,is_preview_draft=true,published_at=null
    where id=p_memorial_id and user_id=p_owner_id;
  update public.media_items set public_visible=false
    where memorial_id=p_memorial_id and owner_id=p_owner_id and public_storage_path is not null;
  select coalesce(jsonb_agg(public_storage_path),'[]'::jsonb) into paths
    from public.media_items where memorial_id=p_memorial_id and owner_id=p_owner_id
      and public_storage_path is not null;
  return jsonb_build_object('unpublished',true,'paths',paths);
end;
$$;
revoke all on function public.unpublish_memorial_secure(uuid,uuid) from public,anon,authenticated;
grant execute on function public.unpublish_memorial_secure(uuid,uuid) to service_role;
