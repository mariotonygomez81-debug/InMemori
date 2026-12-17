-- Bound YouTube upload attempts, including jobs abandoned by a crashed worker.
-- Apply after migration 004 (and after later render queue migrations if present).

drop function if exists public.claim_next_youtube_upload();

create or replace function public.claim_next_youtube_upload(
  p_max_attempts integer default 10
)
returns setof public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed public.render_jobs;
begin
  if p_max_attempts is null or p_max_attempts < 1 or p_max_attempts > 20 then
    raise exception 'INVALID_YOUTUBE_MAX_ATTEMPTS';
  end if;

  -- A process may die after claiming a row. Count each claim and terminally
  -- close abandoned rows once the configured attempt ceiling is reached.
  update public.render_jobs
  set youtube_upload_status = 'error',
      youtube_upload_error = coalesce(youtube_upload_error, '') ||
        E'\nSe alcanzó el máximo de intentos tras interrupciones del worker.',
      youtube_next_attempt_at = null,
      updated_at = now()
  where youtube_upload_attempts >= p_max_attempts
    and (
      youtube_upload_status in ('pending', 'retry')
      or (
        youtube_upload_status = 'processing'
        and updated_at < now() - interval '15 minutes'
      )
    );

  select * into claimed
  from public.render_jobs
  where generated_video_storage_path is not null
    and youtube_upload_attempts < p_max_attempts
    and (
      (
        youtube_upload_status in ('pending', 'retry')
        and (
          youtube_next_attempt_at is null
          or youtube_next_attempt_at <= now()
        )
      )
      or (
        youtube_upload_status = 'processing'
        and updated_at < now() - interval '15 minutes'
      )
    )
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.render_jobs
  set youtube_upload_status = 'processing',
      youtube_upload_attempts = youtube_upload_attempts + 1,
      youtube_upload_error = null,
      youtube_next_attempt_at = null,
      updated_at = now()
  where id = claimed.id
  returning * into claimed;

  return next claimed;
end;
$$;

revoke all on function public.claim_next_youtube_upload(integer)
  from public, anon, authenticated;
grant execute on function public.claim_next_youtube_upload(integer)
  to service_role;
