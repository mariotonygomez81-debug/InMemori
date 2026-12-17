-- Habilita el encolado autenticado del render solo para homenajes pagos con video incluido.
-- Agrega reintentos con backoff y límite también ante caídas abruptas del proceso.

alter table public.render_jobs
  add column if not exists render_next_attempt_at timestamptz;

create or replace function public.enqueue_memorial_render(p_memorial_id uuid)
returns public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  memorial_row public.memorials;
  eligible_order boolean;
  active_job public.render_jobs;
  created_job public.render_jobs;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  select * into memorial_row
  from public.memorials
  where id = p_memorial_id and user_id = auth.uid()
    and is_preview_draft = true and is_public = false
  for update;

  if not found then
    raise exception 'PRIVATE_MEMORIAL_NOT_FOUND';
  end if;

  select exists (
    select 1
    from public.orders o
    join public.plans p on p.id = o.plan_id
    where o.id = memorial_row.order_id
      and o.user_id = auth.uid()
      and o.status in ('paid','queued_render')
      and p.includes_ai_video = true
  ) into eligible_order;

  if not eligible_order then
    raise exception 'PAID_VIDEO_PLAN_REQUIRED';
  end if;

  if not exists (
    select 1 from public.media_items
    where memorial_id=p_memorial_id and media_type='photo'
  ) then
    raise exception 'MEMORIAL_PHOTO_REQUIRED';
  end if;

  select * into active_job
  from public.render_jobs
  where memorial_id = p_memorial_id
    and (
      status in ('pending','processing')
      or (status = 'completed' and youtube_upload_status in ('pending','processing','retry','error'))
    )
  order by created_at desc
  limit 1
  for update;

  if found then
    return active_job;
  end if;

  insert into public.render_jobs(memorial_id,status,progress,current_step,options)
  values (p_memorial_id,'pending',0,'En cola para render',jsonb_build_object('pipeline','memorial-v1'))
  returning * into created_job;

  update public.orders
  set status='queued_render'
  where id=memorial_row.order_id and user_id=auth.uid() and status='paid';

  return created_job;
end;
$$;

revoke all on function public.enqueue_memorial_render(uuid) from public, anon;
grant execute on function public.enqueue_memorial_render(uuid) to authenticated;

drop function if exists public.claim_next_render_job();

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

  -- Las caídas abruptas también consumen intentos; no se reencolan indefinidamente.
  update public.render_jobs
  set status='failed',
      current_step='Render agotó los intentos tras interrupciones',
      error_log=coalesce(error_log,'') || E'\nSe alcanzó el máximo de intentos configurado.',
      updated_at=now()
  where render_attempts >= p_max_attempts
    and (
      (status='pending' and (render_next_attempt_at is null or render_next_attempt_at <= now()))
      or (status='processing' and updated_at < now() - interval '20 minutes')
    );

  select * into claimed
  from public.render_jobs
  where render_attempts < p_max_attempts
    and (
      (status='pending' and (render_next_attempt_at is null or render_next_attempt_at <= now()))
      or (status='processing' and updated_at < now() - interval '20 minutes')
    )
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.render_jobs
  set status='processing',
      render_attempts=render_attempts+1,
      render_next_attempt_at=null,
      progress=1,
      current_step='Iniciando render',
      error_log=null,
      updated_at=now()
  where id=claimed.id
  returning * into claimed;

  return next claimed;
end;
$$;

revoke all on function public.claim_next_render_job(integer) from public, anon, authenticated;
grant execute on function public.claim_next_render_job(integer) to service_role;


-- Permite al propietario reencolar una subida agotada sin volver a renderizar el MP4.
create or replace function public.retry_youtube_upload(p_job_id uuid)
returns public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.render_jobs;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  update public.render_jobs j
  set youtube_upload_status='retry',
      youtube_upload_attempts=0,
      youtube_next_attempt_at=null,
      youtube_upload_error=null,
      updated_at=now()
  where j.id=p_job_id
    and j.youtube_upload_status='error'
    and j.generated_video_storage_path is not null
    and exists (
      select 1 from public.memorials m
      where m.id=j.memorial_id and m.user_id=auth.uid()
    )
  returning j.* into target;

  if not found then
    raise exception 'YOUTUBE_RETRY_NOT_ALLOWED';
  end if;

  return target;
end;
$$;

revoke all on function public.retry_youtube_upload(uuid) from public, anon;
grant execute on function public.retry_youtube_upload(uuid) to authenticated;
