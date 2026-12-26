-- Hito 200: fence every YouTube upload attempt independently from render attempts.
-- Apply only after 004/008/043/046 and deploy workers in a coordinated, drained rollout.
-- CI applies this migration only to disposable PostgreSQL; never apply remotely from this change.
alter table public.render_jobs add column if not exists youtube_upload_claim_token uuid,
  add column if not exists youtube_upload_lease_expires_at timestamptz;
create index if not exists render_jobs_youtube_processing_lease_idx
  on public.render_jobs(youtube_upload_lease_expires_at,created_at,id)
  where youtube_upload_status='processing';

create or replace function public.guard_youtube_upload_execution_writes()
returns trigger language plpgsql set search_path=public as $$
declare operation text; provided_token uuid;
begin
  if new.youtube_upload_status is not distinct from old.youtube_upload_status
     and new.youtube_video_id is not distinct from old.youtube_video_id
     and new.youtube_video_url is not distinct from old.youtube_video_url
     and new.youtube_uploaded_at is not distinct from old.youtube_uploaded_at
     and new.youtube_upload_error is not distinct from old.youtube_upload_error
     and new.youtube_upload_attempts is not distinct from old.youtube_upload_attempts
     and new.youtube_next_attempt_at is not distinct from old.youtube_next_attempt_at
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and new.youtube_upload_lease_expires_at is not distinct from old.youtube_upload_lease_expires_at then return new; end if;
  operation:=current_setting('inmemori.youtube_claim_operation',true);
  provided_token:=nullif(current_setting('inmemori.youtube_claim_token',true),'')::uuid;
  -- Render completion is the only path that creates the initial pending YouTube upload.
  if current_setting('inmemori.render_claim_operation',true)='write'
     and old.status='processing' and new.status='completed'
     and old.render_claim_token is not null
     and nullif(current_setting('inmemori.render_claim_token',true),'')::uuid=old.render_claim_token
     and new.render_claim_token is not distinct from old.render_claim_token
     and new.youtube_upload_status='pending'
     and new.youtube_upload_attempts=old.youtube_upload_attempts
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and new.youtube_upload_lease_expires_at is null
     and new.youtube_upload_error is null and new.youtube_next_attempt_at is null
     and new.youtube_video_id is not distinct from old.youtube_video_id
     and new.youtube_video_url is not distinct from old.youtube_video_url
     and new.youtube_uploaded_at is not distinct from old.youtube_uploaded_at then return new; end if;

  if operation='claim_terminal' and new.youtube_upload_status='error'
     and new.youtube_upload_attempts=old.youtube_upload_attempts
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and new.youtube_upload_lease_expires_at is null and new.youtube_next_attempt_at is null
     and new.youtube_upload_error is not null then return new; end if;
  if operation='claim' and new.youtube_upload_status='processing'
     and new.youtube_upload_attempts=old.youtube_upload_attempts+1
     and new.youtube_upload_claim_token is not null
     and new.youtube_upload_claim_token is distinct from old.youtube_upload_claim_token
     and provided_token=new.youtube_upload_claim_token
     and new.youtube_upload_lease_expires_at>now()
     and new.youtube_next_attempt_at is null and new.youtube_upload_error is null then return new; end if;
  if operation='renew' and old.youtube_upload_status='processing'
     and new.youtube_upload_status='processing' and old.youtube_upload_claim_token is not null
     and provided_token=old.youtube_upload_claim_token
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and new.youtube_upload_attempts=old.youtube_upload_attempts
     and old.youtube_upload_lease_expires_at>now()
     and new.youtube_upload_lease_expires_at>old.youtube_upload_lease_expires_at
     and new.youtube_next_attempt_at is not distinct from old.youtube_next_attempt_at
     and new.youtube_upload_error is not distinct from old.youtube_upload_error then return new; end if;
  if operation='write' and old.youtube_upload_status='processing'
     and old.youtube_upload_claim_token is not null and provided_token=old.youtube_upload_claim_token
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and new.youtube_upload_attempts=old.youtube_upload_attempts
     and old.youtube_upload_lease_expires_at>now() and new.youtube_upload_lease_expires_at is null
     and (
       (new.youtube_upload_status='uploaded' and new.youtube_video_id is not null
        and new.youtube_video_url='https://www.youtube.com/watch?v='||new.youtube_video_id
        and new.youtube_uploaded_at is not null and new.youtube_upload_error is null and new.youtube_next_attempt_at is null)
       or
       (new.youtube_upload_status in ('retry','error') and new.youtube_upload_error is not null
        and ((new.youtube_upload_status='retry' and new.youtube_next_attempt_at is not null)
          or (new.youtube_upload_status='error' and new.youtube_next_attempt_at is null))
        and new.youtube_video_id is not distinct from old.youtube_video_id
        and new.youtube_video_url is not distinct from old.youtube_video_url
        and new.youtube_uploaded_at is not distinct from old.youtube_uploaded_at)
     ) then return new; end if;
  if operation='admin_retry' and old.youtube_upload_status='error' and new.youtube_upload_status='retry'
     and new.youtube_upload_attempts=0 and new.youtube_upload_error is null and new.youtube_next_attempt_at is null
     and new.youtube_upload_claim_token is not distinct from old.youtube_upload_claim_token
     and old.youtube_upload_lease_expires_at is null and new.youtube_upload_lease_expires_at is null
     and new.youtube_video_id is not distinct from old.youtube_video_id
     and new.youtube_video_url is not distinct from old.youtube_video_url
     and new.youtube_uploaded_at is not distinct from old.youtube_uploaded_at then return new; end if;
  raise exception 'YOUTUBE_UPLOAD_CLAIM_REQUIRED';
