\set ON_ERROR_STOP on
-- Apply migrations in chronological order to a clean disposable database.
\i supabase/migrations/20270101030000_paid_time_capsule_delivery.sql
\i supabase/migrations/20270101040000_time_capsule_delivery_checkout.sql
\i supabase/migrations/20270101050000_time_capsule_private_recipient_media.sql
\i supabase/migrations/20270101060000_time_capsule_delivery_retention_cleanup.sql

do $$
declare t text;
begin
  foreach t in array array[
    'time_capsule_delivery_catalog','time_capsule_delivery_purchases',
    'time_capsule_delivery_recipients','time_capsule_delivery_attachments',
    'time_capsule_delivery_jobs','time_capsule_delivery_storage_cleanup'
  ] loop
    if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relrowsecurity) then
      raise exception 'RLS_MISSING:%',t;
    end if;
    if has_table_privilege('anon','public.'||t,'select')
       or has_table_privilege('anon','public.'||t,'insert')
       or has_table_privilege('anon','public.'||t,'update')
       or has_table_privilege('anon','public.'||t,'delete')
       or has_table_privilege('authenticated','public.'||t,'select')
       or has_table_privilege('authenticated','public.'||t,'insert')
       or has_table_privilege('authenticated','public.'||t,'update')
       or has_table_privilege('authenticated','public.'||t,'delete') then
      raise exception 'PUBLIC_TABLE_ACCESS:%',t;
    end if;
    if not has_table_privilege('service_role','public.'||t,'select') then
      raise exception 'SERVICE_ROLE_TABLE_GRANT_MISSING:%',t;
    end if;
  end loop;
  if not exists(select 1 from storage.buckets where id='time-capsule-private' and public=false) then
    raise exception 'PRIVATE_BUCKET_MISSING_OR_PUBLIC';
  end if;
  if has_function_privilege('anon','public.reserve_time_capsule_delivery_purchase(uuid,uuid,uuid)','execute')
     or has_function_privilege('authenticated','public.reserve_time_capsule_delivery_purchase(uuid,uuid,uuid)','execute') then
    raise exception 'CHECKOUT_FUNCTION_EXPOSED';
  end if;
end $$;

-- Exercise role-level denial, not only catalog privilege metadata.
set role anon;
do $rolecheck$
begin
  begin
    perform 1 from public.time_capsule_delivery_purchases;
    raise exception 'ANON_READ_PRIVATE_PURCHASES_ALLOWED';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.time_capsule_delivery_recipients(
      purchase_id,owner_id,channel,destination_ciphertext,destination_fingerprint,consent_confirmed_at
    ) values(gen_random_uuid(),gen_random_uuid(),'email',decode('01','hex'),repeat('a',64),now());
    raise exception 'ANON_INSERT_PRIVATE_RECIPIENT_ALLOWED';
  exception when insufficient_privilege then null;
  end;
end $rolecheck$;
reset role;

set role authenticated;
do $rolecheck$
begin
  begin
    perform 1 from public.time_capsule_delivery_attachments;
    raise exception 'AUTHENTICATED_READ_PRIVATE_ATTACHMENTS_ALLOWED';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.time_capsule_delivery_purchases set status='paid';
    raise exception 'AUTHENTICATED_UPDATE_PRIVATE_PURCHASE_ALLOWED';
  exception when insufficient_privilege then null;
  end;
end $rolecheck$;
reset role;

insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002');
insert into public.memorials(id,user_id) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into public.time_capsules(id,owner_id,memorial_id) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');

select set_config('request.jwt.claim.role','service_role',false);
insert into public.time_capsule_delivery_catalog(id,enabled,price_ars,retention_days,max_attachment_bytes)
values(true,true,1000,30,1048576);

