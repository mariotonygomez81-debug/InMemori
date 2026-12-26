-- Hito 162: durable, consent-based account-deletion requests with retention and verification gates.
-- Versioned only. Never applied remotely by this task.
-- The request/journal is independent of auth.users so it survives account deactivation/deletion.

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  requester_email_sha256 text not null check (requester_email_sha256 ~ '^[0-9a-f]{64}$'),
  consent_version text not null check (char_length(consent_version) between 1 and 40),
  status text not null default 'requested'
    check (status in ('requested','reviewing','on_hold','approved','processing','verification_failed','completed','withdrawn')),
  requested_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  check ((status='completed' and completed_at is not null) or (status<>'completed' and completed_at is null))
);
create index account_deletion_requests_status_idx on public.account_deletion_requests(status,requested_at);
create index account_deletion_requests_user_idx on public.account_deletion_requests(user_id,requested_at desc);
create unique index account_deletion_one_active_per_user
  on public.account_deletion_requests(user_id)
  where status not in ('completed','withdrawn');

create table public.account_deletion_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  actor_id uuid,
  event_type text not null check (event_type in (
    'requested','review_started','hold_added','hold_released','approved',
    'processing_started','verification_failed','completed','withdrawn'
  )),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details)='object'),
  created_at timestamptz not null default clock_timestamp()
);
create index account_deletion_events_request_idx on public.account_deletion_request_events(request_id,created_at);

create table public.account_deletion_retention_holds (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  category text not null check (category in (
    'financial_records','paid_orders','support_records','public_content',
    'storage_reconciliation','transfer_journal','legal_dispute','security_audit','other'
  )),
  basis text not null check (basis in ('statutory','contractual','operational','dispute','security','other')),
  reason text not null check (char_length(btrim(reason)) between 8 and 500),
  review_at timestamptz not null,
  hold_until timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  released_by uuid,
  released_at timestamptz,
  release_reason text,
  check (hold_until is null or hold_until >= created_at),
  check ((released_at is null and released_by is null and release_reason is null)
    or (released_at is not null and released_by is not null and char_length(btrim(coalesce(release_reason,''))) between 3 and 500))
);
create index account_deletion_active_holds_idx on public.account_deletion_retention_holds(request_id,review_at) where released_at is null;

create table public.account_deletion_verifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  check_code text not null check (check_code in (
    'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted',
    'storage_objects_absent','preview_claim_journal_preserved','audit_trail_preserved'
  )),
  result text not null check (result in ('pass','fail')),
  evidence_sha256 text not null check (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  checked_at timestamptz not null default clock_timestamp(),
  unique(request_id,check_code,checked_at)
);
create index account_deletion_verifications_latest_idx
  on public.account_deletion_verifications(request_id,check_code,checked_at desc);

alter table public.account_deletion_requests enable row level security;
alter table public.account_deletion_request_events enable row level security;
alter table public.account_deletion_retention_holds enable row level security;
alter table public.account_deletion_verifications enable row level security;
revoke all on public.account_deletion_requests,public.account_deletion_request_events,
  public.account_deletion_retention_holds,public.account_deletion_verifications
  from public,anon,authenticated,service_role;
grant select,insert on public.account_deletion_requests to service_role;
grant select,insert on public.account_deletion_request_events to service_role;
grant select,insert on public.account_deletion_retention_holds to service_role;
grant select,insert on public.account_deletion_verifications to service_role;

create or replace function public.prevent_account_deletion_evidence_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  raise exception 'ACCOUNT_DELETION_EVIDENCE_IMMUTABLE';
end;
$$;
revoke all on function public.prevent_account_deletion_evidence_mutation() from public,anon,authenticated,service_role;
create trigger account_deletion_events_immutable
  before update or delete on public.account_deletion_request_events
  for each row execute function public.prevent_account_deletion_evidence_mutation();
create trigger account_deletion_verifications_immutable
  before update or delete on public.account_deletion_verifications
  for each row execute function public.prevent_account_deletion_evidence_mutation();

