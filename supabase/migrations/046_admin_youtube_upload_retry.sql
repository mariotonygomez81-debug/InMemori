-- Allow administrators to requeue a failed private YouTube upload without rerendering.
-- The worker remains the only component that contacts YouTube and reconciles by job marker.

create or replace function public.admin_retry_youtube_upload(
  p_actor_id uuid,
  p_job_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_grant public.admin_access_grants;
  job_row public.render_jobs;
begin
  if p_actor_id is null or p_job_id is null then
    raise exception 'YOUTUBE_ADMIN_RETRY_INPUT_INVALID';
  end if;

  select * into actor_grant
  from public.admin_access_grants
  where user_id = p_actor_id
    and revoked_at is null
    and (
      (access_level = 'admin' and scope = 'operations')
      or (access_level = 'superadmin' and scope = 'global')
    )
  for update;

  if not found then
    raise exception 'YOUTUBE_ADMIN_RETRY_ACTOR_FORBIDDEN';
  end if;

  select * into job_row
  from public.render_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception 'YOUTUBE_ADMIN_RETRY_JOB_NOT_FOUND';
  end if;

  if job_row.status <> 'completed'
     or job_row.generated_video_storage_path is null
     or job_row.youtube_upload_status <> 'error' then
    raise exception 'YOUTUBE_ADMIN_RETRY_NOT_ALLOWED';
  end if;

  -- Keep the already-rendered private MP4 and any recovered YouTube ID.
  -- If an ID was persisted before a transient DB failure, the worker finalizes it
  -- without uploading again. Otherwise its stable job marker reconciles the channel.
  update public.render_jobs
  set youtube_upload_status = 'retry',
      youtube_upload_attempts = 0,
      youtube_next_attempt_at = null,
      youtube_upload_error = null,
      updated_at = now()
  where id = p_job_id;

  insert into public.admin_audit_events(actor_id, action, target_type, target_id, details)
  values (
    p_actor_id,
    'youtube.upload.retry_requested',
    'platform',
    p_job_id,
    jsonb_build_object(
      'render_job_id', p_job_id,
      'previous_status', 'error',
      'existing_video_id_preserved', job_row.youtube_video_id is not null,
      'rendered_mp4_preserved', true
    )
  );

  return jsonb_build_object(
    'job_id', p_job_id,
    'youtube_upload_status', 'retry',
    'existing_video_id_preserved', job_row.youtube_video_id is not null
  );
end;
$$;

revoke all on function public.admin_retry_youtube_upload(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.admin_retry_youtube_upload(uuid, uuid)
  to service_role;
