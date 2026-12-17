-- Claim atomico y recuperación de trabajos de render. Aplicar manualmente después de 004.
alter table public.render_jobs
  add column if not exists render_attempts integer not null default 0
    check (render_attempts >= 0);
create index if not exists render_jobs_render_queue_idx
  on public.render_jobs(created_at) where status in ('pending','processing');

create or replace function public.claim_next_render_job()
returns setof public.render_jobs
language plpgsql security definer set search_path = public
as $$
declare claimed public.render_jobs;
begin
  select * into claimed from public.render_jobs
  where status='pending'
     or (status='processing' and updated_at < now() - interval '20 minutes')
  order by created_at for update skip locked limit 1;
  if not found then return; end if;
  update public.render_jobs set status='processing', render_attempts=render_attempts+1,
    progress=1, current_step='Iniciando render', error_log=null, updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end;
$$;
revoke all on function public.claim_next_render_job() from public, anon, authenticated;
grant execute on function public.claim_next_render_job() to service_role;

-- Al completar la subida privada de YouTube, cerrar el progreso del flujo completo.
create or replace function public.complete_youtube_upload(p_job_id uuid, p_video_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare memorial_uuid uuid;
declare uploaded_url text;
begin
  if p_video_id is null or length(trim(p_video_id)) = 0 then
    raise exception 'YOUTUBE_VIDEO_ID_REQUIRED';
  end if;
  uploaded_url := 'https://www.youtube.com/watch?v=' || p_video_id;

  update public.render_jobs
  set youtube_upload_status='uploaded',
      youtube_video_id=p_video_id,
      youtube_video_url=uploaded_url,
      youtube_uploaded_at=now(),
      youtube_upload_error=null,
      youtube_next_attempt_at=null,
      progress=100,
      current_step='Homenaje renderizado y sincronizado en YouTube (privado)',
      updated_at=now()
  where id=p_job_id
  returning memorial_id into memorial_uuid;

  if memorial_uuid is null then
    raise exception 'RENDER_JOB_NOT_FOUND';
  end if;

  update public.memorials
  set youtube_video_id=p_video_id,
      youtube_video_url=uploaded_url,
      youtube_video_privacy='private',
      youtube_uploaded_at=now()
  where id=memorial_uuid;
end;
$$;
revoke all on function public.complete_youtube_upload(uuid,text) from public, anon, authenticated;
grant execute on function public.complete_youtube_upload(uuid,text) to service_role;