do $$
declare p jsonb; pid uuid; rid uuid; aid uuid; cid uuid; result boolean;
begin
  p:=public.reserve_time_capsule_delivery_purchase(
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001');
  pid:=(p->>'id')::uuid;
  if p->>'status'<>'pending_payment' then raise exception 'PURCHASE_NOT_PENDING'; end if;

  -- Idempotent replay returns the same purchase.
  if (public.reserve_time_capsule_delivery_purchase(
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001')->>'id')::uuid <> pid then
    raise exception 'IDEMPOTENCY_REPLAY_CREATED_DUPLICATE';
  end if;

  begin
    perform public.reserve_time_capsule_delivery_purchase(
      '30000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002',
      '40000000-0000-4000-8000-000000000002');
    raise exception 'UNOWNED_CAPSULE_ACCEPTED';
  exception when others then
    if sqlerrm='UNOWNED_CAPSULE_ACCEPTED' then raise; end if;
    if sqlerrm not in ('TIME_CAPSULE_NOT_OWNED','TIME_CAPSULE_MEMORIAL_NOT_OWNED') then raise; end if;
  end;

  perform public.apply_verified_time_capsule_delivery_payment(
    pid,'987654321','approved',1000,'ARS',repeat('a',64));
  if (select status from public.time_capsule_delivery_purchases where id=pid)<>'paid' then
    raise exception 'APPROVED_PAYMENT_NOT_PAID';
  end if;

  insert into public.time_capsule_delivery_recipients(
    purchase_id,owner_id,channel,destination_ciphertext,destination_fingerprint,consent_confirmed_at
  ) values(pid,'10000000-0000-4000-8000-000000000001','email',decode('010203','hex'),repeat('b',64),now())
  returning id into rid;

  insert into public.time_capsule_delivery_attachments(
    purchase_id,owner_id,storage_path,mime_type,byte_size,sha256
  ) values(pid,'10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/'||pid::text||'/asset.jpg',
    'image/jpeg',100,repeat('c',64)) returning id into aid;

  begin
    update public.time_capsule_delivery_recipients set channel_ready=true where id=rid;
    raise exception 'UNVERIFIED_CHANNEL_ENABLED';
  exception when others then
    if sqlerrm='UNVERIFIED_CHANNEL_ENABLED' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_CHANNEL_NOT_VERIFIED' then raise; end if;
  end;

  begin
    perform * from public.claim_due_time_capsule_delivery_jobs(null);
    raise exception 'NULL_DELIVERY_BATCH_ACCEPTED';
  exception when others then
    if sqlerrm='NULL_DELIVERY_BATCH_ACCEPTED' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_DELIVERY_BATCH_INVALID' then raise; end if;
  end;

  begin
    perform * from public.claim_expired_time_capsule_attachment_cleanup(null);
    raise exception 'NULL_CLEANUP_BATCH_ACCEPTED';
  exception when others then
    if sqlerrm='NULL_CLEANUP_BATCH_ACCEPTED' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_CLEANUP_BATCH_INVALID' then raise; end if;
  end;

  update public.time_capsule_delivery_purchases
    set retention_expires_at=now()-interval '1 second' where id=pid;
  perform * from public.claim_expired_time_capsule_attachment_cleanup(10);
  if (select status from public.time_capsule_delivery_purchases where id=pid)<>'expired' then
    raise exception 'RETENTION_NOT_EXPIRED';
  end if;
  if not exists(select 1 from public.time_capsule_delivery_storage_cleanup
    where purchase_id=pid and storage_path='10000000-0000-4000-8000-000000000001/'||pid::text||'/asset.jpg') then
    raise exception 'ATTACHMENT_CLEANUP_NOT_QUEUED';
  end if;
  if exists(select 1 from public.time_capsule_delivery_recipients where id=rid) then
    raise exception 'EXPIRED_RECIPIENT_NOT_PURGED';
  end if;
  if not exists(select 1 from public.time_capsule_delivery_attachments where id=aid) then
    raise exception 'ATTACHMENT_METADATA_REMOVED_BEFORE_STORAGE_CONFIRMATION';
  end if;

  select id into cid from public.time_capsule_delivery_storage_cleanup where purchase_id=pid;
  if not public.complete_expired_time_capsule_attachment_cleanup(
    cid,pid,'10000000-0000-4000-8000-000000000001/'||pid::text||'/asset.jpg',
    (select lease_token from public.time_capsule_delivery_storage_cleanup where id=cid)) then
    raise exception 'CLEANUP_COMPLETION_REJECTED';
  end if;
  if exists(select 1 from public.time_capsule_delivery_attachments where id=aid) then
    raise exception 'ATTACHMENT_METADATA_NOT_REMOVED_AFTER_CONFIRMATION';
  end if;
end $$;


-- Negative attachment contracts: owner path, catalog byte ceiling and MIME allow-list.
do $hito357$
declare pid uuid;
begin
  insert into public.time_capsules(id,owner_id,memorial_id) values
    ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
  pid:=(public.reserve_time_capsule_delivery_purchase(
    '30000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000004')->>'id')::uuid;
  perform public.apply_verified_time_capsule_delivery_payment(pid,'987654323','approved',1000,'ARS',repeat('4',64));
  begin
    insert into public.time_capsule_delivery_attachments(purchase_id,owner_id,storage_path,mime_type,byte_size,sha256)
    values(pid,'10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002/'||pid::text||'/foreign.jpg',
      'image/jpeg',100,repeat('d',64));
    raise exception 'FOREIGN_ATTACHMENT_PATH_ACCEPTED';
  exception when others then
    if sqlerrm='FOREIGN_ATTACHMENT_PATH_ACCEPTED' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_ATTACHMENT_PATH_INVALID' then raise; end if;
  end;
  begin
    insert into public.time_capsule_delivery_attachments(purchase_id,owner_id,storage_path,mime_type,byte_size,sha256)
    values(pid,'10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001/'||pid::text||'/oversize.jpg',
      'image/jpeg',1048577,repeat('e',64));
    raise exception 'OVERSIZE_ATTACHMENT_ACCEPTED';
  exception when others then
    if sqlerrm='OVERSIZE_ATTACHMENT_ACCEPTED' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_ATTACHMENT_LIMIT_EXCEEDED' then raise; end if;
  end;
  begin
    insert into public.time_capsule_delivery_attachments(purchase_id,owner_id,storage_path,mime_type,byte_size,sha256)
    values(pid,'10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001/'||pid::text||'/unsupported.svg',
      'image/svg+xml',100,repeat('f',64));
    raise exception 'UNSUPPORTED_MIME_ACCEPTED';
  exception when others then
    if sqlerrm='UNSUPPORTED_MIME_ACCEPTED' then raise; end if;
    if sqlerrm not like '%time_capsule_delivery_attachments_mime_type_check%' then raise; end if;
  end;
end $hito357$;

-- Refunds expire retention immediately and cancel queued work; unverified channels cannot create jobs.
do $hito357$
declare pid uuid; rid uuid; jid uuid;
begin
  insert into auth.users(id) values ('10000000-0000-4000-8000-000000000003');
  insert into public.memorials(id,user_id) values
    ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003');
  insert into public.time_capsules(id,owner_id,memorial_id) values
    ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003');
  pid:=(public.reserve_time_capsule_delivery_purchase(
    '30000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000003')->>'id')::uuid;
  perform public.apply_verified_time_capsule_delivery_payment(pid,'987654322','approved',1000,'ARS',repeat('1',64));
  insert into public.time_capsule_delivery_recipients(
    purchase_id,owner_id,channel,destination_ciphertext,destination_fingerprint,consent_confirmed_at
  ) values(pid,'10000000-0000-4000-8000-000000000003','email',decode('010203','hex'),repeat('2',64),now())
  returning id into rid;
  begin
    insert into public.time_capsule_delivery_jobs(
      purchase_id,recipient_id,channel,scheduled_at,timezone,idempotency_key
    ) values(pid,rid,'email',now()-interval '1 minute','UTC','blocked-unverified-channel');
    raise exception 'JOB_CREATED_FOR_UNVERIFIED_CHANNEL';
  exception when others then
    if sqlerrm='JOB_CREATED_FOR_UNVERIFIED_CHANNEL' then raise; end if;
    if sqlerrm<>'TIME_CAPSULE_CHANNEL_NOT_VERIFIED' then raise; end if;
  end;
  -- Seed an already-queued row with the trigger disabled only in this disposable fixture;
  -- production trigger continues to reject unverified channels.
  alter table public.time_capsule_delivery_jobs disable trigger time_capsule_delivery_job_guard;
  insert into public.time_capsule_delivery_jobs(
    purchase_id,recipient_id,channel,scheduled_at,timezone,idempotency_key
  ) values(pid,rid,'email',now()-interval '1 minute','UTC','refund-cancels-job')
  returning id into jid;
  alter table public.time_capsule_delivery_jobs enable trigger time_capsule_delivery_job_guard;
  perform public.apply_verified_time_capsule_delivery_payment(pid,'987654322','refunded',1000,'ARS',repeat('3',64));
  if (select status from public.time_capsule_delivery_purchases where id=pid)<>'refunded' then
    raise exception 'REFUND_NOT_APPLIED';
  end if;
  if (select status from public.time_capsule_delivery_jobs where id=jid)<>'cancelled' then
    raise exception 'REFUND_DID_NOT_CANCEL_JOB';
  end if;
  if (select retention_expires_at from public.time_capsule_delivery_purchases where id=pid)>now() then
    raise exception 'REFUND_RETENTION_NOT_REVOKED';
  end if;
end $hito357$;

select 'private_capsule_postgres_integration_ok' as result;

-- Hito 369: due-job scheduler is gated by verified channel readiness and leases once.
do $hito369_scheduler$
declare
  purchase_id uuid;
  recipient_id uuid;
  job_id uuid;
  claimed_count integer;
  lease uuid;
begin
  insert into auth.users(id) values ('10000000-0000-4000-8000-000000000005');
  insert into public.memorials(id,user_id) values
    ('20000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000005');
  insert into public.time_capsules(id,owner_id,memorial_id) values
    ('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000005');

  purchase_id:=(public.reserve_time_capsule_delivery_purchase(
    '30000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000005',
    '40000000-0000-4000-8000-000000000005')->>'id')::uuid;
  perform public.apply_verified_time_capsule_delivery_payment(
    purchase_id,'987654329','approved',1000,'ARS',repeat('9',64));

  insert into public.time_capsule_delivery_recipients(
    purchase_id,owner_id,channel,destination_ciphertext,destination_fingerprint,consent_confirmed_at
  ) values(
    purchase_id,'10000000-0000-4000-8000-000000000005',
    'email',decode('010203','hex'),repeat('8',64),now()
  ) returning id into recipient_id;

  -- Seed a due row as if it predated the channel-readiness guard. The scheduler must not claim it.
  alter table public.time_capsule_delivery_jobs disable trigger time_capsule_delivery_job_guard;
  insert into public.time_capsule_delivery_jobs(
    purchase_id,recipient_id,channel,scheduled_at,timezone,idempotency_key
  ) values(purchase_id,recipient_id,'email',now()-interval '1 minute','UTC','hito369-unverified')
  returning id into job_id;
  alter table public.time_capsule_delivery_jobs enable trigger time_capsule_delivery_job_guard;

  select count(*) into claimed_count from public.claim_due_time_capsule_delivery_jobs(10);
  if claimed_count<>0 then raise exception 'UNVERIFIED_CHANNEL_JOB_WAS_CLAIMED'; end if;

  -- Simulate the authorized adapter readiness flag only inside this disposable database.
  alter table public.time_capsule_delivery_recipients disable trigger time_capsule_private_recipient_guard;
  update public.time_capsule_delivery_recipients set channel_ready=true where id=recipient_id;
  alter table public.time_capsule_delivery_recipients enable trigger time_capsule_private_recipient_guard;

  select count(*) into claimed_count from public.claim_due_time_capsule_delivery_jobs(10);
  select lease_token into lease from public.time_capsule_delivery_jobs where id=job_id;
  if claimed_count<>1 or lease is null then raise exception 'VERIFIED_DUE_JOB_NOT_LEASED'; end if;
  if (select status from public.time_capsule_delivery_jobs where id=job_id)<>'processing'
     or (select attempts from public.time_capsule_delivery_jobs where id=job_id)<>1 then
    raise exception 'DELIVERY_JOB_LEASE_STATE_INVALID';
  end if;
  if (select count(*) from public.claim_due_time_capsule_delivery_jobs(10))<>0 then
    raise exception 'ACTIVE_DELIVERY_LEASE_WAS_CLAIMED_TWICE';
  end if;
end
$hito369_scheduler$;
