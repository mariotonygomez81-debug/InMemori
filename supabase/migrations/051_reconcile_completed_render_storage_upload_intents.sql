-- Post-completion reconciliation for late materialization of prior render attempts.
-- Versioned only; CI applies this to disposable PostgreSQL. Never apply remotely without approval.
alter table public.render_storage_upload_intents
  add column if not exists reconciliation_state text not null default 'pending'
    check (reconciliation_state in ('pending','absent','read_uncertain','identical_manual_review','different_manual_review','manual_review','referenced')),
  add column if not exists reconciliation_attempts integer not null default 0 check (reconciliation_attempts >= 0),
  add column if not exists reconciliation_next_attempt_at timestamptz not null default now(),
  add column if not exists reconciliation_lease_token uuid,
  add column if not exists reconciliation_lease_expires_at timestamptz,
  add column if not exists observed_sha256 text check (observed_sha256 is null or observed_sha256 ~ '^[0-9a-f]{64}$'),
  add column if not exists observed_byte_size bigint check (observed_byte_size is null or observed_byte_size >= 0),
  add column if not exists reconciliation_error_code text,
  add column if not exists reconciled_at timestamptz;
create index if not exists render_upload_intents_completed_reconcile_idx
  on public.render_storage_upload_intents(reconciliation_next_attempt_at, created_at, job_id, storage_path)
  where reconciliation_state in ('pending','absent','read_uncertain');
create or replace function public.claim_completed_render_storage_upload_intents(
  p_limit integer,p_lease_token uuid,p_lease_seconds integer,
  p_after_created_at timestamptz default null,p_after_job_id uuid default null,p_after_storage_path text default null
)
returns table(job_id uuid,memorial_id uuid,origin_claim_token uuid,storage_path text,sha256 text,byte_size bigint,created_at timestamptz,referenced_storage_path text)
language plpgsql security definer set search_path=public
as $$
begin
  if p_limit is null or p_limit<1 or p_limit>100 or p_lease_token is null
     or p_lease_seconds is null or p_lease_seconds<30 or p_lease_seconds>900 then
    raise exception 'RENDER_UPLOAD_RECONCILIATION_ARGUMENT_INVALID';
  end if;
  if (p_after_created_at is null)<>(p_after_job_id is null)
     or (p_after_created_at is null)<>(p_after_storage_path is null) then
    raise exception 'RENDER_UPLOAD_RECONCILIATION_CURSOR_INVALID';
  end if;
  update public.render_storage_upload_intents i
  set reconciliation_state='referenced',reconciliation_lease_token=null,
      reconciliation_lease_expires_at=null,reconciled_at=coalesce(i.reconciled_at,now()),
      reconciliation_error_code=null
  from public.render_jobs j
  where j.id=i.job_id and j.status='completed'
    and i.storage_path=j.generated_video_storage_path
    and i.reconciliation_state<>'referenced';
  return query
  with candidates as (
    select i.job_id,i.storage_path
    from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    where j.status='completed' and i.status in ('pending','verified')
      and i.storage_path is distinct from j.generated_video_storage_path
      and i.reconciliation_state in ('pending','absent','read_uncertain')
      and i.reconciliation_next_attempt_at<=now()
      and (i.reconciliation_lease_expires_at is null or i.reconciliation_lease_expires_at<=now())
      and (p_after_created_at is null or (i.created_at,i.job_id,i.storage_path)>(p_after_created_at,p_after_job_id,p_after_storage_path))
    order by i.created_at,i.job_id,i.storage_path limit p_limit for update of i skip locked
  ), claimed as (
    update public.render_storage_upload_intents i
    set reconciliation_lease_token=p_lease_token,
        reconciliation_lease_expires_at=now()+make_interval(secs=>p_lease_seconds)
    from candidates c where i.job_id=c.job_id and i.storage_path=c.storage_path
    returning i.*
  )
  select c.job_id,j.memorial_id,c.origin_claim_token,c.storage_path,c.sha256,c.byte_size,c.created_at,j.generated_video_storage_path
  from claimed c join public.render_jobs j on j.id=c.job_id order by c.created_at,c.job_id,c.storage_path;
