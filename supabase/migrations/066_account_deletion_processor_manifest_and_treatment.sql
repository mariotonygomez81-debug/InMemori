-- Hito 163: owner-scoped account erasure manifest, idempotent processor gates and retained journals.
-- Versioned migration for normal release/CI. No remote application is performed by this task.

-- Orders and support records retain an opaque profile subject after Auth identity removal.
alter table public.profiles drop constraint if exists profiles_id_fkey;
comment on column public.profiles.id is
  'Opaque subject key retained after PII erasure so legally/operationally retained orders and support records remain referentially valid.';

-- Audio cleanup tombstones must survive memorial deletion and continue reconciling late Storage writes.
alter table public.biography_ai_requests drop constraint if exists biography_ai_requests_user_id_fkey;
alter table public.biography_ai_requests drop constraint if exists biography_ai_requests_memorial_id_fkey;
alter table public.biography_ai_requests alter column user_id drop not null, alter column memorial_id drop not null;
alter table public.biography_ai_requests add constraint biography_ai_requests_user_id_fkey
  foreign key(user_id) references auth.users(id) on delete set null;
alter table public.biography_ai_requests add constraint biography_ai_requests_memorial_id_fkey
  foreign key(memorial_id) references public.memorials(id) on delete set null;

alter table public.photo_restoration_requests drop constraint if exists photo_restoration_requests_user_id_fkey;
alter table public.photo_restoration_requests drop constraint if exists photo_restoration_requests_memorial_id_fkey;
alter table public.photo_restoration_requests drop constraint if exists photo_restoration_requests_media_id_fkey;
alter table public.photo_restoration_requests alter column user_id drop not null,
  alter column memorial_id drop not null, alter column media_id drop not null;
alter table public.photo_restoration_requests add constraint photo_restoration_requests_user_id_fkey
  foreign key(user_id) references auth.users(id) on delete set null;
alter table public.photo_restoration_requests add constraint photo_restoration_requests_memorial_id_fkey
  foreign key(memorial_id) references public.memorials(id) on delete set null;
alter table public.photo_restoration_requests add constraint photo_restoration_requests_media_id_fkey
  foreign key(media_id) references public.media_items(id) on delete set null;

alter table public.memorial_publication_events drop constraint if exists memorial_publication_events_memorial_id_fkey;
alter table public.memorial_publication_events drop constraint if exists memorial_publication_events_owner_id_fkey;
alter table public.memorial_publication_events alter column owner_id drop not null;
alter table public.memorial_publication_events add constraint memorial_publication_events_owner_id_fkey
  foreign key(owner_id) references auth.users(id) on delete set null;

alter table public.memorial_family_link_events drop constraint if exists memorial_family_link_events_requester_memorial_id_fkey;
alter table public.memorial_family_link_events drop constraint if exists memorial_family_link_events_target_memorial_id_fkey;
alter table public.memorial_family_link_events drop constraint if exists memorial_family_link_events_actor_id_fkey;
alter table public.memorial_family_link_events alter column actor_id drop not null;
alter table public.memorial_family_link_events add constraint memorial_family_link_events_actor_id_fkey
  foreign key(actor_id) references auth.users(id) on delete set null;

alter table public.time_capsule_events drop constraint if exists time_capsule_events_memorial_id_fkey;
alter table public.time_capsule_events drop constraint if exists time_capsule_events_owner_id_fkey;
alter table public.time_capsule_events alter column owner_id drop not null;
alter table public.time_capsule_events add constraint time_capsule_events_owner_id_fkey
  foreign key(owner_id) references auth.users(id) on delete set null;

alter table public.condolence_events drop constraint if exists condolence_events_memorial_id_fkey;

alter table public.memorial_audio_tracks drop constraint if exists memorial_audio_tracks_memorial_id_fkey;
comment on column public.memorial_audio_tracks.memorial_id is
  'Historical opaque memorial UUID retained by the private audio cleanup tombstone; deliberately not an FK.';

-- Preserve audit rows while removing their link to the deleted Auth identity.
alter table public.admin_audit_events alter column actor_id drop not null;
alter table public.admin_audit_events drop constraint if exists admin_audit_events_actor_id_fkey;
alter table public.admin_audit_events add constraint admin_audit_events_actor_id_fkey
  foreign key (actor_id) references auth.users(id) on delete set null;

alter table public.account_deletion_request_events
  drop constraint if exists account_deletion_request_events_event_type_check;
alter table public.account_deletion_request_events
  add constraint account_deletion_request_events_event_type_check check (event_type in (
    'requested','review_started','hold_added','hold_released','approved',
    'processing_started','verification_failed','completed','withdrawn','manual_review_required'
  ));

create table public.account_deletion_processing_runs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.account_deletion_requests(id) on delete restrict,
  user_id uuid not null,
  status text not null default 'inventorying' check (status in (
    'inventorying','manifest_ready','storage_cleaned','data_treated','auth_removed',
    'verified','completed','blocked','failed'
  )),
  lease_token uuid not null,
  lease_expires_at timestamptz not null,
  manifest_sha256 text check (manifest_sha256 is null or manifest_sha256 ~ '^[0-9a-f]{64}$'),
  manifest_item_count integer not null default 0 check (manifest_item_count >= 0),
  started_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz
);
create index account_deletion_runs_status_idx
  on public.account_deletion_processing_runs(status,updated_at);

