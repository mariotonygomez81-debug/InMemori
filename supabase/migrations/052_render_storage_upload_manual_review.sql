-- Human review queue for completed render upload intents.
-- Versioned only. CI applies this to disposable PostgreSQL; never apply remotely without approval.

alter table public.render_storage_upload_intents
  add column if not exists review_id uuid not null default gen_random_uuid(),
  add column if not exists reconciliation_last_outcome text
    check (reconciliation_last_outcome is null or reconciliation_last_outcome in ('absent','identical','different','uncertain')),
  add column if not exists review_status text not null default 'open'
    check (review_status in ('open','escalated','resolved')),
  add column if not exists review_version integer not null default 0 check (review_version >= 0),
  add column if not exists review_decision text
    check (review_decision is null or review_decision in ('acknowledge_preserve_evidence','confirm_absent','escalate')),
  add column if not exists review_reason_code text
    check (review_reason_code is null or review_reason_code in ('preserve_evidence','absence_confirmed','needs_second_review')),
  add column if not exists reviewed_by uuid references auth.users(id) on delete restrict,
  add column if not exists reviewed_at timestamptz;
create unique index if not exists render_storage_upload_intents_review_id_uidx
  on public.render_storage_upload_intents(review_id);
create index if not exists render_storage_upload_reviews_queue_idx
  on public.render_storage_upload_intents(review_status,created_at desc,review_id desc)
  where reconciliation_state in ('identical_manual_review','different_manual_review','manual_review');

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
     or (p_observed_byte_size is not null and p_observed_byte_size<0)
     or (p_outcome in ('absent','uncertain') and (p_observed_sha256 is not null or p_observed_byte_size is not null))
     or (p_outcome in ('identical','different') and (p_observed_sha256 is null or p_observed_byte_size is null)) then
    raise exception 'RENDER_UPLOAD_RECONCILIATION_RESULT_INVALID';
  end if;
  select j.generated_video_storage_path into v_reference
  from public.render_jobs j where j.id=p_job_id and j.status='completed' for update;
  if not found then raise exception 'RENDER_UPLOAD_RECONCILIATION_NOT_FOUND'; end if;
  select i.* into v_intent from public.render_storage_upload_intents i
  where i.job_id=p_job_id and i.storage_path=p_storage_path for update;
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
      v_state:='different_manual_review';
    else
      v_state:='identical_manual_review';
    end if;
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
      observed_byte_size=p_observed_byte_size,reconciliation_last_outcome=p_outcome,
      reconciliation_error_code=case
        when p_error_code in ('storage_read_failed','storage_response_invalid') then p_error_code
        when p_outcome='identical' and (p_observed_sha256 is distinct from v_intent.sha256 or p_observed_byte_size is distinct from v_intent.byte_size) then 'storage_evidence_mismatch'
        else null end,
      reconciled_at=now()
  where job_id=p_job_id and storage_path=p_storage_path;
  return v_state;
end;
$$;

create table public.render_storage_upload_review_events (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null,
  job_id uuid not null,
  request_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('acknowledge_preserve_evidence','confirm_absent','escalate')),
  previous_status text not null check (previous_status in ('open','escalated')),
  next_status text not null check (next_status in ('open','escalated','resolved')),
  reason_code text not null check (reason_code in ('preserve_evidence','absence_confirmed','needs_second_review')),
  reconciliation_state text not null,
  last_outcome text,
  original_sha256 text not null check (original_sha256 ~ '^[0-9a-f]{64}$'),
  original_byte_size bigint not null check (original_byte_size>0),
  observed_sha256 text,
  observed_byte_size bigint,
  review_version integer not null check (review_version>0),
  created_at timestamptz not null default now(),
  unique(review_id,request_id)
);
create index render_storage_upload_review_events_review_idx
  on public.render_storage_upload_review_events(review_id,created_at desc);
alter table public.render_storage_upload_review_events enable row level security;
revoke all on public.render_storage_upload_review_events from public,anon,authenticated,service_role;

