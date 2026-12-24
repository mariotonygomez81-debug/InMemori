-- Hito 163: owner-scoped account erasure manifest, idempotent processor gates and retained journals.
-- Versioned for disposable CI only. Never apply to remote Supabase from this task.

-- Retained financial/support rows must survive Auth deletion without retaining an Auth identity.
alter table public.profiles drop constraint if exists profiles_id_fkey;
comment on column public.profiles.id is
  'Opaque account subject identifier. May outlive auth.users to preserve paid orders and support records after PII erasure.';

-- Audio cleanup tombstones are durable and must survive memorial deletion.
alter table public.memorial_audio_tracks drop constraint if exists memorial_audio_tracks_memorial_id_fkey;
comment on column public.memorial_audio_tracks.memorial_id is
  'Historical memorial UUID retained in the private audio cleanup tombstone; deliberately not an FK.';

-- Keep administrative audit events, but unlink the deleted Auth identity.
alter table public.admin_audit_events alter column actor_id drop not null;
alter table public.admin_audit_events drop constraint if exists admin_audit_events_actor_id_fkey;
alter table public.admin_audit_events add constraint admin_audit_events_actor_id_fkey
  foreign key (actor_id) references auth.users(id) on delete set null;

create table public.account_deletion_processing_runs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.account_deletion_requests(id) on delete restrict,
  user_id uuid not null,
  status text not null default 'inventorying' check (status in (
    'inventorying','manifest_ready','storage_cleaned','data_treated','auth_removed','verified','completed','blocked','failed'
  )),
  lease_token uuid not null,
  lease_expires_at timestamptz not null,
  manifest_sha256 text check (manifest_sha256 is null or manifest_sha256 ~ '^[0-9a-f]{64}$'),
  manifest_item_count integer not null default 0 check (manifest_item_count >= 0),
  started_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz
);
create index account_deletion_runs_status_idx on public.account_deletion_processing_runs(status,updated_at);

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
      'memorial-uploads','memorial-public','memorial-preview-temp','memorial-videos','memorial-plates','memorial-audio'
    ) and object_path is not null)
  )
);
create index account_deletion_manifest_pending_idx
  on public.account_deletion_manifest_items(run_id,item_kind,disposition,created_at);

