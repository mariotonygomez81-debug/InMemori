-- Hito 036: cuota durable y consentimiento auditable para restauración facial IA.
-- Versionada para revisión. No aplicar automáticamente ni ejecutar en Supabase remoto.
create table if not exists public.photo_restoration_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  media_id uuid not null references public.media_items(id) on delete cascade,
  provider_model text not null check (provider_model in ('GFPGAN','CodeFormer')),
  consented boolean not null check (consented is true),
  consent_version text not null check (consent_version = 'photo-restoration-v1'),
  consented_at timestamptz not null default clock_timestamp(),
  status text not null check (status in ('processing','completed','failed','rejected_quota')),
  failure_code text check (failure_code is null or failure_code in ('provider_unavailable','provider_rate_limited','provider_rejected','invalid_provider_output')),
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  check ((status = 'failed' and failure_code is not null) or (status <> 'failed' and failure_code is null)),
  check ((status = 'completed' and completed_at is not null) or (status <> 'completed' and completed_at is null))
);
create index if not exists photo_restoration_requests_user_created_idx
  on public.photo_restoration_requests(user_id, created_at desc)
  where status in ('processing','completed','failed');
alter table public.photo_restoration_requests enable row level security;
revoke all on public.photo_restoration_requests from public, anon, authenticated, service_role;

create or replace function public.begin_photo_restoration_request(
  p_user_id uuid, p_memorial_id uuid, p_media_id uuid, p_provider_model text,
  p_consent boolean, p_consent_version text
)
returns table(request_id uuid, allowed boolean, retry_after_seconds integer, remaining integer)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer := 0;
  v_oldest timestamptz;
  v_allowed boolean;
  v_request_id uuid;
  v_retry integer := 0;
begin
  if p_user_id is null or p_memorial_id is null or p_media_id is null
     or p_provider_model not in ('GFPGAN','CodeFormer')
     or p_consent is distinct from true
     or p_consent_version is distinct from 'photo-restoration-v1' then
    raise exception 'INVALID_PHOTO_RESTORATION_REQUEST' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.memorials m
    join public.orders o on o.id=m.order_id and o.user_id=p_user_id
    join public.plans p on p.id=o.plan_id
    where m.id=p_memorial_id and m.user_id=p_user_id and m.order_id is not null
      and m.is_preview_draft is true and m.is_public is false
      and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
      and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
      and p.price_ars=o.amount_ars and p.slug in ('esencial','homenaje','legado')
      and p.max_photos in (15,30,60)
  ) then raise exception 'PAID_MEMORIAL_NOT_OWNED_OR_VERIFIED' using errcode='42501'; end if;
  if not exists (
    select 1 from public.media_items mi where mi.id=p_media_id and mi.memorial_id=p_memorial_id
      and mi.owner_id=p_user_id and mi.media_type='photo' and mi.upload_status='ready'
      and mi.mime_type in ('image/jpeg','image/png','image/webp')
      and mi.byte_size between 1 and 5242880
      and mi.storage_path like p_user_id::text || '/' || p_memorial_id::text || '/%'
  ) then raise exception 'PHOTO_NOT_AVAILABLE_FOR_RESTORATION' using errcode='42501'; end if;

  -- Serializes concurrent attempts for the same user; provider failures consume quota too.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 27036));
  select count(*), min(r.created_at) into v_count, v_oldest
  from public.photo_restoration_requests r
  where r.user_id=p_user_id and r.created_at > v_now - interval '1 hour'
    and r.status in ('processing','completed','failed');
  v_allowed := v_count < 5;
  if not v_allowed and v_oldest is not null then
    v_retry := greatest(1, ceil(extract(epoch from (v_oldest + interval '1 hour' - v_now)))::integer);
  end if;
  insert into public.photo_restoration_requests(
    user_id,memorial_id,media_id,provider_model,consented,consent_version,consented_at,status
  ) values (
    p_user_id,p_memorial_id,p_media_id,p_provider_model,true,p_consent_version,v_now,
    case when v_allowed then 'processing' else 'rejected_quota' end
  ) returning id into v_request_id;
  return query select v_request_id,v_allowed,v_retry,
    greatest(0,5-v_count-case when v_allowed then 1 else 0 end);
end;
$$;

create or replace function public.finish_photo_restoration_request(
  p_request_id uuid, p_user_id uuid, p_status text, p_failure_code text default null
)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_updated boolean := false; v_existing boolean := false;
begin
  if p_request_id is null or p_user_id is null or p_status not in ('completed','failed')
     or (p_status='failed' and p_failure_code not in ('provider_unavailable','provider_rate_limited','provider_rejected','invalid_provider_output'))
     or (p_status='completed' and p_failure_code is not null) then
    raise exception 'INVALID_PHOTO_RESTORATION_COMPLETION' using errcode='22023';
  end if;
  update public.photo_restoration_requests set status=p_status,failure_code=p_failure_code,
    completed_at=case when p_status='completed' then clock_timestamp() else null end
  where id=p_request_id and user_id=p_user_id and status='processing';
  v_updated := found;
  if v_updated then return true; end if;
  select exists(select 1 from public.photo_restoration_requests
    where id=p_request_id and user_id=p_user_id and status=p_status
      and failure_code is not distinct from p_failure_code) into v_existing;
  return v_existing;
end;
$$;
revoke all on function public.begin_photo_restoration_request(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
revoke all on function public.finish_photo_restoration_request(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.begin_photo_restoration_request(uuid,uuid,uuid,text,boolean,text) to service_role;
grant execute on function public.finish_photo_restoration_request(uuid,uuid,text,text) to service_role;
comment on table public.photo_restoration_requests is
  'Minimal audit of explicit restoration consent and durable per-user quota; no image bytes, storage paths, IP addresses, or provider payloads.';
comment on column public.photo_restoration_requests.consent_version is
  'Versioned identifier of the exact restoration consent copy presented in the gallery.';
