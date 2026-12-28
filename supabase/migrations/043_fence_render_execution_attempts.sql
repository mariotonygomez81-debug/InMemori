-- Durable fencing for every execution of the general render queue.
-- Versioned only: never apply remotely without separate authorization.

alter table public.render_jobs
  add column if not exists render_claim_token uuid;

-- Retire the unfenced RPC so old workers cannot continue writing progress.
drop function if exists public.advance_render_progress(uuid, integer, text);

create or replace function public.claim_next_render_job(p_max_attempts integer default 5)
returns setof public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed public.render_jobs;
  new_claim_token uuid;
begin
  if p_max_attempts is null or p_max_attempts < 1 or p_max_attempts > 20 then
    raise exception 'INVALID_RENDER_MAX_ATTEMPTS';
  end if;

  perform set_config('inmemori.render_claim_operation', 'claim_terminal', true);

  update public.render_jobs
  set status = 'failed',
      current_step = 'Render agotó los intentos tras interrupciones',
      error_log = coalesce(error_log, '') ||
        E'\nSe alcanzó el máximo de intentos configurado.',
      updated_at = now()
  where render_attempts >= p_max_attempts
    and (
      (status = 'pending' and
        (render_next_attempt_at is null or render_next_attempt_at <= now()))
      or
      (status = 'processing' and updated_at < now() - interval '20 minutes')
    );

  select * into claimed
  from public.render_jobs
  where render_attempts < p_max_attempts
    and (
      (status = 'pending' and
        (render_next_attempt_at is null or render_next_attempt_at <= now()))
      or
      (status = 'processing' and updated_at < now() - interval '20 minutes')
    )
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  new_claim_token := gen_random_uuid();
  perform set_config('inmemori.render_claim_operation', 'claim', true);
  perform set_config('inmemori.render_claim_token', new_claim_token::text, true);

  update public.render_jobs
  set status = 'processing',
      render_attempts = render_attempts + 1,
      render_claim_token = new_claim_token,
      render_next_attempt_at = null,
      progress = greatest(coalesce(progress, 0), 1),
      current_step = 'Iniciando render',
      error_log = null,
      updated_at = now()
  where id = claimed.id
  returning * into claimed;

  return next claimed;
end;
$$;

create or replace function public.advance_render_progress(
  p_job_id uuid,
  p_claim_token uuid,
  p_progress integer,
  p_step text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'INVALID_RENDER_PROGRESS';
  end if;
  if p_step is null or length(trim(p_step)) = 0 then
    raise exception 'RENDER_STEP_REQUIRED';
  end if;

  perform set_config('inmemori.render_claim_operation', 'write', true);
  perform set_config('inmemori.render_claim_token', p_claim_token::text, true);

  update public.render_jobs
  set progress = greatest(coalesce(progress, 0), p_progress),
      current_step = case
        when p_progress >= coalesce(progress, 0) then p_step
        else current_step
      end,
      updated_at = now()
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;
end;
$$;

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
declare
  expected_path text;
begin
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
end;
$$;

create or replace function public.fail_render_job(
  p_job_id uuid,
  p_claim_token uuid,
  p_max_attempts integer,
  p_error_message text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_attempt integer;
  terminal boolean;
  next_status text;
begin
  if p_max_attempts < 1 or p_max_attempts > 20 then
    raise exception 'INVALID_RENDER_MAX_ATTEMPTS';
  end if;

  select render_attempts into current_attempt
  from public.render_jobs
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token
  for update;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;

  terminal := current_attempt >= p_max_attempts;
  next_status := case when terminal then 'failed' else 'pending' end;

  perform set_config('inmemori.render_claim_operation', 'write', true);
  perform set_config('inmemori.render_claim_token', p_claim_token::text, true);

  update public.render_jobs
  set status = next_status,
      current_step = case
        when terminal then 'Render detenido: máximo de intentos alcanzado'
        else 'Error de render; reintento programado'
      end,
      error_log = left(coalesce(p_error_message, 'RENDER_FAILED'), 4000),
      render_next_attempt_at = case
        when terminal then null
        else now() + make_interval(secs => least(30 * (2 ^ greatest(current_attempt - 1, 0))::integer, 1800))
      end,
      updated_at = now()
  where id = p_job_id
    and status = 'processing'
    and render_claim_token = p_claim_token;

  if not found then
    raise exception 'RENDER_CLAIM_STALE';
  end if;
  return next_status;
end;
$$;


-- Prevent legacy/service-role direct REST updates from bypassing the fenced RPCs.
-- Only claim/recovery and token-owning mutation RPCs set these transaction-local markers.
create or replace function public.guard_render_job_execution_writes()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  operation text;
  provided_token uuid;
begin
  if (
    new.status is distinct from old.status
    or new.progress is distinct from old.progress
    or new.current_step is distinct from old.current_step
    or new.error_log is distinct from old.error_log
    or new.render_attempts is distinct from old.render_attempts
    or new.render_next_attempt_at is distinct from old.render_next_attempt_at
    or new.render_claim_token is distinct from old.render_claim_token
    or new.generated_video_storage_path is distinct from old.generated_video_storage_path
  ) then
    operation := current_setting('inmemori.render_claim_operation', true);
    provided_token := nullif(current_setting('inmemori.render_claim_token', true), '')::uuid;

    if operation = 'claim_terminal'
       and new.status = 'failed'
       and new.render_claim_token is not distinct from old.render_claim_token
       and new.render_attempts = old.render_attempts then
      return new;
    end if;

    if operation = 'claim'
       and new.status = 'processing'
       and new.render_attempts = old.render_attempts + 1
       and new.render_claim_token is not null
       and provided_token = new.render_claim_token then
      return new;
    end if;

    if operation = 'write'
       and old.render_claim_token is not null
       and provided_token = old.render_claim_token then
      return new;
    end if;


    if old.status = 'failed'
       and new.status = 'pending'
       and new.render_attempts = 0
       and new.render_claim_token is not distinct from old.render_claim_token
       and new.current_step = 'Reintento solicitado; esperando worker'
       and new.error_log is null
       and new.render_next_attempt_at is null then
      return new;
    end if;

    if old.status = 'completed'
       and new.status = 'completed'
       and old.render_claim_token is not null
       and new.render_claim_token is not distinct from old.render_claim_token
       and new.render_attempts = old.render_attempts
       and new.render_next_attempt_at is not distinct from old.render_next_attempt_at
       and new.generated_video_storage_path is not distinct from old.generated_video_storage_path
       and new.error_log is not distinct from old.error_log
       and new.progress = 100
       and new.current_step = 'Homenaje renderizado y sincronizado en YouTube (privado)'
       and new.youtube_upload_status = 'uploaded' then
      return new;
    end if;

    raise exception 'RENDER_CLAIM_REQUIRED';
  end if;

  return new;
end;
$$;

drop trigger if exists render_jobs_guard_execution_writes on public.render_jobs;
create trigger render_jobs_guard_execution_writes
before update on public.render_jobs
for each row execute function public.guard_render_job_execution_writes();

revoke all on function public.claim_next_render_job(integer) from public, anon, authenticated;
revoke all on function public.advance_render_progress(uuid, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.complete_render_job(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.fail_render_job(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.claim_next_render_job(integer) to service_role;
grant execute on function public.advance_render_progress(uuid, uuid, integer, text) to service_role;
grant execute on function public.complete_render_job(uuid, uuid, text) to service_role;
grant execute on function public.fail_render_job(uuid, uuid, integer, text) to service_role;
