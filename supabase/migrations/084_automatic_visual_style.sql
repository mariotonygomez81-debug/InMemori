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
begin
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
  if job_row.status='pending' then
    update public.render_jobs set options=coalesce(options,'{}'::jsonb)||normalized,
      music_track_id=track_id,updated_at=clock_timestamp()
      where id=job_row.id and status='pending' returning * into job_row;
  end if;
  return job_row;
end;
$$;