create table public.account_deletion_manifest_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.account_deletion_processing_runs(id) on delete restrict,
  item_key text not null check (item_key ~ '^[0-9a-f]{64}$'),
  item_kind text not null check (item_kind in ('database','storage')),
  resource_table text,
  resource_id text,
  bucket_id text,
  object_path text,
  disposition text not null default 'pending' check (disposition in (
    'pending','removed','treated','retained','failed','manual_review'
  )),
  reason_code text not null check (char_length(reason_code) between 1 and 80),
  evidence_sha256 text check (evidence_sha256 is null or evidence_sha256 ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  unique(run_id,item_key),
  check (
    (item_kind='database' and resource_table is not null and resource_id is not null and bucket_id is null and object_path is null)
    or
    (item_kind='storage' and resource_table is null and resource_id is null and bucket_id in (
      'memorial-uploads','memorial-public','memorial-preview-temp',
      'memorial-videos','memorial-plates','memorial-audio'
    ) and object_path is not null and char_length(object_path) between 1 and 1024)
  )
);
create index account_deletion_manifest_pending_idx
  on public.account_deletion_manifest_items(run_id,item_kind,disposition,created_at);

create table public.account_deletion_redactions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  resource_table text not null check (resource_table in (
    'profiles','orders','support_tickets','support_ticket_messages'
  )),
  resource_id text not null,
  column_name text not null,
  previous_sha256 text not null check (previous_sha256 ~ '^[0-9a-f]{64}$'),
  replacement_sha256 text not null check (replacement_sha256 ~ '^[0-9a-f]{64}$'),
  redacted_at timestamptz not null default clock_timestamp(),
  unique(request_id,resource_table,resource_id,column_name)
);

-- Snapshot only non-PII financial facts; never copy customer shipping data or payment payloads here.
create table public.account_deletion_financial_snapshots (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  order_id uuid not null,
  financial_sha256 text not null check (financial_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp(),
  unique(request_id,order_id)
);

alter table public.account_deletion_processing_runs enable row level security;
alter table public.account_deletion_manifest_items enable row level security;
alter table public.account_deletion_redactions enable row level security;
alter table public.account_deletion_financial_snapshots enable row level security;
revoke all on public.account_deletion_processing_runs,public.account_deletion_manifest_items,
  public.account_deletion_redactions,public.account_deletion_financial_snapshots
  from public,anon,authenticated,service_role;
grant select,insert on public.account_deletion_processing_runs to service_role;
grant select,insert on public.account_deletion_manifest_items to service_role;
grant select,insert on public.account_deletion_redactions to service_role;
grant select,insert on public.account_deletion_financial_snapshots to service_role;

create or replace function public.prevent_account_deletion_manifest_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  raise exception 'ACCOUNT_DELETION_EVIDENCE_IMMUTABLE';
end;
$$;
revoke all on function public.prevent_account_deletion_manifest_mutation() from public,anon,authenticated,service_role;
create trigger account_deletion_manifest_identity_guard
  before delete on public.account_deletion_manifest_items
  for each row execute function public.prevent_account_deletion_manifest_mutation();
create trigger account_deletion_redactions_immutable
  before update or delete on public.account_deletion_redactions
  for each row execute function public.prevent_account_deletion_manifest_mutation();
create trigger account_deletion_financial_snapshots_immutable
  before update or delete on public.account_deletion_financial_snapshots
  for each row execute function public.prevent_account_deletion_manifest_mutation();

create or replace function public.account_deletion_order_financial_fingerprint(p_order_id uuid)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare v_hash text;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select encode(digest(concat_ws('|',o.id::text,o.user_id::text,o.plan_id::text,o.status,
    o.amount_ars::text,o.commission_ars::text,coalesce(o.mp_payment_id,''),coalesce(o.mp_preference_id,''),
    o.created_at::text),'sha256'),'hex')
    into v_hash from public.orders o where o.id=p_order_id;
  return v_hash;
end;
$$;

create or replace function public.verify_account_deletion_financial_records(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user uuid; v_snapshot_count integer; v_order_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select user_id into v_user from public.account_deletion_requests where id=p_request_id;
  if not found then raise exception 'ACCOUNT_DELETION_REQUEST_NOT_FOUND'; end if;
  select count(*) into v_snapshot_count from public.account_deletion_financial_snapshots where request_id=p_request_id;
  select count(*) into v_order_count from public.orders where user_id=v_user;
  if v_snapshot_count<>v_order_count then return false; end if;
  if exists(
    select 1 from public.orders o
    left join public.account_deletion_financial_snapshots s
      on s.request_id=p_request_id and s.order_id=o.id
    where o.user_id=v_user and (s.order_id is null
      or s.financial_sha256 is distinct from public.account_deletion_order_financial_fingerprint(o.id))
  ) then return false; end if;
  return true;
end;
$$;

-- The support ledger stays append-only except for this exact, service-role-only redaction.
create or replace function public.prevent_support_message_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE'
    and current_setting('inmemori.account_deletion_redaction',true)='on'
    and new.id is not distinct from old.id
    and new.ticket_id is not distinct from old.ticket_id
    and new.sender_id is not distinct from old.sender_id
    and new.sender_role is not distinct from old.sender_role
    and new.created_at is not distinct from old.created_at
    and new.body='[contenido anonimizado por solicitud de eliminación]' then
    return new;
  end if;
  raise exception 'SUPPORT_MESSAGES_APPEND_ONLY';
end;
$$;

-- A support conversation remains auditable, but its customer-authored content is redacted.
create or replace function public.admin_review_account_deletion_request(
  p_actor_id uuid,p_request_id uuid,p_action text,p_reason text default null,
  p_category text default null,p_basis text default null,p_review_at timestamptz default null,
  p_hold_until timestamptz default null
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
  elsif p_action='hold' and r.status in ('requested','reviewing','approved','processing','verification_failed') then
    if p_category not in ('financial_records','paid_orders','support_records','public_content',
      'storage_reconciliation','transfer_journal','legal_dispute','security_audit','other')
      or p_basis not in ('statutory','contractual','operational','dispute','security','other')
      or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 or p_review_at is null then
      raise exception 'ACCOUNT_DELETION_HOLD_INVALID';
    end if;
    insert into public.account_deletion_retention_holds(request_id,category,basis,reason,review_at,hold_until,created_by)
      values(p_request_id,p_category,p_basis,btrim(p_reason),p_review_at,p_hold_until,p_actor_id)
      returning id into v_hold;
    update public.account_deletion_requests set status='on_hold',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
      values(p_request_id,p_actor_id,'hold_added',jsonb_build_object('hold_id',v_hold,'category',p_category,'basis',p_basis));
  else
    raise exception 'ACCOUNT_DELETION_TRANSITION_INVALID';
  end if;
  return jsonb_build_object('request_id',p_request_id,
    'status',(select status from public.account_deletion_requests where id=p_request_id),'hold_id',v_hold);
end;
$$;
revoke all on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz)
  from public,anon,authenticated;
grant execute on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz)
  to service_role;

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
  if not exists(select 1 from public.account_deletion_requests
    where id=p_request_id and status in ('approved','processing','verification_failed')) then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  insert into public.account_deletion_verifications(request_id,check_code,result,evidence_sha256)
    values(p_request_id,p_check_code,p_result,p_evidence_sha256) returning id into v_id;
  if p_result='fail' then
    update public.account_deletion_requests set status='verification_failed',updated_at=clock_timestamp()
      where id=p_request_id;
    update public.account_deletion_processing_runs
      set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'verification_failed',jsonb_build_object('check_code',p_check_code));
  end if;
  return v_id;
