-- 044: remove SECURITY DEFINER semantics from the exposed public views without
-- granting anon/authenticated direct access to private source tables.
-- The original, consent-filtered projections are moved into a non-API schema.
-- PostgREST must continue exposing only public/graphql_public, never inmemori_private.

create schema if not exists inmemori_private;
comment on schema inmemori_private is
  'Internal, non-PostgREST schema. Contains owner-executed, explicit public-data projections only. Do not add to API exposed schemas.';
revoke all on schema inmemori_private from public, anon, authenticated;
grant usage on schema inmemori_private to anon, authenticated, service_role;

create or replace view inmemori_private.public_memorial_profiles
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
  m.published_at,
  case when p.show_family_tree then coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',other.slug,'full_name',other.full_name,'category',other.category,
      'relationship',case when l.requester_memorial_id=m.id then l.relationship_type else
        case l.relationship_type when 'parent' then 'child' when 'child' then 'parent'
          when 'grandparent' then 'grandchild' when 'grandchild' then 'grandparent'
          else l.relationship_type end end
    ) order by other.full_name)
    from public.memorial_family_links l
    join public.memorials other on other.id=case when l.requester_memorial_id=m.id then l.target_memorial_id else l.requester_memorial_id end
    join public.memorial_publications op on op.memorial_id=other.id and op.owner_id=other.user_id
    where l.status='approved' and (l.requester_memorial_id=m.id or l.target_memorial_id=m.id)
      and other.is_public and not other.is_preview_draft and other.published_at is not null
      and op.revoked_at is null and op.show_family_tree
  ),'[]'::jsonb) else '[]'::jsonb end as family_links
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null;

create or replace view inmemori_private.public_memorial_condolence_settings
with (security_barrier=true) as
select m.slug,
  (p.show_condolences and p.condolences_consent_at is not null and p.revoked_at is null) as accepting_messages,
  md5(coalesce((
    select string_agg(c.id::text || ':' || c.updated_at::text,',' order by c.created_at,c.id)
    from public.condolences c
    where c.memorial_id=m.id and c.moderation_status='approved' and c.is_approved=true
      and p.show_condolences and p.condolences_consent_at is not null and p.revoked_at is null
  ),'')) as revision
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null;

create or replace view inmemori_private.public_memorial_condolences
with (security_barrier=true) as
select m.slug,c.author_name,c.message,c.created_at,c.candle_lit
from public.condolences c
join public.memorials m on m.id=c.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  and c.moderation_status='approved' and c.is_approved=true;

create or replace view inmemori_private.public_memorial_time_capsules
with (security_barrier=true) as
select m.slug,tc.title,tc.message,tc.unlock_date,tc.released_at
from public.time_capsules tc
join public.memorials m on m.id=tc.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where tc.release_status='released'
  and tc.public_release_enabled=true
  and tc.public_consent_at is not null
  and tc.unlock_date <= now()
  and m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null
  and exists(
    select 1 from public.orders o join public.plans pl on pl.id=o.plan_id
    where o.id=m.order_id and o.user_id=m.user_id
      and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
      and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
      and o.amount_ars=pl.price_ars and pl.slug='legado'
      and coalesce((pl.features->>'time_capsule')::boolean,false)
  );

revoke all on all tables in schema inmemori_private from public, anon, authenticated, service_role;
grant select on
  inmemori_private.public_memorial_profiles,
  inmemori_private.public_memorial_condolence_settings,
  inmemori_private.public_memorial_condolences,
  inmemori_private.public_memorial_time_capsules
to anon, authenticated, service_role;

create or replace view public.public_memorial_profiles
with (security_invoker=true, security_barrier=true) as
select slug, category, full_name, birth_date, death_date, epitaph, biography, cemetery_name, grave_lat, grave_lng, grave_sector_notes, photos, has_private_video, published_at, family_links from inmemori_private.public_memorial_profiles;
revoke all on public.public_memorial_profiles from public, anon, authenticated;
grant select on public.public_memorial_profiles to anon, authenticated;

create or replace view public.public_memorial_condolence_settings
with (security_invoker=true, security_barrier=true) as
select slug, accepting_messages, revision from inmemori_private.public_memorial_condolence_settings;
revoke all on public.public_memorial_condolence_settings from public, anon, authenticated;
grant select on public.public_memorial_condolence_settings to anon, authenticated;

create or replace view public.public_memorial_condolences
with (security_invoker=true, security_barrier=true) as
select slug, author_name, message, created_at, candle_lit from inmemori_private.public_memorial_condolences;
revoke all on public.public_memorial_condolences from public, anon, authenticated;
grant select on public.public_memorial_condolences to anon, authenticated;

create or replace view public.public_memorial_time_capsules
with (security_invoker=true, security_barrier=true) as
select slug, title, message, unlock_date, released_at from inmemori_private.public_memorial_time_capsules;
revoke all on public.public_memorial_time_capsules from public, anon, authenticated;
grant select on public.public_memorial_time_capsules to anon, authenticated;


-- PostgreSQL checks EXECUTE privilege when a trigger is created, not each time it fires.
-- These functions are trigger-only; they must not be callable through PostgREST RPC.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.enforce_memorial_photo_limit() from public, anon, authenticated;
revoke all on function public.prevent_client_memorial_publication() from public, anon, authenticated;

comment on view public.public_memorial_profiles is
  'SECURITY INVOKER wrapper over a non-API explicit publication whitelist; source projection preserves per-field consent.';
comment on view public.public_memorial_condolence_settings is
  'SECURITY INVOKER wrapper over a non-API projection; exposes only consent status and opaque revision.';
comment on view public.public_memorial_condolences is
  'SECURITY INVOKER wrapper over a non-API projection; exposes only approved messages with active consent.';
comment on view public.public_memorial_time_capsules is
  'SECURITY INVOKER wrapper over a non-API projection; exposes only released capsules with explicit public consent.';
