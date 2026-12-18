-- Opciones de audio por trabajo, validadas y persistidas atómicamente.
-- Solo versionada para revisión; no aplicar remotamente sin autorización.
create or replace function public.enqueue_memorial_render_with_audio(
  p_memorial_id uuid, p_user_id uuid, p_audio_options jsonb
)
returns public.render_jobs
language plpgsql security definer set search_path = public
as $$
declare job_row public.render_jobs; audio_options jsonb;
begin
  if p_audio_options is null
     or jsonb_typeof(p_audio_options) <> 'object'
     or (select count(*) from jsonb_object_keys(p_audio_options)) <> 3
     or not (p_audio_options ?& array['voice_id','include_narration','music_track'])
     or p_audio_options->>'voice_id' not in ('es-AR-ElenaNeural','es-AR-TomasNeural')
     or jsonb_typeof(p_audio_options->'include_narration') <> 'boolean'
     or p_audio_options->>'music_track' not in ('none','default_instrumental') then
    raise exception 'INVALID_RENDER_AUDIO_OPTIONS';
  end if;
  audio_options := jsonb_build_object(
    'voice_id', p_audio_options->>'voice_id',
    'include_narration', (p_audio_options->>'include_narration')::boolean,
    'music_track', p_audio_options->>'music_track'
  );
  select * into job_row from public.enqueue_memorial_render(p_memorial_id, p_user_id);
  if job_row.status = 'pending' then
    update public.render_jobs
    set options = coalesce(options, '{}'::jsonb) || audio_options, updated_at = now()
    where id = job_row.id and status = 'pending'
    returning * into job_row;
  end if;
  return job_row;
end;
$$;
revoke all on function public.enqueue_memorial_render_with_audio(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.enqueue_memorial_render_with_audio(uuid,uuid,jsonb) to service_role;