end $$;

drop trigger if exists render_jobs_guard_youtube_upload_writes on public.render_jobs;
create trigger render_jobs_guard_youtube_upload_writes
before update of youtube_upload_status,youtube_video_id,youtube_video_url,youtube_uploaded_at,
 youtube_upload_error,youtube_upload_attempts,youtube_next_attempt_at,youtube_upload_claim_token,
 youtube_upload_lease_expires_at on public.render_jobs
for each row execute function public.guard_youtube_upload_execution_writes();

drop function if exists public.claim_next_youtube_upload(integer);
create or replace function public.claim_next_youtube_upload(p_max_attempts integer default 10)
returns setof public.render_jobs language plpgsql security definer set search_path=public as $$
declare claimed public.render_jobs; new_token uuid;
begin
  if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>20 then raise exception 'INVALID_YOUTUBE_MAX_ATTEMPTS'; end if;
  perform set_config('inmemori.youtube_claim_operation','claim_terminal',true);
  update public.render_jobs set youtube_upload_status='error',
    youtube_upload_error=left(coalesce(youtube_upload_error,'')||E'\nSe alcanzó el máximo de intentos tras interrupciones del worker.',4000),
    youtube_next_attempt_at=null,youtube_upload_lease_expires_at=null,updated_at=now()
  where youtube_upload_attempts>=p_max_attempts and
    (youtube_upload_status in ('pending','retry') or
     (youtube_upload_status='processing' and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now())));
  select * into claimed from public.render_jobs
  where generated_video_storage_path is not null and youtube_upload_attempts<p_max_attempts and
    (((youtube_upload_status in ('pending','retry')) and (youtube_next_attempt_at is null or youtube_next_attempt_at<=now())
       and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now()))
     or (youtube_upload_status='processing' and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now())))
  order by created_at,id for update skip locked limit 1;
  if not found then return; end if;
  new_token:=gen_random_uuid();
  perform set_config('inmemori.youtube_claim_operation','claim',true);
  perform set_config('inmemori.youtube_claim_token',new_token::text,true);
  update public.render_jobs set youtube_upload_status='processing',
    youtube_upload_attempts=youtube_upload_attempts+1,youtube_upload_claim_token=new_token,
    youtube_upload_lease_expires_at=now()+interval '15 minutes',youtube_upload_error=null,
    youtube_next_attempt_at=null,updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end $$;