create table public.account_deletion_financial_snapshots (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  order_id uuid not null,
  financial_sha256 text not null check (financial_sha256 ~ '^[0-9a-f]{64}
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  resource_table text not null check (resource_table in ('profiles','orders','support_tickets','support_ticket_messages')),
  resource_id text not null,
  column_name text not null,
  previous_sha256 text not null check (previous_sha256 ~ '^[0-9a-f]{64}$'),
  replacement_sha256 text not null check (replacement_sha256 ~ '^[0-9a-f]{64}$'),
  redacted_at timestamptz not null default clock_timestamp(),
  unique(request_id,resource_table,resource_id,column_name)
);
alter table public.account_deletion_processing_runs enable row level security;
alter table public.account_deletion_manifest_items enable row level security;
alter table public.account_deletion_redactions enable row level security;
revoke all on public.account_deletion_processing_runs,public.account_deletion_manifest_items,
  public.account_deletion_redactions from public,anon,authenticated,service_role;
grant select,insert on public.account_deletion_processing_runs to service_role;
grant select,insert on public.account_deletion_manifest_items to service_role;
grant select,insert on public.account_deletion_redactions to service_role;

create or replace function public.prevent_account_deletion_manifest_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  raise exception 'ACCOUNT_DELETION_MANIFEST_IDENTITY_IMMUTABLE';
end;
$$;
revoke all on function public.prevent_account_deletion_manifest_mutation() from public,anon,authenticated,service_role;
create trigger account_deletion_manifest_identity_guard
  before delete on public.account_deletion_manifest_items
  for each row execute function public.prevent_account_deletion_manifest_mutation();
create trigger account_deletion_redactions_immutable
  before update or delete on public.account_deletion_redactions
  for each row execute function public.prevent_account_deletion_manifest_mutation();

-- Support conversation history remains auditable; only this exact privileged redaction is permitted.
create or replace function public.guard_memorial_audio_track()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $
begin
  if tg_op='DELETE' then raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_REQUIRED'; end if;
  if current_setting('inmemori.account_deletion_audio_tombstone',true)='on'
    and old.status in ('ready','deleting') and new.status='deleting'
    and new.id is not distinct from old.id
    and new.attempt_id is not distinct from old.attempt_id
    and new.owner_id is distinct from old.owner_id
    and new.memorial_id is distinct from old.memorial_id
    and new.storage_path is not distinct from old.storage_path
    and new.mime_type is not distinct from old.mime_type
    and new.byte_size is not distinct from old.byte_size
    and new.content_sha256 is not distinct from old.content_sha256
    and new.created_at is not distinct from old.created_at
    and new.ready_at is not distinct from old.ready_at
    and new.is_selected=false and new.deleting_at is not null then
    new.updated_at:=clock_timestamp();
    return new;
  end if;
  if new.id is distinct from old.id
    or new.attempt_id is distinct from old.attempt_id
    or new.owner_id is distinct from old.owner_id
    or new.memorial_id is distinct from old.memorial_id
    or new.storage_path is distinct from old.storage_path
    or new.mime_type is distinct from old.mime_type
    or new.byte_size is distinct from old.byte_size
    or new.content_sha256 is distinct from old.content_sha256 then
    raise exception 'MEMORIAL_AUDIO_TRACK_IDENTITY_IMMUTABLE';
  end if;
  if old.status='pending' then
    if new.status not in ('ready','deleting') then raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID'; end if;
  elsif old.status='ready' then
    if new.status not in ('ready','deleting') then raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID'; end if;
  else
    if new.status<>'deleting' then raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_IMMUTABLE'; end if;
  end if;
  if old.ready_at is not null and new.ready_at is distinct from old.ready_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_IMMUTABLE';
  end if;
  if old.deleting_at is not null and new.deleting_at is distinct from old.deleting_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_IMMUTABLE';
  end if;
  if new.status='ready' and new.ready_at is null then raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_REQUIRED'; end if;
  if new.status='deleting' and new.deleting_at is null then raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_REQUIRED'; end if;
  if new.status<>'ready' and new.is_selected then raise exception 'MEMORIAL_AUDIO_TRACK_SELECTION_INVALID'; end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$;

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

create or replace function public.admin_review_account_deletion_request(
  p_actor_id uuid,p_request_id uuid,p_action text,p_reason text default null,
  p_category text default null,p_basis text default null,p_review_at timestamptz default null,p_hold_until timestamptz default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $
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
    if p_category not in ('financial_records','paid_orders','support_records','public_content','storage_reconciliation','transfer_journal','legal_dispute','security_audit','other')
      or p_basis not in ('statutory','contractual','operational','dispute','security','other')
      or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 or p_review_at is null then
      raise exception 'ACCOUNT_DELETION_HOLD_INVALID';
    end if;
    insert into public.account_deletion_retention_holds(request_id,category,basis,reason,review_at,hold_until,created_by)
      values(p_request_id,p_category,p_basis,btrim(p_reason),p_review_at,p_hold_until,p_actor_id) returning id into v_hold;
    update public.account_deletion_requests set status='on_hold',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
      values(p_request_id,p_actor_id,'hold_added',jsonb_build_object('hold_id',v_hold,'category',p_category,'basis',p_basis));
  else
    raise exception 'ACCOUNT_DELETION_TRANSITION_INVALID';
  end if;
  return jsonb_build_object('request_id',p_request_id,'status',
    (select status from public.account_deletion_requests where id=p_request_id),'hold_id',v_hold);
end;
$;
revoke all on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz) to service_role;

create or replace function public.begin_account_deletion_run(p_request_id uuid,p_lease_token uuid)
returns table(run_id uuid,user_id uuid,status text,manifest_item_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_request_id is null or p_lease_token is null then raise exception 'ACCOUNT_DELETION_RUN_INPUT_INVALID'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if not exists(select 1 from public.profiles where id=r.user_id and role='user') then
    raise exception 'ACCOUNT_DELETION_PROFILE_NOT_ELIGIBLE';
  end if;
  if exists(select 1 from public.admin_access_grants where user_id=r.user_id) then
    raise exception 'ACCOUNT_DELETION_ADMIN_GRANT_REQUIRES_MANUAL_REVIEW';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if found then
    if v_run.status='completed' then
      return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count; return;
    end if;
    if v_run.lease_expires_at>clock_timestamp() and v_run.lease_token<>p_lease_token then
      raise exception 'ACCOUNT_DELETION_RUN_LEASE_HELD';
    end if;
    update public.account_deletion_processing_runs
      set lease_token=p_lease_token,lease_expires_at=clock_timestamp()+interval '30 minutes',
        updated_at=clock_timestamp(),
        status=case when status in ('blocked','failed') then 'inventorying' else status end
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
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 1800 then
    raise exception 'ACCOUNT_DELETION_LEASE_DURATION_INVALID';
  end if;
  update public.account_deletion_processing_runs
    set lease_expires_at=clock_timestamp()+make_interval(secs=>p_lease_seconds),updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status not in ('completed','blocked','failed');
  return found;
end;
$;

create or replace function public.account_deletion_render_upload_intents_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.render_storage_upload_intents') is not null;
end;
$;

create or replace function public.register_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_item_kind text,
  p_resource_table text default null,p_resource_id text default null,
  p_bucket_id text default null,p_object_path text default null,p_reason_code text default 'owner_linked'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('inventorying','manifest_ready')
    or exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID'; end if;
  if p_item_key !~ '^[0-9a-f]{64}$' or p_item_kind not in ('database','storage')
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
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_disposition not in ('removed','treated','retained','failed','manual_review')
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[0-9a-f]{64} raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 is null or p_manifest_sha256 !~ '^[0-9a-f]{64}
  select count(*) into v_count from public.account_deletion_manifest_items where run_id=p_run_id;
  if v_count<>p_item_count then raise exception 'ACCOUNT_DELETION_MANIFEST_COUNT_MISMATCH'; end if;
  update public.account_deletion_processing_runs set status='manifest_ready',
    manifest_sha256=p_manifest_sha256,manifest_item_count=v_count,updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.mark_account_deletion_storage_cleaned(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0; v_upload_inflight boolean:=false;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if to_regclass('public.render_storage_upload_intents') is not null then
    execute 'select exists(select 1 from public.render_storage_upload_intents i
      join public.render_jobs j on j.id=i.job_id join public.memorials m on m.id=j.memorial_id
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
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Snapshot non-PII financial facts before shipping/contact fields are redacted.
  insert into public.account_deletion_financial_snapshots(request_id,order_id,financial_sha256)
  select r.request_id,o.id,public.account_deletion_order_financial_fingerprint(o.id)
    from public.orders o where o.user_id=r.user_id
  on conflict(request_id,order_id) do nothing;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      perform set_config('inmemori.account_deletion_audio_tombstone','on',true);
      update public.memorial_audio_tracks set owner_id=gen_random_uuid(),memorial_id=gen_random_uuid(),
        is_selected=false,status='deleting',deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('ready','deleting');
      perform set_config('inmemori.account_deletion_audio_tombstone','off',true);
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.register_account_deletion_late_storage_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_bucket_id text,p_object_path text,p_reason_code text default 'late_owner_scoped_object'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $
declare r public.account_deletion_processing_runs; v_id uuid; v_inserted boolean:=false;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('data_treated','auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_STAGE_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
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
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';

    or p_bucket_id not in ('memorial-uploads','memorial-public','memorial-preview-temp','memorial-videos','memorial-plates','memorial-audio')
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
    v_inserted:=true;
  end if;
  if v_inserted then
    update public.account_deletion_processing_runs
      set manifest_item_count=(select count(*) from public.account_deletion_manifest_items where run_id=p_run_id),
        manifest_sha256=encode(digest(coalesce(manifest_sha256,'' ) || p_item_key,'sha256'),'hex'),
        status=case when status='verified' then 'auth_removed' else status end,
        updated_at=clock_timestamp()
      where id=p_run_id;
  end if;
  return v_id;
end;
$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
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
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
),
  created_at timestamptz not null default clock_timestamp(),
  unique(request_id,order_id)
);
alter table public.account_deletion_financial_snapshots enable row level security;
revoke all on public.account_deletion_financial_snapshots from public,anon,authenticated,service_role;
grant select,insert on public.account_deletion_financial_snapshots to service_role;
create trigger account_deletion_financial_snapshots_immutable
  before update or delete on public.account_deletion_financial_snapshots
  for each row execute function public.prevent_account_deletion_manifest_mutation();

create or replace function public.account_deletion_order_financial_fingerprint(p_order_id uuid)
returns text language plpgsql security definer set search_path=public,pg_temp as $
declare v_hash text;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select encode(digest(concat_ws('|',o.id::text,o.user_id::text,o.plan_id::text,o.status,
    o.amount_ars::text,o.commission_ars::text,coalesce(o.mp_payment_id,''),coalesce(o.mp_preference_id,''),
    coalesce(o.mp_provider_status,''),coalesce(o.paid_at::text,''),o.created_at::text),'sha256'),'hex')
    into v_hash from public.orders o where o.id=p_order_id;
  return v_hash;
end;
$;

create or replace function public.verify_account_deletion_financial_records(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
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
$;

create table public.account_deletion_redactions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.account_deletion_requests(id) on delete restrict,
  resource_table text not null check (resource_table in ('profiles','orders','support_tickets','support_ticket_messages')),
  resource_id text not null,
  column_name text not null,
  previous_sha256 text not null check (previous_sha256 ~ '^[0-9a-f]{64}$'),
  replacement_sha256 text not null check (replacement_sha256 ~ '^[0-9a-f]{64}$'),
  redacted_at timestamptz not null default clock_timestamp(),
  unique(request_id,resource_table,resource_id,column_name)
);
alter table public.account_deletion_processing_runs enable row level security;
alter table public.account_deletion_manifest_items enable row level security;
alter table public.account_deletion_redactions enable row level security;
revoke all on public.account_deletion_processing_runs,public.account_deletion_manifest_items,
  public.account_deletion_redactions from public,anon,authenticated,service_role;
grant select,insert on public.account_deletion_processing_runs to service_role;
grant select,insert on public.account_deletion_manifest_items to service_role;
grant select,insert on public.account_deletion_redactions to service_role;

create or replace function public.prevent_account_deletion_manifest_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  raise exception 'ACCOUNT_DELETION_MANIFEST_IDENTITY_IMMUTABLE';
end;
$$;
revoke all on function public.prevent_account_deletion_manifest_mutation() from public,anon,authenticated,service_role;
create trigger account_deletion_manifest_identity_guard
  before delete on public.account_deletion_manifest_items
  for each row execute function public.prevent_account_deletion_manifest_mutation();
create trigger account_deletion_redactions_immutable
  before update or delete on public.account_deletion_redactions
  for each row execute function public.prevent_account_deletion_manifest_mutation();

-- Support conversation history remains auditable; only this exact privileged redaction is permitted.
create or replace function public.guard_memorial_audio_track()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $
begin
  if tg_op='DELETE' then raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_REQUIRED'; end if;
  if current_setting('inmemori.account_deletion_audio_tombstone',true)='on'
    and old.status in ('ready','deleting') and new.status='deleting'
    and new.id is not distinct from old.id
    and new.attempt_id is not distinct from old.attempt_id
    and new.owner_id is distinct from old.owner_id
    and new.memorial_id is distinct from old.memorial_id
    and new.storage_path is not distinct from old.storage_path
    and new.mime_type is not distinct from old.mime_type
    and new.byte_size is not distinct from old.byte_size
    and new.content_sha256 is not distinct from old.content_sha256
    and new.created_at is not distinct from old.created_at
    and new.ready_at is not distinct from old.ready_at
    and new.is_selected=false and new.deleting_at is not null then
    new.updated_at:=clock_timestamp();
    return new;
  end if;
  if new.id is distinct from old.id
    or new.attempt_id is distinct from old.attempt_id
    or new.owner_id is distinct from old.owner_id
    or new.memorial_id is distinct from old.memorial_id
    or new.storage_path is distinct from old.storage_path
    or new.mime_type is distinct from old.mime_type
    or new.byte_size is distinct from old.byte_size
    or new.content_sha256 is distinct from old.content_sha256 then
    raise exception 'MEMORIAL_AUDIO_TRACK_IDENTITY_IMMUTABLE';
  end if;
  if old.status='pending' then
    if new.status not in ('ready','deleting') then raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID'; end if;
  elsif old.status='ready' then
    if new.status not in ('ready','deleting') then raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID'; end if;
  else
    if new.status<>'deleting' then raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_IMMUTABLE'; end if;
  end if;
  if old.ready_at is not null and new.ready_at is distinct from old.ready_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_IMMUTABLE';
  end if;
  if old.deleting_at is not null and new.deleting_at is distinct from old.deleting_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_IMMUTABLE';
  end if;
  if new.status='ready' and new.ready_at is null then raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_REQUIRED'; end if;
  if new.status='deleting' and new.deleting_at is null then raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_REQUIRED'; end if;
  if new.status<>'ready' and new.is_selected then raise exception 'MEMORIAL_AUDIO_TRACK_SELECTION_INVALID'; end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$;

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

create or replace function public.admin_review_account_deletion_request(
  p_actor_id uuid,p_request_id uuid,p_action text,p_reason text default null,
  p_category text default null,p_basis text default null,p_review_at timestamptz default null,p_hold_until timestamptz default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $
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
    if p_category not in ('financial_records','paid_orders','support_records','public_content','storage_reconciliation','transfer_journal','legal_dispute','security_audit','other')
      or p_basis not in ('statutory','contractual','operational','dispute','security','other')
      or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 or p_review_at is null then
      raise exception 'ACCOUNT_DELETION_HOLD_INVALID';
    end if;
    insert into public.account_deletion_retention_holds(request_id,category,basis,reason,review_at,hold_until,created_by)
      values(p_request_id,p_category,p_basis,btrim(p_reason),p_review_at,p_hold_until,p_actor_id) returning id into v_hold;
    update public.account_deletion_requests set status='on_hold',updated_at=clock_timestamp() where id=p_request_id;
    update public.account_deletion_processing_runs set status='blocked',lease_expires_at=clock_timestamp(),updated_at=clock_timestamp()
      where request_id=p_request_id and status not in ('completed','verified');
    insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
      values(p_request_id,p_actor_id,'hold_added',jsonb_build_object('hold_id',v_hold,'category',p_category,'basis',p_basis));
  else
    raise exception 'ACCOUNT_DELETION_TRANSITION_INVALID';
  end if;
  return jsonb_build_object('request_id',p_request_id,'status',
    (select status from public.account_deletion_requests where id=p_request_id),'hold_id',v_hold);
end;
$;
revoke all on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_review_account_deletion_request(uuid,uuid,text,text,text,text,timestamptz,timestamptz) to service_role;

create or replace function public.begin_account_deletion_run(p_request_id uuid,p_lease_token uuid)
returns table(run_id uuid,user_id uuid,status text,manifest_item_count integer)
language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_request_id is null or p_lease_token is null then raise exception 'ACCOUNT_DELETION_RUN_INPUT_INVALID'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('approved','processing','verification_failed') then
    raise exception 'ACCOUNT_DELETION_NOT_APPROVED';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if not exists(select 1 from public.profiles where id=r.user_id and role='user') then
    raise exception 'ACCOUNT_DELETION_PROFILE_NOT_ELIGIBLE';
  end if;
  if exists(select 1 from public.admin_access_grants where user_id=r.user_id) then
    raise exception 'ACCOUNT_DELETION_ADMIN_GRANT_REQUIRES_MANUAL_REVIEW';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if found then
    if v_run.status='completed' then
      return query select v_run.id,v_run.user_id,v_run.status,v_run.manifest_item_count; return;
    end if;
    if v_run.lease_expires_at>clock_timestamp() and v_run.lease_token<>p_lease_token then
      raise exception 'ACCOUNT_DELETION_RUN_LEASE_HELD';
    end if;
    update public.account_deletion_processing_runs
      set lease_token=p_lease_token,lease_expires_at=clock_timestamp()+interval '30 minutes',
        updated_at=clock_timestamp(),
        status=case when status in ('blocked','failed') then 'inventorying' else status end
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
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_lease_seconds is null or p_lease_seconds not between 60 and 1800 then
    raise exception 'ACCOUNT_DELETION_LEASE_DURATION_INVALID';
  end if;
  update public.account_deletion_processing_runs
    set lease_expires_at=clock_timestamp()+make_interval(secs=>p_lease_seconds),updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status not in ('completed','blocked','failed');
  return found;
end;
$;

create or replace function public.account_deletion_render_upload_intents_available()
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  return to_regclass('public.render_storage_upload_intents') is not null;
end;
$;

create or replace function public.register_account_deletion_manifest_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_item_kind text,
  p_resource_table text default null,p_resource_id text default null,
  p_bucket_id text default null,p_object_path text default null,p_reason_code text default 'owner_linked'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('inventorying','manifest_ready')
    or exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then raise exception 'ACCOUNT_DELETION_RUN_LEASE_INVALID'; end if;
  if p_item_key !~ '^[0-9a-f]{64}$' or p_item_kind not in ('database','storage')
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
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_disposition not in ('removed','treated','retained','failed','manual_review')
    or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[0-9a-f]{64} raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 is null or p_manifest_sha256 !~ '^[0-9a-f]{64}
  select count(*) into v_count from public.account_deletion_manifest_items where run_id=p_run_id;
  if v_count<>p_item_count then raise exception 'ACCOUNT_DELETION_MANIFEST_COUNT_MISMATCH'; end if;
  update public.account_deletion_processing_runs set status='manifest_ready',
    manifest_sha256=p_manifest_sha256,manifest_item_count=v_count,updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

create or replace function public.mark_account_deletion_storage_cleaned(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0; v_upload_inflight boolean:=false;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if to_regclass('public.render_storage_upload_intents') is not null then
    execute 'select exists(select 1 from public.render_storage_upload_intents i
      join public.render_jobs j on j.id=i.job_id join public.memorials m on m.id=j.memorial_id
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
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      perform set_config('inmemori.account_deletion_audio_tombstone','on',true);
      update public.memorial_audio_tracks set owner_id=gen_random_uuid(),memorial_id=gen_random_uuid(),
        is_selected=false,status='deleting',deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('ready','deleting');
      perform set_config('inmemori.account_deletion_audio_tombstone','off',true);
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.register_account_deletion_late_storage_item(
  p_run_id uuid,p_lease_token uuid,p_item_key text,p_bucket_id text,p_object_path text,p_reason_code text default 'late_owner_scoped_object'
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $
declare r public.account_deletion_processing_runs; v_id uuid; v_inserted boolean:=false;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('data_treated','auth_removed','verified') then
    raise exception 'ACCOUNT_DELETION_LATE_STORAGE_STAGE_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if p_item_key is null or p_item_key !~ '^[0-9a-f]{64}(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.account_deletion_render_upload_intents_available(),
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
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';

    or p_bucket_id not in ('memorial-uploads','memorial-public','memorial-preview-temp','memorial-videos','memorial-plates','memorial-audio')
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
    v_inserted:=true;
  end if;
  if v_inserted then
    update public.account_deletion_processing_runs
      set manifest_item_count=(select count(*) from public.account_deletion_manifest_items where run_id=p_run_id),
        manifest_sha256=encode(digest(coalesce(manifest_sha256,'' ) || p_item_key,'sha256'),'hex'),
        status=case when status='verified' then 'auth_removed' else status end,
        updated_at=clock_timestamp()
      where id=p_run_id;
  end if;
  return v_id;
end;
$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  perform 1 from public.account_deletion_requests where id=r.request_id for update;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null) then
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_retention_holds h where h.request_id=r.request_id and h.released_at is null)
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if not exists(select 1 from auth.users where id=r.user_id)
    or not exists(select 1 from public.account_deletion_manifest_items
      where run_id=p_run_id and item_kind='database' and resource_table='profiles' and resource_id=r.user_id::text) then
    raise exception 'ACCOUNT_DELETION_IDENTITY_OR_PROFILE_MANIFEST_MISSING';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.media_items mi join public.memorials m on m.id=mi.memorial_id
    where m.user_id=r.user_id and mi.upload_status='pending')
    or exists(select 1 from public.memorial_audio_tracks where owner_id=r.user_id and status='pending')
    or exists(select 1 from public.preview_drafts where claimed_user_id=r.user_id and (
      (claim_lease_token is not null and claim_lease_expires_at>clock_timestamp())
      or (cleanup_lease_token is not null and cleanup_lease_expires_at>clock_timestamp())
    )) then raise exception 'ACCOUNT_DELETION_UPLOAD_OR_DRAFT_LEASE_ACTIVE'; end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if exists(select 1 from public.account_deletion_processing_runs r
    join public.account_deletion_requests q on q.id=r.request_id
    join auth.users u on u.id=q.user_id
    where r.id=p_run_id and r.lease_token=p_lease_token) then
    raise exception 'ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
  public.register_account_deletion_manifest_item(uuid,uuid,text,text,text,text,text,text,text),
  public.set_account_deletion_manifest_item(uuid,uuid,text,text,text,text),
  public.seal_account_deletion_manifest(uuid,uuid,text,integer),
  public.mark_account_deletion_storage_cleaned(uuid,uuid),
  public.apply_account_deletion_data_treatment(uuid,uuid),
  public.mark_account_deletion_auth_removed(uuid,uuid),
  public.verify_account_deletion_run(uuid,uuid)
  to service_role;
revoke all on function public.complete_account_deletion_request(uuid) from public,anon,authenticated;
grant execute on function public.complete_account_deletion_request(uuid) to service_role;

comment on table public.account_deletion_processing_runs is
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
 then raise exception 'ACCOUNT_DELETION_MANIFEST_RESULT_INVALID'; end if;
  update public.account_deletion_manifest_items i
    set disposition=p_disposition,evidence_sha256=p_evidence_sha256,reason_code=p_reason_code,updated_at=clock_timestamp()
  from public.account_deletion_processing_runs r
  where i.run_id=p_run_id and i.item_key=p_item_key and r.id=i.run_id
    and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status not in ('completed','verified');
  return found;
end;
$$;

create or replace function public.seal_account_deletion_manifest(
  p_run_id uuid,p_lease_token uuid,p_manifest_sha256 text,p_item_count integer
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status<>'inventorying' or p_manifest_sha256 !~ '^[0-9a-f]{64}$' or p_item_count<0 then
    raise exception 'ACCOUNT_DELETION_MANIFEST_SEAL_INVALID';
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
returns boolean language plpgsql security definer set search_path=public,pg_temp as $
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs r set status='storage_cleaned',updated_at=clock_timestamp()
  where r.id=p_run_id and r.lease_token=p_lease_token and r.lease_expires_at>clock_timestamp()
    and r.status='manifest_ready'
    and not exists(select 1 from public.account_deletion_manifest_items i
      where i.run_id=r.id and i.item_kind='storage' and i.disposition<>'removed');
  return found;
end;
$;

create or replace function public.apply_account_deletion_data_treatment(p_run_id uuid,p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_ticket record; v_memorial_ids uuid[];
  v_draft_ids uuid[]; v_audio record; v_user uuid; v_rows integer:=0;
  v_redaction_constant constant text:='[contenido anonimizado por solicitud de eliminación]';
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('manifest_ready','storage_cleaned','data_treated') then
    raise exception 'ACCOUNT_DELETION_RUN_NOT_READY';
  end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id and item_kind='storage'
    and disposition<>'removed') then raise exception 'ACCOUNT_DELETION_STORAGE_NOT_CLEAN'; end if;
  if exists(select 1 from public.render_jobs j join public.memorials m on m.id=j.memorial_id
    where m.user_id=r.user_id and j.status in ('pending','processing')) then
    raise exception 'ACCOUNT_DELETION_RENDER_IN_FLIGHT';
  end if;
  if exists(select 1 from public.render_storage_upload_intents i join public.render_jobs j on j.id=i.job_id
    join public.memorials m on m.id=j.memorial_id where m.user_id=r.user_id and i.status in ('pending','verified')) then
    raise exception 'ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT';
  end if;
  if exists(select 1 from public.preview_claim_transfers t
    where t.user_id=r.user_id and (t.status in ('preparing','quarantined') or exists(
      select 1 from public.preview_claim_transfer_items i where i.transfer_id=t.id and i.status in ('uploading','ambiguous')
    ))) then raise exception 'ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS'; end if;

  select coalesce(array_agg(id),'{}'::uuid[]) into v_memorial_ids from public.memorials where user_id=r.user_id;
  select coalesce(array_agg(distinct draft_id),'{}'::uuid[]) into v_draft_ids from (
    select id as draft_id from public.preview_drafts where claimed_user_id=r.user_id
    union
    select draft_id from public.preview_claim_transfers where user_id=r.user_id
  ) owned_drafts;

  -- Record hashes only; never copy prior message/order/profile values into the redaction ledger.
  insert into public.account_deletion_redactions(request_id,resource_table,resource_id,column_name,previous_sha256,replacement_sha256)
  select r.request_id,'support_tickets',t.id::text,'subject',
    encode(digest(t.subject,'sha256'),'hex'),encode(digest('[solicitud anonimizada]','sha256'),'hex')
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

  -- Preserve audio tombstones and their cleanup journal; detach them from the memorial being removed.
  for v_audio in select id,owner_id from public.memorial_audio_tracks where owner_id=r.user_id for update loop
    if v_audio.id is not null then
      update public.memorial_audio_tracks set is_selected=false,status='deleting',
        deleting_at=coalesce(deleting_at,clock_timestamp())
        where id=v_audio.id and status in ('pending','ready');
      perform public.enqueue_memorial_audio_cleanup(v_audio.id);
    end if;
  end loop;

  -- Paid-photo queue rows are operational, not immutable journals; remove them only after their Storage paths were confirmed absent.
  delete from public.paid_photo_storage_cleanup q using public.media_items mi
    where q.media_id=mi.id and mi.owner_id=r.user_id;

  -- Preview source rows and memorial content are removed only after all linked Storage objects were confirmed absent.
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
    'preview_drafts_removed',cardinality(v_draft_ids),'orders_retained',true,'support_retained_redacted',true,
    'audio_tombstones_preserved',true);
end;
$$;

create or replace function public.mark_account_deletion_auth_removed(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.account_deletion_processing_runs set status='auth_removed',updated_at=clock_timestamp()
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp()
      and status in ('data_treated','auth_removed');
  return found;
end;
$$;

create or replace function public.verify_account_deletion_run(p_run_id uuid,p_lease_token uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_processing_runs; v_code text; v_required text[]:=array[
  'auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
  'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
  'preview_claim_journal_preserved','audit_trail_preserved'
];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_processing_runs
    where id=p_run_id and lease_token=p_lease_token and lease_expires_at>clock_timestamp() for update;
  if not found or r.status not in ('auth_removed','verified') then raise exception 'ACCOUNT_DELETION_AUTH_NOT_REMOVED'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=r.request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  if exists(select 1 from public.account_deletion_manifest_items where run_id=p_run_id
    and disposition not in ('removed','treated','retained')) then raise exception 'ACCOUNT_DELETION_MANIFEST_UNRESOLVED'; end if;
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
    or exists(select 1 from public.memorials where user_id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null)) then
    raise exception 'ACCOUNT_DELETION_DATA_REMAINS';
  end if;
  update public.account_deletion_processing_runs set status='verified',updated_at=clock_timestamp()
    where id=p_run_id;
  return true;
end;
$$;

-- Completion is impossible without a verified durable manifest and all eight latest checks.
create or replace function public.complete_account_deletion_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests; v_run public.account_deletion_processing_runs; v_code text;
  v_required text[]:=array['auth_identity_absent','profile_pii_removed','memorial_content_removed_or_anonymized',
    'order_data_retained_or_redacted','support_data_retained_or_redacted','storage_objects_absent',
    'preview_claim_journal_preserved','audit_trail_preserved'];
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into r from public.account_deletion_requests where id=p_request_id for update;
  if not found or r.status not in ('processing','verification_failed') then raise exception 'ACCOUNT_DELETION_NOT_READY'; end if;
  if exists(select 1 from public.account_deletion_retention_holds where request_id=p_request_id and released_at is null) then
    raise exception 'ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE';
  end if;
  select * into v_run from public.account_deletion_processing_runs where request_id=p_request_id for update;
  if not found or v_run.status<>'verified' or exists(select 1 from public.account_deletion_manifest_items
    where run_id=v_run.id and disposition not in ('removed','treated','retained')) then
    raise exception 'ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED';
  end if;
  if exists(select 1 from auth.users where id=r.user_id)
    or exists(select 1 from public.profiles where id=r.user_id and
      (full_name is not null or email is not null or phone is not null))
    or exists(select 1 from public.memorials where user_id=r.user_id) then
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
  update public.account_deletion_requests set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=p_request_id;
  update public.account_deletion_processing_runs set status='completed',completed_at=clock_timestamp(),updated_at=clock_timestamp()
    where id=v_run.id;
  insert into public.account_deletion_request_events(request_id,event_type,details)
    values(p_request_id,'completed',jsonb_build_object('run_id',v_run.id,'manifest_sha256',v_run.manifest_sha256));
  return true;
end;
$$;

revoke all on function public.begin_account_deletion_run(uuid,uuid),
  public.renew_account_deletion_run_lease(uuid,uuid,integer),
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
  'Durable idempotent owner-scoped erasure execution state. A run cannot complete without its sealed manifest and eight current verification receipts.';
comment on table public.account_deletion_manifest_items is
  'Restricted per-record and per-object manifest. Paths/IDs are sensitive and never returned to the browser.';
comment on table public.account_deletion_redactions is
  'Append-only hashes proving support/order/profile PII redaction without retaining pre-redaction values.';
