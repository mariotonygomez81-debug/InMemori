-- Cola durable para subir videos homenaje a YouTube en privacidad privada.
-- Aplicar después de las migraciones 001–003 en Supabase de desarrollo.

alter table public.render_jobs
  add column if not exists generated_video_storage_path text,
  add column if not exists youtube_upload_status text not null default 'not_required'
    check (youtube_upload_status in ('not_required','pending','processing','retry','uploaded','error')),
  add column if not exists youtube_video_id text,
  add column if not exists youtube_video_url text,
  add column if not exists youtube_uploaded_at timestamptz,
  add column if not exists youtube_upload_error text,
  add column if not exists youtube_upload_attempts integer not null default 0
    check (youtube_upload_attempts >= 0),
  add column if not exists youtube_next_attempt_at timestamptz;

alter table public.memorials
  add column if not exists youtube_video_id text,
  add column if not exists youtube_video_url text,
  add column if not exists youtube_video_privacy text
    check (youtube_video_privacy is null or youtube_video_privacy = 'private'),
  add column if not exists youtube_uploaded_at timestamptz;

create index if not exists render_jobs_youtube_queue_idx
  on public.render_jobs(youtube_next_attempt_at, created_at)
  where youtube_upload_status in ('pending','retry');

insert into storage.buckets(id,name,public)
values ('memorial-videos','memorial-videos',false)
on conflict(id) do update set public=false;

-- Solo el worker con service role debe reclamar trabajos. La función toma una fila
-- de forma atómica para evitar que dos instancias suban el mismo trabajo.
create or replace function public.claim_next_youtube_upload()
returns setof public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare claimed public.render_jobs;
begin
  select * into claimed
  from public.render_jobs
  where generated_video_storage_path is not null
    and (
      (youtube_upload_status in ('pending','retry') and (youtube_next_attempt_at is null or youtube_next_attempt_at <= now()))
      or (youtube_upload_status='processing' and updated_at < now() - interval '15 minutes')
    )
  order by created_at
  for update skip locked
  limit 1;

  if not found then
    return;
  end if;

  update public.render_jobs
  set youtube_upload_status='processing',
      youtube_upload_attempts=youtube_upload_attempts+1,
      youtube_upload_error=null,
      updated_at=now()
  where id=claimed.id
  returning * into claimed;

  return next claimed;
end;
$$;

revoke all on function public.claim_next_youtube_upload() from public, anon, authenticated;
grant execute on function public.claim_next_youtube_upload() to service_role;

-- No se agregan políticas de lectura pública al bucket de videos.
-- Los MP4 se descargan exclusivamente desde el worker con SUPABASE_SERVICE_ROLE_KEY.


-- Finaliza el estado de job y memorial en una sola transacción.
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
