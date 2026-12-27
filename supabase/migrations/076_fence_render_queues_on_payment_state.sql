-- Hito 202: payment-state fencing for render and private YouTube queues.
-- Requires render fencing 043, private-upload fencing 074 and payment reconciliation 075.
-- Never apply remotely from this change; CI uses disposable PostgreSQL only.
begin;

create or replace function public.render_job_has_verified_payment(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path=public
as $$
declare
  verified boolean;
begin
  select (
    o.status in ('paid','queued_render','ready_to_print','printed','shipped')
    and o.paid_at is not null
    and o.mp_payment_id is not null
    and o.mp_provider_status = 'approved'
  ) into verified
  from public.render_jobs j
  join public.memorials m on m.id=j.memorial_id
  join public.orders o on o.id=m.order_id
  where j.id=p_job_id
  for update of o;

  if not found then return false; end if;
  return coalesce(verified,false);
end;
$$;

revoke all on function public.render_job_has_verified_payment(uuid) from public,anon,authenticated;
grant execute on function public.render_job_has_verified_payment(uuid) to service_role;

create or replace function public.claim_next_render_job(p_max_attempts integer default 5)
returns setof public.render_jobs
language plpgsql
security definer
set search_path=public
as $$
declare
  claimed public.render_jobs;
  new_claim_token uuid;
begin
  if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>20 then
    raise exception 'INVALID_RENDER_MAX_ATTEMPTS';
  end if;

  perform set_config('inmemori.render_claim_operation','claim_terminal',true);
  update public.render_jobs j
  set status='failed',
      current_step='Render agotó los intentos tras interrupciones',
      error_log=coalesce(error_log,'')||E'\\nSe alcanzó el máximo de intentos configurado.',
      updated_at=now()
  where render_attempts>=p_max_attempts
    and (
      (status='pending' and (render_next_attempt_at is null or render_next_attempt_at<=now()))
      or (status='processing' and updated_at<now()-interval '20 minutes')
    )
    and exists (
      select 1 from public.memorials m join public.orders o on o.id=m.order_id
      where m.id=j.memorial_id and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
    );

  select * into claimed
  from public.render_jobs j
  where render_attempts<p_max_attempts
    and (
      (status='pending' and (render_next_attempt_at is null or render_next_attempt_at<=now()))
      or (status='processing' and updated_at<now()-interval '20 minutes')
    )
    and exists (
      select 1 from public.memorials m join public.orders o on o.id=m.order_id
      where m.id=j.memorial_id and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
    )
  order by created_at
  for update skip locked
  limit 1;

  if not found then return; end if;

  new_claim_token:=gen_random_uuid();
  perform set_config('inmemori.render_claim_operation','claim',true);
  perform set_config('inmemori.render_claim_token',new_claim_token::text,true);
  update public.render_jobs
  set status='processing',render_attempts=render_attempts+1,
      render_claim_token=new_claim_token,render_next_attempt_at=null,
      progress=greatest(coalesce(progress,0),1),current_step='Iniciando render',
      error_log=null,updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end;
$$;

create or replace function public.advance_render_progress(
  p_job_id uuid,p_claim_token uuid,p_progress integer,p_step text
)
returns void
language plpgsql
security definer
set search_path=public
as $$
begin
  if p_progress is null or p_progress<0 or p_progress>100 then
    raise exception 'INVALID_RENDER_PROGRESS';
  end if;
  if p_step is null or length(trim(p_step))=0 then
    raise exception 'RENDER_STEP_REQUIRED';
  end if;
  if not public.render_job_has_verified_payment(p_job_id) then
    raise exception 'RENDER_PAYMENT_NOT_VERIFIED';
  end if;

  perform set_config('inmemori.render_claim_operation','write',true);
  perform set_config('inmemori.render_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set progress=greatest(coalesce(progress,0),p_progress),
      current_step=case when p_progress>=coalesce(progress,0) then p_step else current_step end,
      updated_at=now()
  where id=p_job_id and status='processing' and render_claim_token=p_claim_token;
  if not found then raise exception 'RENDER_CLAIM_STALE'; end if;
end;
$$;

create or replace function public.complete_render_job(
  p_job_id uuid,p_claim_token uuid,p_storage_path text
)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare expected_path text;
begin
  select memorial_id::text||'/'||id::text||'/'||p_claim_token::text||'.mp4'
    into expected_path
  from public.render_jobs
  where id=p_job_id and status='processing' and render_claim_token=p_claim_token
  for update;
  if not found then raise exception 'RENDER_CLAIM_STALE'; end if;
  if p_storage_path is distinct from expected_path then raise exception 'RENDER_STORAGE_PATH_INVALID'; end if;
  if not public.render_job_has_verified_payment(p_job_id) then
    raise exception 'RENDER_PAYMENT_NOT_VERIFIED';
  end if;

  perform set_config('inmemori.render_claim_operation','write',true);
  perform set_config('inmemori.render_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set status='completed',progress=greatest(coalesce(progress,0),85),
      current_step='MP4 privado guardado; esperando subida privada a YouTube',
      generated_video_storage_path=p_storage_path,youtube_upload_status='pending',
      youtube_upload_error=null,error_log=null,render_next_attempt_at=null,updated_at=now()
  where id=p_job_id and status='processing' and render_claim_token=p_claim_token;
  if not found then raise exception 'RENDER_CLAIM_STALE'; end if;
end;
$$;

create or replace function public.fail_render_job(
  p_job_id uuid,p_claim_token uuid,p_max_attempts integer,p_error_message text
)
returns text
language plpgsql
security definer
set search_path=public
as $$
declare current_attempt integer; terminal boolean; payment_verified boolean; next_status text;
begin
  if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>20 then
    raise exception 'INVALID_RENDER_MAX_ATTEMPTS';
  end if;
  select render_attempts into current_attempt
  from public.render_jobs
  where id=p_job_id and status='processing' and render_claim_token=p_claim_token
  for update;
  if not found then raise exception 'RENDER_CLAIM_STALE'; end if;

  payment_verified:=public.render_job_has_verified_payment(p_job_id);
  terminal:=not payment_verified or current_attempt>=p_max_attempts;
  next_status:=case when terminal then 'failed' else 'pending' end;

  perform set_config('inmemori.render_claim_operation','write',true);
  perform set_config('inmemori.render_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set status=next_status,
      current_step=case
        when not payment_verified then 'Render detenido: pago requiere revisión manual'
        when terminal then 'Render detenido: máximo de intentos alcanzado'
        else 'Error de render; reintento programado'
      end,
      error_log=case when not payment_verified then 'PAYMENT_REQUIRES_MANUAL_REVIEW'
        else left(coalesce(p_error_message,'RENDER_FAILED'),4000) end,
      render_next_attempt_at=case when terminal then null
        else now()+make_interval(secs=>least(30*(2^greatest(current_attempt-1,0))::integer,1800)) end,
      updated_at=now()
  where id=p_job_id and status='processing' and render_claim_token=p_claim_token;
  if not found then raise exception 'RENDER_CLAIM_STALE'; end if;
  return next_status;
end;
$$;

create or replace function public.claim_next_youtube_upload(p_max_attempts integer default 10)
returns setof public.render_jobs
language plpgsql
security definer
set search_path=public
as $$
declare claimed public.render_jobs; new_token uuid;
begin
  if p_max_attempts is null or p_max_attempts<1 or p_max_attempts>20 then
    raise exception 'INVALID_YOUTUBE_MAX_ATTEMPTS';
  end if;
  perform set_config('inmemori.youtube_claim_operation','claim_terminal',true);
  update public.render_jobs j
  set youtube_upload_status='error',
      youtube_upload_error=left(coalesce(youtube_upload_error,'')||E'\\nSe alcanzó el máximo de intentos tras interrupciones del worker.',4000),
      youtube_next_attempt_at=null,youtube_upload_lease_expires_at=null,updated_at=now()
  where youtube_upload_attempts>=p_max_attempts
    and (youtube_upload_status in ('pending','retry')
      or (youtube_upload_status='processing' and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now())))
    and exists (
      select 1 from public.memorials m join public.orders o on o.id=m.order_id
      where m.id=j.memorial_id and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
    );

  select * into claimed from public.render_jobs j
  where generated_video_storage_path is not null and youtube_upload_attempts<p_max_attempts
    and (
      (youtube_upload_status in ('pending','retry')
       and (youtube_next_attempt_at is null or youtube_next_attempt_at<=now())
       and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now()))
      or (youtube_upload_status='processing'
       and (youtube_upload_lease_expires_at is null or youtube_upload_lease_expires_at<=now()))
    )
    and exists (
      select 1 from public.memorials m join public.orders o on o.id=m.order_id
      where m.id=j.memorial_id and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
    )
  order by created_at,id for update skip locked limit 1;
  if not found then return; end if;

  new_token:=gen_random_uuid();
  perform set_config('inmemori.youtube_claim_operation','claim',true);
  perform set_config('inmemori.youtube_claim_token',new_token::text,true);
  update public.render_jobs
  set youtube_upload_status='processing',youtube_upload_attempts=youtube_upload_attempts+1,
      youtube_upload_claim_token=new_token,youtube_upload_lease_expires_at=now()+interval '15 minutes',
      youtube_upload_error=null,youtube_next_attempt_at=null,updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end;
$$;

create or replace function public.renew_youtube_upload_lease(p_job_id uuid,p_claim_token uuid)
returns timestamptz
language plpgsql
security definer
set search_path=public
as $$
declare renewed_until timestamptz;
begin
  if p_job_id is null or p_claim_token is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_INPUT_INVALID'; end if;
  if not public.render_job_has_verified_payment(p_job_id) then
    raise exception 'YOUTUBE_UPLOAD_PAYMENT_NOT_VERIFIED';
  end if;
  perform set_config('inmemori.youtube_claim_operation','renew',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set youtube_upload_lease_expires_at=now()+interval '15 minutes'
  where id=p_job_id and youtube_upload_status='processing'
    and youtube_upload_claim_token=p_claim_token and youtube_upload_lease_expires_at>now()
  returning youtube_upload_lease_expires_at into renewed_until;
  if renewed_until is null then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
  return renewed_until;
end;
$$;

create or replace function public.fail_youtube_upload(
  p_job_id uuid,p_claim_token uuid,p_status text,p_error text,p_next_attempt_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare payment_verified boolean;
begin
  if p_job_id is null or p_claim_token is null or p_status is null or p_status not in ('retry','error')
     or p_error is null or length(trim(p_error))=0
     or (p_status='retry' and p_next_attempt_at is null)
     or (p_status='error' and p_next_attempt_at is not null) then
    raise exception 'YOUTUBE_UPLOAD_FAILURE_INPUT_INVALID';
  end if;
  payment_verified:=public.render_job_has_verified_payment(p_job_id);
  if not payment_verified then
    p_status:='error';
    p_error:='PAYMENT_REQUIRES_MANUAL_REVIEW';
    p_next_attempt_at:=null;
  end if;
  perform set_config('inmemori.youtube_claim_operation','write',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set youtube_upload_status=p_status,youtube_upload_error=left(p_error,4000),
      youtube_next_attempt_at=p_next_attempt_at,youtube_upload_lease_expires_at=null,updated_at=now()
  where id=p_job_id and youtube_upload_status='processing'
    and youtube_upload_claim_token=p_claim_token and youtube_upload_lease_expires_at>now();
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;
end;
$$;

revoke all on function public.claim_next_render_job(integer) from public,anon,authenticated;
revoke all on function public.advance_render_progress(uuid,uuid,integer,text) from public,anon,authenticated;
revoke all on function public.complete_render_job(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.fail_render_job(uuid,uuid,integer,text) from public,anon,authenticated;
revoke all on function public.claim_next_youtube_upload(integer) from public,anon,authenticated;
revoke all on function public.renew_youtube_upload_lease(uuid,uuid) from public,anon,authenticated;
revoke all on function public.fail_youtube_upload(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_next_render_job(integer) to service_role;
grant execute on function public.advance_render_progress(uuid,uuid,integer,text) to service_role;
grant execute on function public.complete_render_job(uuid,uuid,text) to service_role;
grant execute on function public.fail_render_job(uuid,uuid,integer,text) to service_role;
grant execute on function public.claim_next_youtube_upload(integer) to service_role;
grant execute on function public.renew_youtube_upload_lease(uuid,uuid) to service_role;
grant execute on function public.fail_youtube_upload(uuid,uuid,text,text,timestamptz) to service_role;

comment on function public.claim_next_render_job(integer) is
  'Claims only jobs whose linked order still has a verified approved payment; fenced progress/completion recheck under the order row lock.';
comment on function public.claim_next_youtube_upload(integer) is
  'Claims only private YouTube uploads whose linked order still has a verified approved payment; lease renewals stop an in-flight upload after a payment exception.';

commit;