create or replace function public.reject_render_upload_review_event_mutation()
returns trigger language plpgsql set search_path=public
as $$
begin
  raise exception 'RENDER_UPLOAD_REVIEW_AUDIT_APPEND_ONLY';
end;
$$;
create trigger render_upload_review_events_append_only
before update or delete on public.render_storage_upload_review_events
for each row execute function public.reject_render_upload_review_event_mutation();
revoke all on function public.reject_render_upload_review_event_mutation() from public,anon,authenticated,service_role;

create or replace function public.list_render_storage_upload_reviews(
  p_actor_id uuid,p_status text default 'open',p_limit integer default 26,
  p_after_created_at timestamptz default null,p_after_review_id uuid default null
)
returns table(
  review_id uuid,job_id uuid,storage_status text,reconciliation_state text,
  reconciliation_attempts integer,last_outcome text,original_sha256 text,original_byte_size bigint,
  observed_sha256 text,observed_byte_size bigint,reconciliation_error_code text,
  created_at timestamptz,reconciled_at timestamptz,review_status text,review_version integer,
  review_decision text,review_reason_code text,reviewed_at timestamptz
)
language plpgsql security definer set search_path=public
as $$
begin
  if p_actor_id is null or not exists(select 1 from public.admin_access_grants g where g.user_id=p_actor_id
    and g.revoked_at is null and g.access_level='superadmin' and g.scope='global' for share) then
    raise exception 'RENDER_UPLOAD_REVIEW_SUPERADMIN_REQUIRED';
  end if;
  if p_status is null or p_status not in ('open','escalated','resolved') or p_limit is null or p_limit<1 or p_limit>51
     or ((p_after_created_at is null)<>(p_after_review_id is null)) then
    raise exception 'RENDER_UPLOAD_REVIEW_QUERY_INVALID';
  end if;
  return query
  select i.review_id,i.job_id,i.status,i.reconciliation_state,i.reconciliation_attempts,
    i.reconciliation_last_outcome,i.sha256,i.byte_size,i.observed_sha256,i.observed_byte_size,
    i.reconciliation_error_code,i.created_at,i.reconciled_at,i.review_status,i.review_version,
    i.review_decision,i.review_reason_code,i.reviewed_at
  from public.render_storage_upload_intents i
  join public.render_jobs j on j.id=i.job_id and j.status='completed'
  where i.reconciliation_state in ('identical_manual_review','different_manual_review','manual_review')
    and i.review_status=p_status and i.storage_path is distinct from j.generated_video_storage_path
    and (p_after_created_at is null or (i.created_at,i.review_id)<(p_after_created_at,p_after_review_id))
  order by i.created_at desc,i.review_id desc limit p_limit;
end;
$$;

create or replace function public.resolve_render_storage_upload_review(
  p_actor_id uuid,p_review_id uuid,p_expected_version integer,p_request_id uuid,
  p_decision text,p_reason_code text
)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_intent public.render_storage_upload_intents;
  v_event public.render_storage_upload_review_events;
  v_next_status text;
  v_next_version integer;
