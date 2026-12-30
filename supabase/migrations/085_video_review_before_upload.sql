-- Revisión del MP4 antes del envío y nuevas versiones.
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
      current_step = 'MP4 listo para revisión y aprobación',
      generated_video_storage_path = p_storage_path,
      youtube_upload_status = 'not_required',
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
  set youtube_upload_status=case when j.youtube_upload_status='not_required' then 'pending' else 'retry' end,
      youtube_upload_attempts=0,
      youtube_next_attempt_at=null,
      youtube_upload_error=null,
      updated_at=now()
  where j.id=p_job_id
    and j.status='completed'
    and j.youtube_upload_status in ('error','not_required')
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

-- Preferencia visual por trabajo de video. Compatible con solicitudes anteriores.
create or replace function public.enqueue_memorial_render_with_audio(
  p_memorial_id uuid,p_user_id uuid,p_audio_options jsonb
) returns public.render_jobs language plpgsql security definer set search_path=public as $$
declare
  job_row public.render_jobs;
  normalized jsonb;
  track_id uuid;
  track_row public.memorial_audio_tracks;
  locked_memorial_id uuid;
  visual_style text := 'auto';
  new_version boolean := false;
begin
  if p_audio_options ? 'new_version' then
    if jsonb_typeof(p_audio_options->'new_version') <> 'boolean' then
      raise exception 'INVALID_NEW_VERSION';
    end if;
    new_version := (p_audio_options->>'new_version')::boolean;
    p_audio_options := p_audio_options - 'new_version';
  end if;
  if p_audio_options ? 'visual_style' then
    if jsonb_typeof(p_audio_options->'visual_style') <> 'string'
      or p_audio_options->>'visual_style' not in ('auto','delicate','warm','classic') then
      raise exception 'INVALID_VISUAL_STYLE';
    end if;
    visual_style := p_audio_options->>'visual_style';
    p_audio_options := p_audio_options - 'visual_style';
  end if;
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_audio_options is null or jsonb_typeof(p_audio_options)<>'object'
    or jsonb_typeof(p_audio_options->'voice_id')<>'string'
    or p_audio_options->>'voice_id' not in ('es-AR-ElenaNeural','es-AR-TomasNeural')
    or jsonb_typeof(p_audio_options->'include_narration')<>'boolean'
    or jsonb_typeof(p_audio_options->'music_track')<>'string'
    or p_audio_options->>'music_track' not in ('none','default_instrumental','memorial_track')
    or (select count(*) from jsonb_object_keys(p_audio_options)) not in (3,4)
    or not (p_audio_options ?& array['voice_id','include_narration','music_track']) then
    raise exception 'INVALID_RENDER_AUDIO_OPTIONS';
  end if;

  -- Lock order is memorial -> track -> render job, matching reserve/finalize/delete.
  select id into locked_memorial_id
  from public.memorials
  where id=p_memorial_id and user_id=p_user_id
    and is_preview_draft=true and is_public=false
  for update;
  if not found then raise exception 'PRIVATE_MEMORIAL_NOT_FOUND'; end if;

  if p_audio_options->>'music_track'='memorial_track' then
    if (select count(*) from jsonb_object_keys(p_audio_options))<>4
      or coalesce(p_audio_options->>'music_track_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'INVALID_MEMORIAL_AUDIO_TRACK';
    end if;
    track_id:=(p_audio_options->>'music_track_id')::uuid;
    select * into track_row from public.memorial_audio_tracks
      where id=track_id and memorial_id=p_memorial_id and owner_id=p_user_id
        and status='ready' and is_selected for update;
    if not found then raise exception 'MEMORIAL_AUDIO_TRACK_NOT_AVAILABLE'; end if;
  else
    if (select count(*) from jsonb_object_keys(p_audio_options))<>3
      or p_audio_options ? 'music_track_id' then raise exception 'INVALID_RENDER_AUDIO_OPTIONS'; end if;
  end if;

  normalized:=jsonb_build_object(
    'visual_style',visual_style,
    'voice_id',p_audio_options->>'voice_id',
    'include_narration',(p_audio_options->>'include_narration')::boolean,
    'music_track',p_audio_options->>'music_track'
  );
  select * into job_row from public.enqueue_memorial_render(p_memorial_id,p_user_id);
  if new_version and job_row.status='completed' then
    if job_row.youtube_upload_status <> 'not_required' then
      raise exception 'VIDEO_ALREADY_SENT';
    end if;
    insert into public.render_jobs(memorial_id,status,progress,current_step,options,youtube_upload_status)
    values (p_memorial_id,'pending',0,'Nueva versión en cola',
      jsonb_build_object('pipeline','memorial-v1','requested_by',p_user_id),'not_required')
    returning * into job_row;
  end if;
  if job_row.status='pending' then
    update public.render_jobs set options=coalesce(options,'{}'::jsonb)||normalized,
      music_track_id=track_id,updated_at=clock_timestamp()
      where id=job_row.id and status='pending' returning * into job_row;
  end if;
  return job_row;
end;
$$;
