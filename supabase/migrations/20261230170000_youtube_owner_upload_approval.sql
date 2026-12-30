-- Hito 274: require explicit memorial-owner approval before any YouTube upload.
-- Commit for CI only. Do not apply to the connected Supabase project without authorization.
begin;
alter table public.render_jobs
  add column if not exists youtube_owner_approved_at timestamptz,
  add column if not exists youtube_owner_approved_by uuid;
alter table public.render_jobs drop constraint if exists render_jobs_youtube_owner_approval_pair_check;
alter table public.render_jobs add constraint render_jobs_youtube_owner_approval_pair_check
  check ((youtube_owner_approved_at is null and youtube_owner_approved_by is null)
      or (youtube_owner_approved_at is not null and youtube_owner_approved_by is not null));

create or replace function public.approve_youtube_upload(p_job_id uuid,p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare job_row public.render_jobs;
begin
  if p_job_id is null or p_actor_id is null then raise exception 'YOUTUBE_OWNER_APPROVAL_INPUT_INVALID'; end if;
  select rj.* into job_row from public.render_jobs rj
  join public.memorials m on m.id=rj.memorial_id
  where rj.id=p_job_id and m.user_id=p_actor_id for update of rj;
  if not found then raise exception 'YOUTUBE_OWNER_APPROVAL_NOT_OWNED'; end if;
  if job_row.status<>'completed' or job_row.generated_video_storage_path is null
     or job_row.youtube_upload_status not in ('pending','retry','error')
     or job_row.youtube_upload_lease_expires_at is not null
     or job_row.youtube_upload_claim_token is not null then
    raise exception 'YOUTUBE_OWNER_APPROVAL_NOT_ALLOWED';
  end if;
  if not public.render_job_has_verified_payment(p_job_id) then
    raise exception 'YOUTUBE_OWNER_APPROVAL_PAYMENT_NOT_VERIFIED';
  end if;
  if job_row.youtube_owner_approved_by is not null and job_row.youtube_owner_approved_by<>p_actor_id then
    raise exception 'YOUTUBE_OWNER_APPROVAL_NOT_OWNED';
  end if;
  update public.render_jobs set youtube_owner_approved_at=coalesce(youtube_owner_approved_at,now()),
    youtube_owner_approved_by=p_actor_id,updated_at=now() where id=p_job_id;
  return jsonb_build_object('job_id',p_job_id,'youtube_owner_approved_at',coalesce(job_row.youtube_owner_approved_at,now()),
    'youtube_owner_approved_by',p_actor_id,'youtube_visibility','unlisted');
end;
$$;
revoke all on function public.approve_youtube_upload(uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_youtube_upload(uuid,uuid) to service_role;

create or replace function public.claim_next_youtube_upload(p_max_attempts integer default 10)
returns setof public.render_jobs language plpgsql security definer set search_path=public as $$
declare claimed public.render_jobs; new_token uuid;
begin
  if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>20 then raise exception 'INVALID_YOUTUBE_MAX_ATTEMPTS'; end if;
  perform set_config('inmemori.youtube_claim_operation','claim_terminal',true);
  update public.render_jobs rj set youtube_upload_status='error',
    youtube_upload_error=left(coalesce(rj.youtube_upload_error,'')||E'\nSe alcanzó el máximo de intentos tras interrupciones del worker.',4000),
    youtube_next_attempt_at=null,youtube_upload_lease_expires_at=null,updated_at=now()
  where rj.youtube_upload_attempts>=p_max_attempts
    and rj.youtube_owner_approved_at is not null and rj.youtube_owner_approved_by is not null
    and exists(select 1 from public.memorials m where m.id=rj.memorial_id and m.user_id=rj.youtube_owner_approved_by)
    and (rj.youtube_upload_status in ('pending','retry')
      or (rj.youtube_upload_status='processing' and (rj.youtube_upload_lease_expires_at is null or rj.youtube_upload_lease_expires_at<=now())));
  select rj.* into claimed from public.render_jobs rj
  where rj.generated_video_storage_path is not null and rj.youtube_upload_attempts<p_max_attempts
    and rj.youtube_owner_approved_at is not null and rj.youtube_owner_approved_by is not null
    and exists(select 1 from public.memorials m where m.id=rj.memorial_id and m.user_id=rj.youtube_owner_approved_by)
    and (((rj.youtube_upload_status in ('pending','retry')) and (rj.youtube_next_attempt_at is null or rj.youtube_next_attempt_at<=now())
      and (rj.youtube_upload_lease_expires_at is null or rj.youtube_upload_lease_expires_at<=now()))
      or (rj.youtube_upload_status='processing' and (rj.youtube_upload_lease_expires_at is null or rj.youtube_upload_lease_expires_at<=now())))
  order by rj.created_at,rj.id for update of rj skip locked limit 1;
  if not found then return; end if;
  new_token:=gen_random_uuid();
  perform set_config('inmemori.youtube_claim_operation','claim',true);
  perform set_config('inmemori.youtube_claim_token',new_token::text,true);
  update public.render_jobs set youtube_upload_status='processing',youtube_upload_attempts=youtube_upload_attempts+1,
    youtube_upload_claim_token=new_token,youtube_upload_lease_expires_at=now()+interval '15 minutes',
    youtube_upload_error=null,youtube_next_attempt_at=null,updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end;
$$;

create or replace function public.renew_youtube_upload_lease(p_job_id uuid,p_claim_token uuid)
returns timestamptz language plpgsql security definer set search_path=public as $$
declare renewed_until timestamptz;
begin
  if p_job_id is null or p_claim_token is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_INPUT_INVALID'; end if;
  perform set_config('inmemori.youtube_claim_operation','renew',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs rj set youtube_upload_lease_expires_at=now()+interval '15 minutes'
  where rj.id=p_job_id and rj.youtube_upload_status='processing' and rj.youtube_upload_claim_token=p_claim_token
    and rj.youtube_upload_lease_expires_at>now() and rj.youtube_owner_approved_at is not null
    and rj.youtube_owner_approved_by is not null
    and exists(select 1 from public.memorials m where m.id=rj.memorial_id and m.user_id=rj.youtube_owner_approved_by)
  returning rj.youtube_upload_lease_expires_at into renewed_until;
  if renewed_until is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  return renewed_until;
end;
$$;

create or replace function public.complete_youtube_upload(p_job_id uuid,p_video_id text,p_claim_token uuid)
returns void language plpgsql security definer set search_path=public as $$
declare memorial_uuid uuid; uploaded_url text; video_privacy text;
begin
  if p_video_id is null or length(trim(p_video_id))=0 or p_claim_token is null then raise exception 'YOUTUBE_VIDEO_ID_REQUIRED'; end if;
  uploaded_url:='https://www.youtube.com/watch?v='||p_video_id;
  select rj.memorial_id,rj.youtube_confirmed_privacy into memorial_uuid,video_privacy from public.render_jobs rj
  where rj.id=p_job_id and rj.youtube_upload_status='processing'
    and rj.youtube_upload_claim_token=p_claim_token and rj.youtube_upload_lease_expires_at>now()
    and rj.youtube_owner_approved_at is not null and rj.youtube_owner_approved_by is not null
    and exists(select 1 from public.memorials m where m.id=rj.memorial_id and m.user_id=rj.youtube_owner_approved_by)
  for update of rj;
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  if not public.render_job_has_verified_payment(p_job_id) then raise exception 'YOUTUBE_UPLOAD_PAYMENT_NOT_VERIFIED'; end if;
  perform set_config('inmemori.youtube_claim_operation','write',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs set youtube_upload_status='uploaded',youtube_video_id=p_video_id,
    youtube_video_url=uploaded_url,youtube_uploaded_at=now(),youtube_upload_error=null,
    youtube_next_attempt_at=null,youtube_upload_lease_expires_at=null,updated_at=now()
  where id=p_job_id and youtube_upload_status='processing' and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now();
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  update public.memorials set youtube_video_id=p_video_id,youtube_video_url=uploaded_url,
    youtube_video_privacy=video_privacy,youtube_uploaded_at=now() where id=memorial_uuid;
end;
$$;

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
  if job_row.status<>'completed' or job_row.generated_video_storage_path is null
     or job_row.youtube_upload_status<>'error' or job_row.youtube_upload_lease_expires_at is not null then
    raise exception 'YOUTUBE_ADMIN_RETRY_NOT_ALLOWED';
  end if;
  if job_row.youtube_owner_approved_at is null or job_row.youtube_owner_approved_by is null
     or not exists(select 1 from public.memorials m where m.id=job_row.memorial_id and m.user_id=job_row.youtube_owner_approved_by) then
    raise exception 'YOUTUBE_ADMIN_RETRY_OWNER_APPROVAL_REQUIRED';
  end if;
  if not public.render_job_has_verified_payment(p_job_id) then raise exception 'YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED'; end if;
  perform set_config('inmemori.youtube_claim_operation','admin_retry',true);
  update public.render_jobs set youtube_upload_status='retry',youtube_upload_attempts=0,
    youtube_next_attempt_at=null,youtube_upload_error=null,updated_at=now() where id=p_job_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'youtube.upload.retry_requested','platform',p_job_id,
    jsonb_build_object('render_job_id',p_job_id,'previous_status','error',
      'existing_video_id_preserved',job_row.youtube_video_id is not null,
      'rendered_mp4_preserved',true,'payment_verified_at_retry',true,'owner_approval_verified',true));
  return jsonb_build_object('job_id',p_job_id,'youtube_upload_status','retry',
    'existing_video_id_preserved',job_row.youtube_video_id is not null);
end;
$$;
revoke all on function public.claim_next_youtube_upload(integer) from public,anon,authenticated;
revoke all on function public.renew_youtube_upload_lease(uuid,uuid) from public,anon,authenticated;
revoke all on function public.complete_youtube_upload(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.admin_retry_youtube_upload(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_next_youtube_upload(integer) to service_role;
grant execute on function public.renew_youtube_upload_lease(uuid,uuid) to service_role;
grant execute on function public.complete_youtube_upload(uuid,text,uuid) to service_role;
grant execute on function public.admin_retry_youtube_upload(uuid,uuid) to service_role;
comment on function public.approve_youtube_upload(uuid,uuid) is
  'Records explicit owner approval for a completed private render after rechecking verified payment; callable only by service_role.';
comment on function public.claim_next_youtube_upload(integer) is
  'Claims only completed render jobs whose current memorial owner explicitly approved the YouTube upload.';
commit;