create or replace function public.create_account_deletion_request(
  p_user_id uuid,p_requester_email_sha256 text,p_consent_version text
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_user_id is null or p_requester_email_sha256 !~ '^[0-9a-f]{64}$'
    or p_consent_version is null or char_length(p_consent_version) not between 1 and 40 then
    raise exception 'ACCOUNT_DELETION_REQUEST_INVALID';
  end if;
  if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'ACCOUNT_NOT_FOUND'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id and role='user') then
    raise exception 'ACCOUNT_DELETION_ADMIN_OR_PROFILE_BLOCKED';
  end if;
  insert into public.account_deletion_requests(user_id,requester_email_sha256,consent_version)
  values(p_user_id,p_requester_email_sha256,p_consent_version) returning id into v_id;
  insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
  values(v_id,p_user_id,'requested',jsonb_build_object('consent_version',p_consent_version,'email_confirmation','sha256'));
  return v_id;
end;
$$;

create or replace function public.withdraw_account_deletion_request(p_user_id uuid,p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id and user_id=p_user_id for update;
  if not found or r.status not in ('requested','reviewing','on_hold') then
    raise exception 'ACCOUNT_DELETION_WITHDRAWAL_NOT_ALLOWED';
  end if;
  update public.account_deletion_requests set status='withdrawn',updated_at=clock_timestamp() where id=p_request_id;
  insert into public.account_deletion_request_events(request_id,actor_id,event_type)
  values(p_request_id,p_user_id,'withdrawn');
  return true;
end;
$$;

create or replace function public.admin_review_account_deletion_request(
  p_actor_id uuid,p_request_id uuid,p_action text,p_reason text default null,
  p_category text default null,p_basis text default null,p_review_at timestamptz default null,p_hold_until timestamptz default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_hold uuid;
begin
  if not exists(select 1 from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null and access_level='admin' and scope='global') then
    raise exception 'GLOBAL_ADMIN_REQUIRED';
  end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found then raise exception 'ACCOUNT_DELETION_REQUEST_NOT_FOUND'; end if;
  if p_action='review' and r.status='requested' then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    insert into public.account_deletion_request_events(request_id,actor_id,event_type)
      values(p_request_id,p_actor_id,'review_started');
  elsif p_action='approve' and r.status='reviewing'
    and not exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    update public.account_deletion_requests set status='approved',updated_at=clock_timestamp() where id=p_request_id;
    insert into public.account_deletion_request_events(request_id,actor_id,event_type)
      values(p_request_id,p_actor_id,'approved');
  elsif p_action='hold' and r.status in ('requested','reviewing','approved') then
    if p_category not in ('financial_records','paid_orders','support_records','public_content','storage_reconciliation','transfer_journal','legal_dispute','security_audit','other')
      or p_basis not in ('statutory','contractual','operational','dispute','security','other')
      or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 or p_review_at is null then
      raise exception 'ACCOUNT_DELETION_HOLD_INVALID';
    end if;
    insert into public.account_deletion_retention_holds(request_id,category,basis,reason,review_at,hold_until,created_by)
      values(p_request_id,p_category,p_basis,btrim(p_reason),p_review_at,p_hold_until,p_actor_id) returning id into v_hold;
    update public.account_deletion_requests set status='on_hold',updated_at=clock_timestamp() where id=p_request_id;
    insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
      values(p_request_id,p_actor_id,'hold_added',jsonb_build_object('hold_id',v_hold,'category',p_category,'basis',p_basis));
  else
    raise exception 'ACCOUNT_DELETION_TRANSITION_INVALID';
  end if;
  return jsonb_build_object('request_id',p_request_id,'status',
    (select status from public.account_deletion_requests where id=p_request_id),'hold_id',v_hold);
end;
$$;

create or replace function public.release_account_deletion_retention_hold(
  p_actor_id uuid,p_hold_id uuid,p_release_reason text
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare h public.account_deletion_retention_holds; v_status text;
begin
  if not exists(select 1 from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null and access_level='admin' and scope='global') then
    raise exception 'GLOBAL_ADMIN_REQUIRED';
  end if;
  if p_release_reason is null or char_length(btrim(p_release_reason)) not between 3 and 500 then
    raise exception 'ACCOUNT_DELETION_RELEASE_REASON_INVALID';
  end if;
  select * into h from public.account_deletion_retention_holds where id=p_hold_id for update;
  if not found or h.released_at is not null then raise exception 'ACCOUNT_DELETION_HOLD_NOT_FOUND'; end if;
  update public.account_deletion_retention_holds set released_by=p_actor_id,released_at=clock_timestamp(),
    release_reason=btrim(p_release_reason) where id=p_hold_id;
  select status into v_status from public.account_deletion_requests where id=h.request_id for update;
  if v_status='on_hold' and not exists(select 1 from public.account_deletion_retention_holds
    where request_id=h.request_id and released_at is null) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=h.request_id;
  end if;
  insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
    values(h.request_id,p_actor_id,'hold_released',jsonb_build_object('hold_id',p_hold_id));
  return true;
end;
$$;

create or replace function public.start_account_deletion_processing(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $start$
declare r public.account_deletion_requests;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  update public.account_deletion_requests set status='processing',updated_at=clock_timestamp() where id=p_request_id;
  insert into public.account_deletion_request_events(request_id,event_type)
    values(p_request_id,'processing_started');
  return true;
end;
$start$;

create or replace function public.record_account_deletion_verification(
  p_request_id uuid,p_check_code text,p_result text,p_evidence_sha256 text
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_check_code not in ('auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved')
    or p_result not in ('pass','fail') or p_evidence_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'ACCOUNT_DELETION_VERIFICATION_INVALID';
  end if;
  if not exists(select 1 from public.account_deletion_requests where id=p_request_id and status in ('approved','processing','verification_failed')) then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  insert into public.account_deletion_verifications(request_id,check_code,result,evidence_sha256)
    values(p_request_id,p_check_code,p_result,p_evidence_sha256) returning id into v_id;
  if p_result='fail' then
    update public.account_deletion_requests set status='verification_failed',updated_at=clock_timestamp()
      where id=p_request_id;
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'verification_failed',jsonb_build_object('check_code',p_check_code));
  end if;
  return v_id;
end;
$$;

create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_code text; v_required text[] := array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from auth.users where id=r.user_id) then raise exception 'ACCOUNT_AUTH_IDENTITY_REMAINS'; end if;
  if exists(select 1 from public.profiles where id=r.user_id and
    (nullif(btrim(coalesce(full_name,'')),'') is not null or nullif(btrim(coalesce(email,'')),'') is not null
      or nullif(btrim(coalesce(phone,'')),'') is not null)) then raise exception 'ACCOUNT_PROFILE_PII_REMAINS'; end if;
  if exists(select 1 from public.memorials where user_id=r.user_id) then raise exception 'ACCOUNT_MEMORIAL_DATA_REMAINS'; end if;
  foreach v_code in array v_required loop
    if not exists(
      select 1 from public.account_deletion_verifications v
      where v.request_id=p_request_id and v.check_code=v_code and v.result='pass'
        and v.checked_at>clock_timestamp()-interval '24 hours'
        and not exists(select 1 from public.account_deletion_verifications newer
          where newer.request_id=v.request_id and newer.check_code=v.check_code and newer.checked_at>v.checked_at)
    ) then raise exception 'ACCOUNT_DELETION_VERIFICATION_INCOMPLETE'; end if;
  end loop;
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  insert into public.account_deletion_request_events(request_id,event_type)
    values(p_request_id,'completed');
  return true;
end;
$$;

revoke all on function public.create_account_deletion_request(uuid,text,text),
  public.withdraw_account_deletion_request(uuid,uuid),
  public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz),
  public.release_account_deletion_retention_hold(uuid,uuid,text),
  public.start_account_deletion_processing(uuid),
  public.record_account_deletion_verification(uuid,text,text,text),
  public.complete_account_deletion_request(uuid)
  from public,anon,authenticated;
grant execute on function public.create_account_deletion_request(uuid,text,text),
  public.withdraw_account_deletion_request(uuid,uuid),
  public.start_account_deletion_processing(uuid),
  public.record_account_deletion_verification(uuid,text,text,text),
  public.complete_account_deletion_request(uuid) to service_role;
grant execute on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz),
  public.release_account_deletion_retention_hold(uuid,uuid,text) to service_role;

comment on table public.account_deletion_requests is
  'Consent-based account erasure request ledger. A request is not deletion; completed requires fresh evidence and all retention holds released.';
comment on table public.account_deletion_request_events is
  'Append-only trace of account erasure request lifecycle; no cascading auth.users relationship.';
comment on table public.account_deletion_retention_holds is
  'Explicit legal/contractual/operational retention holds. No retention duration is invented; each hold requires review_at and a recorded release reason.';
comment on table public.account_deletion_verifications is
  'Append-only evidence receipts from the trusted deletion processor; completion requires all eight fresh checks to pass.';
