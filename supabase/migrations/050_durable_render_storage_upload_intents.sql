-- Durable, immutable evidence for private render uploads whose Storage response is lost.
-- Versioned only. Apply after 043; never apply remotely without separate authorization.

create table if not exists public.render_storage_upload_intents (
  job_id uuid not null references public.render_jobs(id) on delete cascade,
  origin_claim_token uuid not null,
  storage_path text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size bigint not null check (byte_size > 0),
  status text not null default 'pending'
    check (status in ('pending','verified','completed')),
  verified_by_claim_token uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (job_id, storage_path),
  unique (job_id, origin_claim_token)
);

create index if not exists render_storage_upload_intents_pending_idx
  on public.render_storage_upload_intents(job_id, status, created_at)
  where status in ('pending','verified');

alter table public.render_storage_upload_intents enable row level security;
revoke all on table public.render_storage_upload_intents from public, anon, authenticated, service_role;

create or replace function public.prepare_render_storage_upload(
  p_job_id uuid,
  p_claim_token uuid,
  p_storage_path text,
  p_sha256 text,
  p_byte_size bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  expected_path text;
  existing public.render_storage_upload_intents;
begin
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
     or p_byte_size is null or p_byte_size < 1024 then
    raise exception 'RENDER_UPLOAD_INTENT_INVALID';
  end if;

  select memorial_id::text || '/' || id::text || '/' || p_claim_token::text || '.mp4'
    into expected_path
  from public.render_jobs
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token
  for update;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;
  if p_storage_path is distinct from expected_path then
    raise exception 'RENDER_STORAGE_PATH_INVALID';
  end if;

  insert into public.render_storage_upload_intents(
    job_id, origin_claim_token, storage_path, sha256, byte_size
  ) values (
    p_job_id, p_claim_token, p_storage_path, p_sha256, p_byte_size
  )
  on conflict (job_id, storage_path) do nothing;

  select * into existing
  from public.render_storage_upload_intents
  where job_id = p_job_id and storage_path = p_storage_path
  for update;

  if existing.origin_claim_token is distinct from p_claim_token
     or existing.sha256 is distinct from p_sha256
     or existing.byte_size is distinct from p_byte_size then
    raise exception 'RENDER_UPLOAD_INTENT_CONFLICT';
  end if;
end;
$$;

create or replace function public.list_pending_render_storage_uploads(
  p_job_id uuid,
  p_claim_token uuid
)
returns table (
  origin_claim_token uuid,
  storage_path text,
  sha256 text,
  byte_size bigint,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.render_jobs j
    where j.id = p_job_id and j.status = 'processing'
      and j.render_claim_token = p_claim_token
  ) then
    raise exception 'RENDER_CLAIM_STALE';
  end if;

  return query
  select i.origin_claim_token, i.storage_path, i.sha256, i.byte_size, i.status
  from public.render_storage_upload_intents i
  where i.job_id = p_job_id and i.status in ('pending','verified')
  order by i.created_at, i.storage_path;
end;
$$;

create or replace function public.confirm_render_storage_upload(
  p_job_id uuid,
  p_claim_token uuid,
  p_storage_path text,
  p_sha256 text,
  p_byte_size bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.render_jobs
    where id = p_job_id and status = 'processing'
      and render_claim_token = p_claim_token
  ) then
    raise exception 'RENDER_CLAIM_STALE';
  end if;

  update public.render_storage_upload_intents
  set status = 'verified',
      verified_by_claim_token = p_claim_token,
      updated_at = now()
  where job_id = p_job_id
    and storage_path = p_storage_path
    and sha256 = p_sha256
    and byte_size = p_byte_size
    and status in ('pending','verified');

  if not found then
    raise exception 'RENDER_UPLOAD_INTENT_NOT_FOUND';
  end if;
end;
$$;

-- Completion now accepts an older attempt's path only when the current lease
-- has re-read and re-confirmed that exact intent. The claim token still fences
-- every render_jobs mutation.
create or replace function public.complete_render_job(
  p_job_id uuid,
  p_claim_token uuid,
  p_storage_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1
  from public.render_jobs
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token
  for update;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;

  perform 1
  from public.render_storage_upload_intents
  where job_id = p_job_id
    and storage_path = p_storage_path
    and status = 'verified'
    and verified_by_claim_token = p_claim_token
  for update;

  if not found then
    raise exception 'RENDER_STORAGE_UPLOAD_UNVERIFIED';
  end if;

  perform set_config('inmemori.render_claim_operation', 'write', true);
  perform set_config('inmemori.render_claim_token', p_claim_token::text, true);

  update public.render_jobs
  set status = 'completed',
      progress = greatest(coalesce(progress, 0), 85),
      current_step = 'MP4 privado guardado; esperando subida privada a YouTube',
      generated_video_storage_path = p_storage_path,
      youtube_upload_status = 'pending',
      youtube_upload_error = null,
      error_log = null,
      render_next_attempt_at = null,
      updated_at = now()
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;

  update public.render_storage_upload_intents
  set status = 'completed', updated_at = now()
  where job_id = p_job_id and storage_path = p_storage_path
    and status = 'verified' and verified_by_claim_token = p_claim_token;
end;
$$;

revoke all on function public.prepare_render_storage_upload(uuid,uuid,text,text,bigint) from public, anon, authenticated;
revoke all on function public.list_pending_render_storage_uploads(uuid,uuid) from public, anon, authenticated;
revoke all on function public.confirm_render_storage_upload(uuid,uuid,text,text,bigint) from public, anon, authenticated;
revoke all on function public.complete_render_job(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.prepare_render_storage_upload(uuid,uuid,text,text,bigint) to service_role;
grant execute on function public.list_pending_render_storage_uploads(uuid,uuid) to service_role;
grant execute on function public.confirm_render_storage_upload(uuid,uuid,text,text,bigint) to service_role;
grant execute on function public.complete_render_job(uuid,uuid,text) to service_role;
