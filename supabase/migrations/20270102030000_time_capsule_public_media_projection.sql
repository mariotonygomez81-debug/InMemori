-- Hito 369: safe public projection of released time-capsule multimedia.
-- Versioned for review and disposable PostgreSQL integration only.
-- Never apply to remote Supabase without explicit authorization.
begin;

-- Opaque public correlation key: never expose the internal capsule primary key.
alter table public.time_capsules
  add column if not exists public_ref uuid not null default gen_random_uuid();
create unique index if not exists time_capsules_public_ref_uidx
  on public.time_capsules(public_ref);

-- Append public_ref to preserve the existing view's first five columns.
create or replace view public.public_memorial_time_capsules
with (security_barrier=true) as
select m.slug,tc.title,tc.message,tc.unlock_date,tc.released_at,tc.public_ref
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
revoke all on public.public_memorial_time_capsules from public;
grant select on public.public_memorial_time_capsules to anon,authenticated;

-- This server-only view is the sole path from public consent to private Storage paths.
-- Browser roles cannot query it; the public API signs URLs for 60 seconds and never returns paths.
create or replace view public.public_memorial_time_capsule_media
with (security_barrier=true) as
select m.slug,tc.public_ref,
       tcm.mime_type,tcm.byte_size,tcm.created_at,tcm.storage_path
from public.time_capsule_media tcm
join public.time_capsules tc on tc.id=tcm.capsule_id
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

revoke all on public.public_memorial_time_capsule_media from public,anon,authenticated;
grant select on public.public_memorial_time_capsule_media to service_role;
comment on view public.public_memorial_time_capsule_media is
  'Server-only allowlist for released capsule attachments. Storage paths must never be exposed to browser roles or API responses.';

commit;