end;
$$;
revoke all on function public.record_account_deletion_verification(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.record_account_deletion_verification(uuid,text,text,text) to service_role;

create or replace function public.lock_account_deletion_run_for_processing(p_run_id uuid,p_lease_token uuid)
returns public.account_deletion_processing_runs
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_request_id uuid; r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select request_id into v_request_id from public.account_deletion_processing_runs where id=p_run_id;
  if not found then raise exception 'ACCOUNT_DELETION_RUN_NOT_FOUND'; end if;
  -- Lock order is always request first, then run, so manual review can fence a live lease.
  perform 1 from public.account_deletion_requests where id=v_request_id and status='processing' for update;
  if not found then raise exception 'ACCOUNT_DELETION_REQUEST_NOT_PROCESSING'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status in ('completed','blocked','failed') then
    raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=v_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  return r;
end;
$$;
revoke all on function public.lock_account_deletion_run_for_processing(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lock_account_deletion_run_for_processing(uuid,uuid) to service_role;
create or replace function public.begin_account_deletion_run(p_request_id uuid,p_lease_token uuid)
returns table(run_id uuid,user_id uuid,status text,manifest_item_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs;
  v_upload_inflight boolean:=false;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_request_id is null or p_lease_token is null then raise exception 'ACCOUNT_DELETION_RUN_INPUT_INVALID'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if not exists(select 1 from public.profiles where id=r.user_id and role='user') then
    raise exception 'ACCOUNT_DELETION_PROFILE_NOT_ELIGIBLE';
  end if;
  if exists(select 1 from public.admin_access_grants where user_id=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','admin_grant_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.partner_commission_settlements where created_by=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','partner_settlement_audit_actor_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if to_regclass('public.partner_accounts') is not null then
    execute 'select exists(select 1 from public.partner_accounts where user_id=$1 and active=true)'
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then
      update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
      update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
        where request_id=p_request_id and status not in ('completed','verified');
      insert into public.account_deletion_request_events(request_id,event_type,details)
        values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','active_partner_relationship_requires_manual_review'));
      return query select null::uuid,r.user_id,'manual_review_required'::text,0;
      return;
    end if;
  elsif exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='profiles' and column_name='partner_code') then
    execute $sql$select exists(select 1 from public.profiles where id=$1 and nullif(btrim(partner_code),'') is not null)$sql$
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then
      update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
      update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
        where request_id=p_request_id and status not in ('completed','verified');
      insert into public.account_deletion_request_events(request_id,event_type,details)
        values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','legacy_partner_relationship_requires_manual_review'));
      return query select null::uuid,r.user_id,'manual_review_required'::text,0;
      return;
    end if;
  end if;
  if exists(select 1 from public.memorial_qr_plates q join public.memorials m on m.id=q.memorial_id
    where m.user_id=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','qr_plate_fulfillment_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.memorial_publication_reservations pr
    join public.memorials m on m.id=pr.memorial_id
    where m.user_id=r.user_id and pr.expires_at>clock_timestamp()) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','publication_reservation_active'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.photo_restoration_requests where user_id=r.user_id and status='processing') then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','photo_restoration_in_flight'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if found then
    if v_run.status='completed' then
      return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count;
      return;
    end if;
    if v_run.lease_expires_at>clock_timestamp() and v_run.lease_token<>p_lease_token then
      raise exception 'ACCOUNT_DELETION_RUN_LEASE_HELD';
    end if;
    update public.account_deletion_processing_runs
      set lease_token=p_lease_token,lease_expires_at=clock_timestamp()+interval '30 minutes',
        updated_at=clock_timestamp(),
        status=case when status in ('blocked','failed') then case when exists(select 1 from auth.users where id=r.user_id) then 'inventorying' else 'auth_removed' end else status end
      where id=v_run.id returning * into v_run;
  else
    insert into public.account_deletion_processing_runs(request_id,user_id,lease_token,lease_expires_at)
      values(p_request_id,r.user_id,p_lease_token,clock_timestamp()+interval '30 minutes')
      returning * into v_run;
  end if;
  update public.account_deletion_requests set status='processing',updated_at=clock_timestamp() where id=p_request_id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'processing_started',jsonb_build_object('run_id',v_run.id));
  return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count;
end;
$$;

create or replace function public.renew_account_deletion_run_lease(
  p_run_id uuid,p_lease_token uuid,p_lease_seconds integer default 900
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 1800 then
    raise exception 'ACCOUNT_DELETION_LEASE_DURATION_INVALID';
  end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  update public.account_deletion_processing_runs
    set lease_expires_at=clock_timestamp()+make_interval(secs=>p_lease_seconds),updated_at=clock_timestamp()
    where id=r.id and lease_token=p_lease_token;
  return found;
end;
$$;

create or replace function public.account_deletion_partner_accounts_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.partner_accounts') is not null;
end;
$$;

create or replace function public.account_deletion_render_upload_intents_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.render_storage_upload_intents') is not null;
end;
$$;

create or replace function public.register_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_item_kind text,
  p_resource_table text default null,p_resource_id text default null,
  p_bucket_id text default null,p_object_path text default null,p_reason_code text default 'owner_linked'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('inventorying','manifest_ready') then
    raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}$'
    or p_item_kind not in ('database','storage')
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_ITEM_INVALID';
  end if;
  insert into public.account_deletion_manifest_items(
    run_id,item_key,item_kind,resource_table,resource_id,bucket_id,object_path,reason_code
  ) values(p_run_id,p_item_key,p_item_kind,p_resource_table,p_resource_id,p_bucket_id,p_object_path,p_reason_code)
  on conflict(run_id,item_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.account_deletion_manifest_items where run_id=p_run_id and item_key=p_item_key;
  end if;
  return v_id;
end;
$$;

create or replace function public.set_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_disposition text,
  p_evidence_sha256 text,p_reason_code text
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if p_disposition not in ('removed','treated','retained','failed','manual_review')
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[0-9a-f]{64}$'
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID';
  end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,
      reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified','blocked');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status<>'inventorying' or p_manifest_sha256 is null
    or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds h
    where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select count(*) into v_count from public.account_deletion_manifest_items where run_id=p_run_id;
  if v_count<>p_item_count then raise exception 'ACCOUNT_DELETION_MANIFEST_COUNT_MISMATCH'; end if;
  update public.account_deletion_processing_runs set status='manifest_ready',
    manifest_sha256=p_manifest_sha256,manifest_item_count=v_count,updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.mark_account_deletion_storage_cleaned(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status<>'manifest_ready' then return false; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds h
    where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and item_kind='storage' and disposition<>'removed') then
    raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN';
  end if;
  update public.account_deletion_processing_runs set status='storage_cleaned',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  r public.account_deletion_processing_runs;
  v_audio record;
  v_memorial_ids uuid[];
  v_draft_ids uuid[];
  v_upload_inflight boolean:=false;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and item_kind='storage' and disposition<>'removed') then
    raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN';
  end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if to_regclass('public.render_storage_upload_intents') is not null then
    execute 'select exists(select 1 from public.render_storage_upload_intents i
      join public.render_jobs j on j.id=i.job_id
      join public.memorials m on m.id=j.memorial_id
      where m.user_id=$1 and i.status in (''pending'',''verified''))'
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT'; end if;
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then
    raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i
      where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then
    raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS';
  end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids
    from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  insert into public.account_deletion_financial_snapshots(request_id,order_id,financial_sha256)
  select r.request_id,o.id,public.account_deletion_order_financial_fingerprint(o.id)
    from public.orders o where o.user_id=r.user_id
  on conflict(request_id,order_id) do nothing;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),
    encode(digest('[solicitud anonimizada]','sha256'),'hex')
  from public.support_tickets t where t.user_id=r.user_id and t.subject<>'[solicitud anonimizada]'
  on conflict do nothing;
  update public.support_tickets set subject='[solicitud anonimizada]' where user_id=r.user_id;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_ticket_messages',msg.id::text,'body',
    encode(digest(msg.body,'sha256'),'hex'),encode(digest(v_redaction_constant,'sha256'),'hex')
  from public.support_ticket_messages msg join public.support_tickets t on t.id=msg.ticket_id
  where t.user_id=r.user_id and msg.body<>v_redaction_constant
  on conflict do nothing;
  perform set_config('inmemori.account_deletion_redaction','on',true);
  update public.support_ticket_messages msg set body=v_redaction_constant
    from public.support_tickets t where t.id=msg.ticket_id and t.user_id=r.user_id
      and msg.body<>v_redaction_constant;
  perform set_config('inmemori.account_deletion_redaction','off',true);

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'orders',o.id::text,'shipping_data',
    encode(digest(coalesce(o.shipping_data::text,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.shipping_data is not null
  on conflict do nothing;
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'orders',o.id::text,'tracking_code',
    encode(digest(coalesce(o.tracking_code,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_code is not null
  union all
  select r.request_id,'orders',o.id::text,'tracking_carrier',
    encode(digest(coalesce(o.tracking_carrier,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_carrier is not null
  union all
  select r.request_id,'orders',o.id::text,'tracking_url',
    encode(digest(coalesce(o.tracking_url,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_url is not null
  on conflict do nothing;
  update public.orders set shipping_data=null,tracking_code=null,tracking_carrier=null,tracking_url=null
    where user_id=r.user_id;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'profiles',p.id::text,'pii',
    encode(digest(concat_ws('|',coalesce(p.full_name,''),coalesce(p.email,''),coalesce(p.phone,'')),'sha256'),'hex'),
    encode(digest('||||','sha256'),'hex')
  from public.profiles p where p.id=r.user_id
    and (p.full_name is not null or p.email is not null or p.phone is not null)
  on conflict do nothing;
  update public.profiles set full_name=null,email=null,phone=null where id=r.user_id;

  -- Preserve consent/moderation journals while severing identity links.
  update public.biography_ai_requests set user_id=null,memorial_id=null where user_id=r.user_id;
  update public.photo_restoration_requests set user_id=null,memorial_id=null,media_id=null where user_id=r.user_id;
  update public.memorial_publication_events set owner_id=null where owner_id=r.user_id;
  update public.memorial_family_link_events set actor_id=null where actor_id=r.user_id;
  update public.time_capsule_events set owner_id=null where owner_id=r.user_id;
  update public.condolence_events set actor_id=null where actor_id=r.user_id;

  -- Keep the original audio path in its immutable cleanup queue for late-write reconciliation.
  for v_audio in select id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    update public.memorial_audio_tracks set is_selected=false,status='deleting',
      deleting_at=coalesce(deleting_at,clock_timestamp())
      where id=v_audio.id and status in ('ready','deleting');
    perform public.enqueue_memorial_audio_cleanup(v_audio.id);
  end loop;

  -- Queue rows are operational, not immutable journals; Storage was already confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  if cardinality(v_draft_ids)>0 then
    delete from public.preview_draft_photos where draft_id=any(v_draft_ids);
    delete from public.preview_drafts where id=any(v_draft_ids);
  end if;
  if cardinality(v_memorial_ids)>0 then
    delete from public.memorial_qr_plates where memorial_id=any(v_memorial_ids);
    delete from public.memorials where id=any(v_memorial_ids) and user_id=r.user_id;
  end if;

  update public.account_deletion_manifest_items set disposition='treated',updated_at=clock_timestamp()
    where run_id=p_run_id and item_kind='database' and disposition='pending';
  update public.account_deletion_processing_runs set status='data_treated',updated_at=clock_timestamp()
    where id=p_run_id;
  return jsonb_build_object('user_id',r.user_id,'memorials_removed',cardinality(v_memorial_ids),
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,
    'support_retained_redacted',true,'audio_cleanup_journals_preserved',true);
end;
$$;

create or replace function public.register_account_deletion_late_storage_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_bucket_id text,p_object_path text,
  p_reason_code text default 'late_owner_scoped_object'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('data_treated','auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_STAGE_INVALID';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}$'
    or p_bucket_id not in ('memorial-uploads','memorial-public','memorial-preview-temp',
      'memorial-videos','memorial-plates','memorial-audio')
    or p_object_path is null or char_length(p_object_path) not between 1 and 1024
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_ITEM_INVALID';
  end if;
  insert into public.account_deletion_manifest_items(
    run_id,item_key,item_kind,bucket_id,object_path,reason_code
  ) values(p_run_id,p_item_key,'storage',p_bucket_id,p_object_path,p_reason_code)
  on conflict(run_id,item_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.account_deletion_manifest_items where run_id=p_run_id and item_key=p_item_key;
  else
    update public.account_deletion_processing_runs
      set manifest_item_count=(select count(*) from public.account_deletion_manifest_items where run_id=p_run_id),
        manifest_sha256=encode(digest(coalesce(manifest_sha256,'')||p_item_key,'sha256'),'hex'),
        status=case when status='verified' then 'auth_removed' else status end,
        updated_at=clock_timestamp()
      where id=p_run_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('data_treated','auth_removed') then return false; end if;
  if exists(select 1 from auth.users where id=r.user_id) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array[
    'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'
  ];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED';
  end if;
  foreach v_code in array v_required loop
    if not exists(select 1 from public.account_deletion_verifications v
      where v.request_id=r.request_id and v.check_code=v_code and v.result='pass'
        and v.checked_at>clock_timestamp()-interval '24 hours'
        and not exists(select 1 from public.account_deletion_verifications newer
          where newer.request_id=v.request_id and newer.check_code=v.check_code and newer.checked_at>v.checked_at)) then
      raise exception 'ACCOUNT_DELETION_VERIFICATION_INCOMPLETE';
    end if;
  end loop;
  if exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.profiles where id=r.user_id
      and full_name is null and email is null and phone is null)
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or not public.verify_account_deletion_financial_records(r.request_id) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array[
    'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'
  ];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.profiles where id=r.user_id
      and full_name is null and email is null and phone is null)
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or not public.verify_account_deletion_financial_records(p_request_id) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  foreach v_code in array v_required loop
    if not exists(select 1 from public.account_deletion_verifications v
      where v.request_id=p_request_id and v.check_code=v_code and v.result='pass'
        and v.checked_at>clock_timestamp()-interval '24 hours'
        and not exists(select 1 from public.account_deletion_verifications newer
          where newer.request_id=v.request_id and newer.check_code=v.check_code and newer.checked_at>v.checked_at)) then
      raise exception 'ACCOUNT_DELETION_VERIFICATION_INCOMPLETE';
    end if;
  end loop;
  update public.account_deletion_requests
    set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs
    set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.account_deletion_order_financial_fingerprint(uuid),
  public.verify_account_deletion_financial_records(uuid) from public,anon,authenticated;
grant execute on function public.account_deletion_order_financial_fingerprint(uuid),
  public.verify_account_deletion_financial_records(uuid) to service_role;
revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.account_deletion_render_upload_intents_available(),
  public.account_deletion_partner_accounts_available(),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.register_account_deletion_late_storage_item(uuid,uuid,text,text,text,text),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.account_deletion_render_upload_intents_available(),
  public.account_deletion_partner_accounts_available(),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.register_account_deletion_late_storage_item(uuid,uuid,text,text,text,text),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable owner-scoped erasure run. Completion requires a sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record/per-object erasure manifest; object paths and identifiers are never exposed to browser clients.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving PII redaction without retaining pre-redaction values.';
comment on table public.account_deletion_financial_snapshots is
  'Append-only hashes of retained order facts, allowing verification that financial records were not altered.';
 then
    raise exception 'ACCOUNT_DELETION_VERIFICATION_INVALID';
  end if;
  if not exists(select 1 from public.account_deletion_requests
    where id=p_request_id and status in ('approved','processing','verification_failed')) then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  insert into public.account_deletion_verifications(request_id,check_code,result,evidence_sha256)
    values(p_request_id,p_check_code,p_result,p_evidence_sha256) returning id into v_id;
  if p_result='fail' then
    update public.account_deletion_requests set status='verification_failed',updated_at=clock_timestamp()
      where id=p_request_id;
    update public.account_deletion_processing_runs
      set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'verification_failed',jsonb_build_object('check_code',p_check_code));
  end if;
  return v_id;
end;
$$;
revoke all on function public.record_account_deletion_verification(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.record_account_deletion_verification(uuid,text,text,text) to service_role;

create or replace function public.lock_account_deletion_run_for_processing(p_run_id uuid,p_lease_token uuid)
returns public.account_deletion_processing_runs
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_request_id uuid; r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select request_id into v_request_id from public.account_deletion_processing_runs where id=p_run_id;
  if not found then raise exception 'ACCOUNT_DELETION_RUN_NOT_FOUND'; end if;
  -- Lock order is always request first, then run, so manual review can fence a live lease.
  perform 1 from public.account_deletion_requests where id=v_request_id and status='processing' for update;
  if not found then raise exception 'ACCOUNT_DELETION_REQUEST_NOT_PROCESSING'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status in ('completed','blocked','failed') then
    raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=v_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  return r;
end;
$$;
revoke all on function public.lock_account_deletion_run_for_processing(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lock_account_deletion_run_for_processing(uuid,uuid) to service_role;

create or replace function public.begin_account_deletion_run(p_request_id uuid,p_lease_token uuid)
returns table(run_id uuid,user_id uuid,status text,manifest_item_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs;
  v_upload_inflight boolean:=false;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_request_id is null or p_lease_token is null then raise exception 'ACCOUNT_DELETION_RUN_INPUT_INVALID'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if not exists(select 1 from public.profiles where id=r.user_id and role='user') then
    raise exception 'ACCOUNT_DELETION_PROFILE_NOT_ELIGIBLE';
  end if;
  if exists(select 1 from public.admin_access_grants where user_id=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','admin_grant_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.partner_commission_settlements where created_by=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','partner_settlement_audit_actor_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if to_regclass('public.partner_accounts') is not null then
    execute 'select exists(select 1 from public.partner_accounts where user_id=$1 and active=true)'
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then
      update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
      update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
        where request_id=p_request_id and status not in ('completed','verified');
      insert into public.account_deletion_request_events(request_id,event_type,details)
        values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','active_partner_relationship_requires_manual_review'));
      return query select null::uuid,r.user_id,'manual_review_required'::text,0;
      return;
    end if;
  elsif exists(select 1 from information_schema.columns
    where table_schema='public' and table_name='profiles' and column_name='partner_code') then
    execute $sql$select exists(select 1 from public.profiles where id=$1 and nullif(btrim(partner_code),'') is not null)$sql$
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then
      update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
      update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
        where request_id=p_request_id and status not in ('completed','verified');
      insert into public.account_deletion_request_events(request_id,event_type,details)
        values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','legacy_partner_relationship_requires_manual_review'));
      return query select null::uuid,r.user_id,'manual_review_required'::text,0;
      return;
    end if;
  end if;
  if exists(select 1 from public.memorial_qr_plates q join public.memorials m on m.id=q.memorial_id
    where m.user_id=r.user_id) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','qr_plate_fulfillment_requires_manual_review'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.memorial_publication_reservations pr
    join public.memorials m on m.id=pr.memorial_id
    where m.user_id=r.user_id and pr.expires_at>clock_timestamp()) then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','publication_reservation_active'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  if exists(select 1 from public.photo_restoration_requests where user_id=r.user_id and status='processing') then
    update public.account_deletion_requests set status='reviewing',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,event_type,details)
      values(p_request_id,'manual_review_required',jsonb_build_object('reason_code','photo_restoration_in_flight'));
    return query select null::uuid,r.user_id,'manual_review_required'::text,0;
    return;
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if found then
    if v_run.status='completed' then
      return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count;
      return;
    end if;
    if v_run.lease_expires_at>clock_timestamp() and v_run.lease_token<>p_lease_token then
      raise exception 'ACCOUNT_DELETION_RUN_LEASE_HELD';
    end if;
    update public.account_deletion_processing_runs
      set lease_token=p_lease_token,lease_expires_at=clock_timestamp()+interval '30 minutes',
        updated_at=clock_timestamp(),
        status=case when status in ('blocked','failed') then case when exists(select 1 from auth.users where id=r.user_id) then 'inventorying' else 'auth_removed' end else status end
      where id=v_run.id returning * into v_run;
  else
    insert into public.account_deletion_processing_runs(request_id,user_id,lease_token,lease_expires_at)
      values(p_request_id,r.user_id,p_lease_token,clock_timestamp()+interval '30 minutes')
      returning * into v_run;
  end if;
  update public.account_deletion_requests set status='processing',updated_at=clock_timestamp() where id=p_request_id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'processing_started',jsonb_build_object('run_id',v_run.id));
  return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count;
end;
$$;

create or replace function public.renew_account_deletion_run_lease(
  p_run_id uuid,p_lease_token uuid,p_lease_seconds integer default 900
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 1800 then
    raise exception 'ACCOUNT_DELETION_LEASE_DURATION_INVALID';
  end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  update public.account_deletion_processing_runs
    set lease_expires_at=clock_timestamp()+make_interval(secs=>p_lease_seconds),updated_at=clock_timestamp()
    where id=r.id and lease_token=p_lease_token;
  return found;
end;
$$;

create or replace function public.account_deletion_partner_accounts_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.partner_accounts') is not null;
end;
$$;

create or replace function public.account_deletion_render_upload_intents_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.render_storage_upload_intents') is not null;
end;
$$;

create or replace function public.register_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_item_kind text,
  p_resource_table text default null,p_resource_id text default null,
  p_bucket_id text default null,p_object_path text default null,p_reason_code text default 'owner_linked'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('inventorying','manifest_ready') then
    raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}$'
    or p_item_kind not in ('database','storage')
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_ITEM_INVALID';
  end if;
  insert into public.account_deletion_manifest_items(
    run_id,item_key,item_kind,resource_table,resource_id,bucket_id,object_path,reason_code
  ) values(p_run_id,p_item_key,p_item_kind,p_resource_table,p_resource_id,p_bucket_id,p_object_path,p_reason_code)
  on conflict(run_id,item_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.account_deletion_manifest_items where run_id=p_run_id and item_key=p_item_key;
  end if;
  return v_id;
end;
$$;

create or replace function public.set_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_disposition text,
  p_evidence_sha256 text,p_reason_code text
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if p_disposition not in ('removed','treated','retained','failed','manual_review')
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[0-9a-f]{64}$'
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID';
  end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,
      reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified','blocked');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status<>'inventorying' or p_manifest_sha256 is null
    or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds h
    where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select count(*) into v_count from public.account_deletion_manifest_items where run_id=p_run_id;
  if v_count<>p_item_count then raise exception 'ACCOUNT_DELETION_MANIFEST_COUNT_MISMATCH'; end if;
  update public.account_deletion_processing_runs set status='manifest_ready',
    manifest_sha256=p_manifest_sha256,manifest_item_count=v_count,updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.mark_account_deletion_storage_cleaned(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status<>'manifest_ready' then return false; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds h
    where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and item_kind='storage' and disposition<>'removed') then
    raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN';
  end if;
  update public.account_deletion_processing_runs set status='storage_cleaned',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  r public.account_deletion_processing_runs;
  v_audio record;
  v_memorial_ids uuid[];
  v_draft_ids uuid[];
  v_upload_inflight boolean:=false;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and item_kind='storage' and disposition<>'removed') then
    raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN';
  end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if to_regclass('public.render_storage_upload_intents') is not null then
    execute 'select exists(select 1 from public.render_storage_upload_intents i
      join public.render_jobs j on j.id=i.job_id
      join public.memorials m on m.id=j.memorial_id
      where m.user_id=$1 and i.status in (''pending'',''verified''))'
      into v_upload_inflight using r.user_id;
    if v_upload_inflight then raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT'; end if;
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then
    raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i
      where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then
    raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS';
  end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids
    from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  insert into public.account_deletion_financial_snapshots(request_id,order_id,financial_sha256)
  select r.request_id,o.id,public.account_deletion_order_financial_fingerprint(o.id)
    from public.orders o where o.user_id=r.user_id
  on conflict(request_id,order_id) do nothing;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),
    encode(digest('[solicitud anonimizada]','sha256'),'hex')
  from public.support_tickets t where t.user_id=r.user_id and t.subject<>'[solicitud anonimizada]'
  on conflict do nothing;
  update public.support_tickets set subject='[solicitud anonimizada]' where user_id=r.user_id;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_ticket_messages',msg.id::text,'body',
    encode(digest(msg.body,'sha256'),'hex'),encode(digest(v_redaction_constant,'sha256'),'hex')
  from public.support_ticket_messages msg join public.support_tickets t on t.id=msg.ticket_id
  where t.user_id=r.user_id and msg.body<>v_redaction_constant
  on conflict do nothing;
  perform set_config('inmemori.account_deletion_redaction','on',true);
  update public.support_ticket_messages msg set body=v_redaction_constant
    from public.support_tickets t where t.id=msg.ticket_id and t.user_id=r.user_id
      and msg.body<>v_redaction_constant;
  perform set_config('inmemori.account_deletion_redaction','off',true);

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'orders',o.id::text,'shipping_data',
    encode(digest(coalesce(o.shipping_data::text,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.shipping_data is not null
  on conflict do nothing;
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'orders',o.id::text,'tracking_code',
    encode(digest(coalesce(o.tracking_code,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_code is not null
  union all
  select r.request_id,'orders',o.id::text,'tracking_carrier',
    encode(digest(coalesce(o.tracking_carrier,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_carrier is not null
  union all
  select r.request_id,'orders',o.id::text,'tracking_url',
    encode(digest(coalesce(o.tracking_url,''),'sha256'),'hex'),encode(digest('null','sha256'),'hex')
  from public.orders o where o.user_id=r.user_id and o.tracking_url is not null
  on conflict do nothing;
  update public.orders set shipping_data=null,tracking_code=null,tracking_carrier=null,tracking_url=null
    where user_id=r.user_id;

  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'profiles',p.id::text,'pii',
    encode(digest(concat_ws('|',coalesce(p.full_name,''),coalesce(p.email,''),coalesce(p.phone,'')),'sha256'),'hex'),
    encode(digest('||||','sha256'),'hex')
  from public.profiles p where p.id=r.user_id
    and (p.full_name is not null or p.email is not null or p.phone is not null)
  on conflict do nothing;
  update public.profiles set full_name=null,email=null,phone=null where id=r.user_id;

  -- Preserve consent/moderation journals while severing identity links.
  update public.biography_ai_requests set user_id=null,memorial_id=null where user_id=r.user_id;
  update public.photo_restoration_requests set user_id=null,memorial_id=null,media_id=null where user_id=r.user_id;
  update public.memorial_publication_events set owner_id=null where owner_id=r.user_id;
  update public.memorial_family_link_events set actor_id=null where actor_id=r.user_id;
  update public.time_capsule_events set owner_id=null where owner_id=r.user_id;
  update public.condolence_events set actor_id=null where actor_id=r.user_id;

  -- Keep the original audio path in its immutable cleanup queue for late-write reconciliation.
  for v_audio in select id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    update public.memorial_audio_tracks set is_selected=false,status='deleting',
      deleting_at=coalesce(deleting_at,clock_timestamp())
      where id=v_audio.id and status in ('ready','deleting');
    perform public.enqueue_memorial_audio_cleanup(v_audio.id);
  end loop;

  -- Queue rows are operational, not immutable journals; Storage was already confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  if cardinality(v_draft_ids)>0 then
    delete from public.preview_draft_photos where draft_id=any(v_draft_ids);
    delete from public.preview_drafts where id=any(v_draft_ids);
  end if;
  if cardinality(v_memorial_ids)>0 then
    delete from public.memorial_qr_plates where memorial_id=any(v_memorial_ids);
    delete from public.memorials where id=any(v_memorial_ids) and user_id=r.user_id;
  end if;

  update public.account_deletion_manifest_items set disposition='treated',updated_at=clock_timestamp()
    where run_id=p_run_id and item_kind='database' and disposition='pending';
  update public.account_deletion_processing_runs set status='data_treated',updated_at=clock_timestamp()
    where id=p_run_id;
  return jsonb_build_object('user_id',r.user_id,'memorials_removed',cardinality(v_memorial_ids),
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,
    'support_retained_redacted',true,'audio_cleanup_journals_preserved',true);
end;
$$;

create or replace function public.register_account_deletion_late_storage_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_bucket_id text,p_object_path text,
  p_reason_code text default 'late_owner_scoped_object'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('data_treated','auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_STAGE_INVALID';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}$'
    or p_bucket_id not in ('memorial-uploads','memorial-public','memorial-preview-temp',
      'memorial-videos','memorial-plates','memorial-audio')
    or p_object_path is null or char_length(p_object_path) not between 1 and 1024
    or p_reason_code is null or char_length(p_reason_code) not between 1 and 80 then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_ITEM_INVALID';
  end if;
  insert into public.account_deletion_manifest_items(
    run_id,item_key,item_kind,bucket_id,object_path,reason_code
  ) values(p_run_id,p_item_key,'storage',p_bucket_id,p_object_path,p_reason_code)
  on conflict(run_id,item_key) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.account_deletion_manifest_items where run_id=p_run_id and item_key=p_item_key;
  else
    update public.account_deletion_processing_runs
      set manifest_item_count=(select count(*) from public.account_deletion_manifest_items where run_id=p_run_id),
        manifest_sha256=encode(digest(coalesce(manifest_sha256,'')||p_item_key,'sha256'),'hex'),
        status=case when status='verified' then 'auth_removed' else status end,
        updated_at=clock_timestamp()
      where id=p_run_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('data_treated','auth_removed') then return false; end if;
  if exists(select 1 from auth.users where id=r.user_id) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array[
    'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'
  ];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status not in ('auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items
    where run_id=p_run_id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED';
  end if;
  foreach v_code in array v_required loop
    if not exists(select 1 from public.account_deletion_verifications v
      where v.request_id=r.request_id and v.check_code=v_code and v.result='pass'
        and v.checked_at>clock_timestamp()-interval '24 hours'
        and not exists(select 1 from public.account_deletion_verifications newer
          where newer.request_id=v.request_id and newer.check_code=v.check_code and newer.checked_at>v.checked_at)) then
      raise exception 'ACCOUNT_DELETION_VERIFICATION_INCOMPLETE';
    end if;
  end loop;
  if exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.profiles where id=r.user_id
      and full_name is null and email is null and phone is null)
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or not public.verify_account_deletion_financial_records(r.request_id) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array[
    'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'
  ];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds
    where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.profiles where id=r.user_id
      and full_name is null and email is null and phone is null)
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or not public.verify_account_deletion_financial_records(p_request_id) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  foreach v_code in array v_required loop
    if not exists(select 1 from public.account_deletion_verifications v
      where v.request_id=p_request_id and v.check_code=v_code and v.result='pass'
        and v.checked_at>clock_timestamp()-interval '24 hours'
        and not exists(select 1 from public.account_deletion_verifications newer
          where newer.request_id=v.request_id and newer.check_code=v.check_code and newer.checked_at>v.checked_at)) then
      raise exception 'ACCOUNT_DELETION_VERIFICATION_INCOMPLETE';
    end if;
  end loop;
  update public.account_deletion_requests
    set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs
    set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.account_deletion_order_financial_fingerprint(uuid),
  public.verify_account_deletion_financial_records(uuid) from public,anon,authenticated;
grant execute on function public.account_deletion_order_financial_fingerprint(uuid),
  public.verify_account_deletion_financial_records(uuid) to service_role;
revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.account_deletion_render_upload_intents_available(),
  public.account_deletion_partner_accounts_available(),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.register_account_deletion_late_storage_item(uuid,uuid,text,text,text,text),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.account_deletion_render_upload_intents_available(),
  public.account_deletion_partner_accounts_available(),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.register_account_deletion_late_storage_item(uuid,uuid,text,text,text,text),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable owner-scoped erasure run. Completion requires a sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record/per-object erasure manifest; object paths and identifiers are never exposed to browser clients.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving PII redaction without retaining pre-redaction values.';
comment on table public.account_deletion_financial_snapshots is
  'Append-only hashes of retained order facts, allowing verification that financial records were not altered.';
