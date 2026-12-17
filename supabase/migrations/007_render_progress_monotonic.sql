-- Keep render progress monotonic across retries and concurrent status updates.
-- Apply manually after migration 006; this file is intentionally not applied by CI.

create or replace function public.advance_render_progress(
  p_job_id uuid,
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

  update public.render_jobs
  set progress = greatest(coalesce(progress, 0), p_progress),
      current_step = case
        when p_progress >= coalesce(progress, 0) then p_step
        else current_step
      end,
      updated_at = now()
  where id = p_job_id
    and status = 'processing';

  if not found then
    raise exception 'RENDER_JOB_NOT_PROCESSING';
  end if;
end;
$$;

revoke all on function public.advance_render_progress(uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.advance_render_progress(uuid, integer, text)
  to service_role;

-- Override the claim RPC from migration 006 so retries preserve the highest
-- reached progress. Claiming remains atomic through FOR UPDATE SKIP LOCKED.
create or replace function public.claim_next_render_job(p_max_attempts integer default 5)
returns setof public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed public.render_jobs;
begin
  if p_max_attempts < 1 or p_max_attempts > 20 then
    raise exception 'INVALID_RENDER_MAX_ATTEMPTS';
  end if;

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

  update public.render_jobs
  set status = 'processing',
      render_attempts = render_attempts + 1,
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

revoke all on function public.claim_next_render_job(integer)
  from public, anon, authenticated;
grant execute on function public.claim_next_render_job(integer)
  to service_role;