end;
$$;
create or replace function public.record_completed_render_storage_reconciliation(
  p_job_id uuid,p_storage_path text,p_lease_token uuid,p_outcome text,
  p_observed_sha256 text default null,p_observed_byte_size bigint default null,p_error_code text default null
)
returns text language plpgsql security definer set search_path=public
as $$
declare
  v_intent public.render_storage_upload_intents;
  v_reference text;
  v_attempts integer;
  v_state text;
  v_next_attempt timestamptz;
begin
  if p_outcome is null or p_outcome not in ('absent','identical','different','uncertain')
     or (p_observed_sha256 is not null and p_observed_sha256 !~ '^[0-9a-f]{64}$')
     or (p_observed_byte_size is not null and p_observed_byte_size<0) then
    raise exception 'RENDER_UPLOAD_RECONCILIATION_RESULT_INVALID';
  end if;
  select j.generated_video_storage_path into v_reference
  from public.render_jobs j
  where j.id=p_job_id and j.status='completed'
  for update;
  if not found then raise exception 'RENDER_UPLOAD_RECONCILIATION_NOT_FOUND'; end if;
  select i.* into v_intent
  from public.render_storage_upload_intents i
  where i.job_id=p_job_id and i.storage_path=p_storage_path
  for update;
  if not found then raise exception 'RENDER_UPLOAD_RECONCILIATION_NOT_FOUND'; end if;
  if v_intent.reconciliation_lease_token is distinct from p_lease_token
     or v_intent.reconciliation_lease_expires_at is null
     or v_intent.reconciliation_lease_expires_at<=now() then
    raise exception 'RENDER_UPLOAD_RECONCILIATION_LEASE_STALE';
  end if;
  v_attempts:=v_intent.reconciliation_attempts+1;
  if p_storage_path=v_reference then
    v_state:='referenced';
  elsif p_outcome='identical' then
    if p_observed_sha256 is distinct from v_intent.sha256 or p_observed_byte_size is distinct from v_intent.byte_size then
      raise exception 'RENDER_UPLOAD_RECONCILIATION_EVIDENCE_INVALID';
    end if;
    v_state:='identical_manual_review';
  elsif p_outcome='different' then
    v_state:='different_manual_review';
  elsif p_outcome='absent' then
    v_state:=case when v_attempts>=5 then 'manual_review' else 'absent' end;
  else
    v_state:=case when v_attempts>=5 then 'manual_review' else 'read_uncertain' end;
  end if;
  if v_state in ('absent','read_uncertain') then
    v_next_attempt:=now()+make_interval(secs=>least(21600,300*power(2,least(v_attempts,6))::integer));
  else
    v_next_attempt:=now();
  end if;
  update public.render_storage_upload_intents
  set reconciliation_state=v_state,reconciliation_attempts=v_attempts,
      reconciliation_next_attempt_at=v_next_attempt,reconciliation_lease_token=null,
      reconciliation_lease_expires_at=null,observed_sha256=p_observed_sha256,
      observed_byte_size=p_observed_byte_size,
      reconciliation_error_code=case when p_error_code in ('storage_read_failed','storage_response_invalid') then p_error_code else null end,
      reconciled_at=now()
  where job_id=p_job_id and storage_path=p_storage_path;
  return v_state;
end;
$$;
revoke all on function public.claim_completed_render_storage_upload_intents(integer,uuid,integer,timestamptz,uuid,text) from public,anon,authenticated;
revoke all on function public.record_completed_render_storage_reconciliation(uuid,text,uuid,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.claim_completed_render_storage_upload_intents(integer,uuid,integer,timestamptz,uuid,text) to service_role;
grant execute on function public.record_completed_render_storage_reconciliation(uuid,text,uuid,text,text,bigint,text) to service_role;