create or replace function public.renew_youtube_upload_lease(p_job_id uuid,p_claim_token uuid)
returns timestamptz language plpgsql security definer set search_path=public as $$
declare renewed_until timestamptz;
begin
  if p_job_id is null or p_claim_token is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_INPUT_INVALID'; end if;
  perform set_config('inmemori.youtube_claim_operation','renew',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs set youtube_upload_lease_expires_at=now()+interval '15 minutes'
  where id=p_job_id and youtube_upload_status='processing' and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now()
  returning youtube_upload_lease_expires_at into renewed_until;
  if renewed_until is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  return renewed_until;
end $$;

drop function if exists public.complete_youtube_upload(uuid,text);
create or replace function public.complete_youtube_upload(p_job_id uuid,p_video_id text,p_claim_token uuid)
returns void language plpgsql security definer set search_path=public as $$
declare memorial_uuid uuid; uploaded_url text;
begin
  if p_video_id is null or length(trim(p_video_id))=0 or p_claim_token is null then raise exception 'YOUTUBE_VIDEO_ID_REQUIRED'; end if;
  uploaded_url:='https://www.youtube.com/watch?v='||p_video_id;
  select memorial_id into memorial_uuid from public.render_jobs
  where id=p_job_id and youtube_upload_status='processing' and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now() for update;
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  perform set_config('inmemori.youtube_claim_operation','write',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs set youtube_upload_status='uploaded',youtube_video_id=p_video_id,
    youtube_video_url=uploaded_url,youtube_uploaded_at=now(),youtube_upload_error=null,
    youtube_next_attempt_at=null,youtube_upload_lease_expires_at=null,updated_at=now()
  where id=p_job_id and youtube_upload_status='processing' and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now();
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  update public.memorials set youtube_video_id=p_video_id,youtube_video_url=uploaded_url,
    youtube_video_privacy='private',youtube_uploaded_at=now() where id=memorial_uuid;
end $$;

create or replace function public.fail_youtube_upload(p_job_id uuid,p_claim_token uuid,p_status text,p_error text,p_next_attempt_at timestamptz default null)
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_job_id is null or p_claim_token is null or p_status is null or p_status not in ('retry','error')
     or p_error is null or length(trim(p_error))=0
     or (p_status='retry' and p_next_attempt_at is null)
     or (p_status='error' and p_next_attempt_at is not null) then
    raise exception 'YOUTUBE_UPLOAD_FAILURE_INPUT_INVALID';
  end if;
  perform set_config('inmemori.youtube_claim_operation','write',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs set youtube_upload_status=p_status,youtube_upload_error=left(p_error,4000),
    youtube_next_attempt_at=p_next_attempt_at,youtube_upload_lease_expires_at=null,updated_at=now()
  where id=p_job_id and youtube_upload_status='processing' and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now();
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
end $$;

create or replace function public.admin_retry_youtube_upload(p_actor_id uuid,p_job_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare actor_grant public.admin_access_grants; job_row public.render_jobs;
begin
  if p_actor_id is null or p_job_id is null then raise exception 'YOUTUBE_ADMIN_RETRY_INPUT_INVALID'; end if;
  select * into actor_grant from public.admin_access_grants
  where user_id=p_actor_id and revoked_at is null and access_level='admin' and scope in ('operations','global') for update;
  if not found then raise exception 'YOUTUBE_ADMIN_RETRY_ACTOR_FORBIDDEN'; end if;
  select * into job_row from public.render_jobs where id=p_job_id for update;
  if not found then raise exception 'YOUTUBE_ADMIN_RETRY_JOB_NOT_FOUND'; end if;
  if job_row.status<>'completed' or job_row.generated_video_storage_path is null or job_row.youtube_upload_status<>'error'
     or job_row.youtube_upload_lease_expires_at is not null then raise exception 'YOUTUBE_ADMIN_RETRY_NOT_ALLOWED'; end if;
  perform set_config('inmemori.youtube_claim_operation','admin_retry',true);
  update public.render_jobs set youtube_upload_status='retry',youtube_upload_attempts=0,
    youtube_next_attempt_at=null,youtube_upload_error=null,updated_at=now() where id=p_job_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'youtube.upload.retry_requested','platform',p_job_id,
    jsonb_build_object('render_job_id',p_job_id,'previous_status','error',
      'existing_video_id_preserved',job_row.youtube_video_id is not null,'rendered_mp4_preserved',true));
  return jsonb_build_object('job_id',p_job_id,'youtube_upload_status','retry',
    'existing_video_id_preserved',job_row.youtube_video_id is not null);
end $$;

revoke all on function public.claim_next_youtube_upload(integer) from public,anon,authenticated;
revoke all on function public.renew_youtube_upload_lease(uuid,uuid) from public,anon,authenticated;
revoke all on function public.complete_youtube_upload(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.fail_youtube_upload(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.admin_retry_youtube_upload(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_next_youtube_upload(integer) to service_role;
grant execute on function public.renew_youtube_upload_lease(uuid,uuid) to service_role;
grant execute on function public.complete_youtube_upload(uuid,text,uuid) to service_role;
grant execute on function public.fail_youtube_upload(uuid,uuid,text,text,timestamptz) to service_role;
grant execute on function public.admin_retry_youtube_upload(uuid,uuid) to service_role;
