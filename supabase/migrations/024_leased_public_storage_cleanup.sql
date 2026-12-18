-- Hito 036: leased, race-safe and retryable public Storage cleanup.
-- Versioned only. Do not apply remotely without an explicitly authorized migration window.
alter table public.media_items
  add column if not exists public_storage_cleanup_lease_token uuid,
  add column if not exists public_storage_cleanup_lease_expires_at timestamptz,
  add column if not exists public_storage_cleanup_requested_at timestamptz,
  add column if not exists public_storage_cleanup_attempts integer not null default 0,
  add column if not exists public_storage_cleanup_next_attempt_at timestamptz;

update public.media_items
set public_storage_cleanup_requested_at = coalesce(public_storage_cleanup_requested_at, now()),
    public_storage_cleanup_next_attempt_at = coalesce(public_storage_cleanup_next_attempt_at, now() + interval '15 minutes')
where public_visible = false and public_storage_path is not null;

create index if not exists media_items_public_cleanup_due_idx
  on public.media_items(public_storage_cleanup_next_attempt_at, public_storage_cleanup_requested_at, created_at)
  where public_visible = false and public_storage_path is not null;

create or replace function public.guard_public_storage_cleanup_state()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op = 'UPDATE'
     and old.public_storage_cleanup_lease_token is not null
     and new.public_storage_path is distinct from old.public_storage_path
     and current_setting('inmemori.public_storage_cleanup_completion', true) is distinct from 'on' then
    raise exception 'PUBLIC_STORAGE_CLEANUP_IN_PROGRESS';
  end if;

  if new.public_storage_path is null then
    new.public_storage_cleanup_lease_token := null;
    new.public_storage_cleanup_lease_expires_at := null;
    new.public_storage_cleanup_requested_at := null;
    new.public_storage_cleanup_attempts := 0;
    new.public_storage_cleanup_next_attempt_at := null;
    return new;
  end if;

  if new.public_visible is true and new.public_storage_cleanup_lease_token is not null then
    raise exception 'PUBLIC_STORAGE_CLEANUP_IN_PROGRESS';
  end if;

  if tg_op = 'INSERT' or old.public_storage_path is distinct from new.public_storage_path then
    new.public_storage_cleanup_lease_token := null;
    new.public_storage_cleanup_lease_expires_at := null;
    if new.public_visible is false then
      new.public_storage_cleanup_requested_at := clock_timestamp();
      new.public_storage_cleanup_next_attempt_at := clock_timestamp() + interval '15 minutes';
      new.public_storage_cleanup_attempts := 0;
    end if;
  elsif old.public_visible is true and new.public_visible is false then
    new.public_storage_cleanup_requested_at := clock_timestamp();
    new.public_storage_cleanup_next_attempt_at := clock_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists media_items_public_cleanup_guard on public.media_items;
create trigger media_items_public_cleanup_guard
before insert or update of public_storage_path, public_visible on public.media_items
for each row execute function public.guard_public_storage_cleanup_state();

create or replace function public.claim_pending_public_storage_cleanup(p_limit integer default 100)
returns table(media_id uuid, storage_path text, lease_token uuid, requested_at timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;
  return query
  with candidates as (
    select mi.id
    from public.media_items mi
    where mi.public_visible = false
      and mi.public_storage_path is not null
      and coalesce(mi.public_storage_cleanup_next_attempt_at, mi.created_at, now()) <= now()
      and (mi.public_storage_cleanup_lease_token is null
        or mi.public_storage_cleanup_lease_expires_at <= now())
    order by mi.public_storage_cleanup_requested_at nulls first, mi.created_at, mi.id
    for update skip locked
    limit p_limit
  ), claimed as (
    update public.media_items mi
    set public_storage_cleanup_lease_token = gen_random_uuid(),
        public_storage_cleanup_lease_expires_at = now() + interval '15 minutes',
        public_storage_cleanup_attempts = mi.public_storage_cleanup_attempts + 1
    from candidates c
    where mi.id = c.id
    returning mi.id, mi.public_storage_path, mi.public_storage_cleanup_lease_token,
      mi.public_storage_cleanup_requested_at
  )
  select c.id, c.public_storage_path, c.public_storage_cleanup_lease_token,
    c.public_storage_cleanup_requested_at from claimed c;
end;
$$;

create or replace function public.complete_public_storage_cleanup(
  p_media_id uuid, p_storage_path text, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_storage_path is null or p_lease_token is null then
    raise exception 'INVALID_CLEANUP_COMPLETION';
  end if;
  perform set_config('inmemori.public_storage_cleanup_completion', 'on', true);
  update public.media_items
  set public_storage_path = null
  where id = p_media_id and public_storage_path = p_storage_path
    and public_visible = false and public_storage_cleanup_lease_token = p_lease_token;
  return found;
end;
$$;

create or replace function public.release_public_storage_cleanup(
  p_media_id uuid, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_media_id is null or p_lease_token is null then raise exception 'INVALID_CLEANUP_RELEASE'; end if;
  update public.media_items
  set public_storage_cleanup_lease_token = null,
      public_storage_cleanup_lease_expires_at = null,
      public_storage_cleanup_next_attempt_at = now() + make_interval(
        secs => least(3600, 30 * (2 ^ least(public_storage_cleanup_attempts, 7))::integer)
      )
  where id = p_media_id and public_visible = false
    and public_storage_path is not null
    and public_storage_cleanup_lease_token = p_lease_token;
  return found;
end;
$$;

revoke all on function public.claim_pending_public_storage_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_public_storage_cleanup(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_public_storage_cleanup(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_pending_public_storage_cleanup(integer) to service_role;
grant execute on function public.complete_public_storage_cleanup(uuid,text,uuid) to service_role;
grant execute on function public.release_public_storage_cleanup(uuid,uuid) to service_role;

comment on column public.media_items.public_storage_cleanup_next_attempt_at is
  'New hidden path reservations receive a 15-minute grace period for the in-flight publication upload; revocations become immediately eligible.';

comment on function public.claim_pending_public_storage_cleanup(integer) is
  'Atomically leases hidden public objects with SKIP LOCKED; publication is blocked while a lease exists.';


-- Hito 036 hardening: immutable per-attempt object keys prevent stale Storage deletes
-- from removing a later publication after a lease expires and is reclaimed.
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
      if item.path !~ ('^'||p_memorial_id::text||'/'||item.media_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|png|webp)$') then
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


) then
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


