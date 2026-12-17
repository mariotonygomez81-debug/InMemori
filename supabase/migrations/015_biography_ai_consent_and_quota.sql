-- Hito 027: consentimiento explícito, borrador fuente separado y cuota de biografía IA.
-- Versionada para revisión; no aplicar automáticamente en Supabase remoto.

alter table public.memorials
  add column if not exists biography_ai_source text,
  add column if not exists biography_ai_consent_at timestamptz,
  add column if not exists biography_ai_model text,
  add column if not exists biography_ai_generated_at timestamptz;

create table if not exists public.biography_ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists biography_ai_requests_user_created_idx
  on public.biography_ai_requests(user_id, created_at desc);
alter table public.biography_ai_requests enable row level security;
revoke all on public.biography_ai_requests from public, anon, authenticated;
grant select, insert, delete on public.biography_ai_requests to service_role;

create or replace function public.consume_biography_ai_quota(p_user_id uuid,p_memorial_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare recent_count integer;
begin
  if p_user_id is null or p_memorial_id is null then raise exception 'INVALID_BIOGRAPHY_QUOTA_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 27027));
  select count(*) into recent_count from public.biography_ai_requests
    where user_id=p_user_id and created_at>now()-interval '1 hour';
  if recent_count>=5 then return false; end if;
  insert into public.biography_ai_requests(user_id,memorial_id) values(p_user_id,p_memorial_id);
  return true;
end; $$;
revoke all on function public.consume_biography_ai_quota(uuid,uuid) from public,anon,authenticated;
grant execute on function public.consume_biography_ai_quota(uuid,uuid) to service_role;

-- El consentimiento es auditable y se actualiza únicamente desde el backend.
comment on column public.memorials.biography_ai_source is
  'Texto fuente entregado específicamente para la propuesta IA; no reemplaza biography_raw.';
comment on column public.memorials.biography_ai_consent_at is
  'Momento en que el propietario consintió explícitamente enviar el texto fuente al proveedor IA.';
comment on column public.memorials.biography_ai_model is
  'Identificador del modelo que produjo la última versión asistida.';