begin
  if p_actor_id is null or p_review_id is null or p_expected_version is null or p_expected_version<0
     or p_request_id is null or p_decision is null
     or p_decision not in ('acknowledge_preserve_evidence','confirm_absent','escalate')
     or p_reason_code is null or p_reason_code not in ('preserve_evidence','absence_confirmed','needs_second_review') then
    raise exception 'RENDER_UPLOAD_REVIEW_INPUT_INVALID';
  end if;
  perform 1 from public.admin_access_grants g where g.user_id=p_actor_id and g.revoked_at is null
    and g.access_level='superadmin' and g.scope='global' for share;
  if not found then raise exception 'RENDER_UPLOAD_REVIEW_SUPERADMIN_REQUIRED'; end if;

  select i.* into v_intent
  from public.render_storage_upload_intents i
  join public.render_jobs j on j.id=i.job_id and j.status='completed'
    and i.storage_path is distinct from j.generated_video_storage_path
  where i.review_id=p_review_id
  for update of i;
  if not found then raise exception 'RENDER_UPLOAD_REVIEW_NOT_FOUND'; end if;

  select * into v_event from public.render_storage_upload_review_events
    where review_id=p_review_id and request_id=p_request_id;
  if found then
    if v_event.actor_id=p_actor_id and v_event.action=p_decision and v_event.reason_code=p_reason_code then
      return jsonb_build_object('review_id',p_review_id,'review_status',v_event.next_status,
        'review_version',v_event.review_version,'idempotent',true);
    end if;
    raise exception 'RENDER_UPLOAD_REVIEW_REQUEST_CONFLICT';
  end if;
  if v_intent.review_status not in ('open','escalated') then raise exception 'RENDER_UPLOAD_REVIEW_ALREADY_RESOLVED'; end if;
  if v_intent.review_version<>p_expected_version then raise exception 'RENDER_UPLOAD_REVIEW_STALE_VERSION'; end if;
  if v_intent.reconciliation_lease_token is not null and
     (v_intent.reconciliation_lease_expires_at is null or v_intent.reconciliation_lease_expires_at>now())
    then raise exception 'RENDER_UPLOAD_REVIEW_RECONCILIATION_ACTIVE'; end if;
  if p_decision='confirm_absent' and not (
    v_intent.reconciliation_state='manual_review' and v_intent.reconciliation_last_outcome='absent'
  ) then raise exception 'RENDER_UPLOAD_REVIEW_ABSENCE_UNPROVEN'; end if;
  if (p_decision='confirm_absent' and p_reason_code<>'absence_confirmed')
     or (p_decision='acknowledge_preserve_evidence' and p_reason_code<>'preserve_evidence')
     or (p_decision='escalate' and p_reason_code<>'needs_second_review') then
    raise exception 'RENDER_UPLOAD_REVIEW_REASON_INVALID';
  end if;
  v_next_status:=case when p_decision='escalate' then 'escalated' else 'resolved' end;
  v_next_version:=v_intent.review_version+1;
  insert into public.render_storage_upload_review_events(
    review_id,job_id,request_id,actor_id,action,previous_status,next_status,reason_code,
    reconciliation_state,last_outcome,original_sha256,original_byte_size,
    observed_sha256,observed_byte_size,review_version
  ) values (
    v_intent.review_id,v_intent.job_id,p_request_id,p_actor_id,p_decision,v_intent.review_status,
    v_next_status,p_reason_code,v_intent.reconciliation_state,v_intent.reconciliation_last_outcome,
    v_intent.sha256,v_intent.byte_size,v_intent.observed_sha256,v_intent.observed_byte_size,v_next_version
  );
  update public.render_storage_upload_intents
  set review_status=v_next_status,review_version=v_next_version,review_decision=p_decision,
      review_reason_code=p_reason_code,reviewed_by=p_actor_id,reviewed_at=now()
  where review_id=p_review_id;
  return jsonb_build_object('review_id',p_review_id,'review_status',v_next_status,
    'review_version',v_next_version,'idempotent',false);
end;
$$;

revoke all on function public.record_completed_render_storage_reconciliation(uuid,text,uuid,text,text,bigint,text) from public,anon,authenticated;
revoke all on function public.list_render_storage_upload_reviews(uuid,text,integer,timestamptz,uuid) from public,anon,authenticated;
revoke all on function public.resolve_render_storage_upload_review(uuid,uuid,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function public.record_completed_render_storage_reconciliation(uuid,text,uuid,text,text,bigint,text) to service_role;
grant execute on function public.list_render_storage_upload_reviews(uuid,text,integer,timestamptz,uuid) to service_role;
grant execute on function public.resolve_render_storage_upload_review(uuid,uuid,integer,uuid,text,text) to service_role;
