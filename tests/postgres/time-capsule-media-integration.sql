\set ON_ERROR_STOP on
-- Apply the production migrations to an isolated PostgreSQL 16 database only.
\i supabase/migrations/019_secure_time_capsules.sql
\i supabase/migrations/20270102010000_time_capsule_multimedia.sql
\i supabase/migrations/20270102020000_time_capsule_media_first.sql
\i supabase/migrations/20270102030000_time_capsule_public_media_projection.sql
\i supabase/migrations/20270102040000_time_capsule_media_storage_cleanup.sql

insert into auth.users(id,email) values
  ('10000000-0000-4000-8000-000000000001','capsule-owner@example.test');
insert into public.plans(id,slug,price_ars,features) values
  ('20000000-0000-4000-8000-000000000001','legado',70000,'{"time_capsule":true}'::jsonb);
insert into public.orders(id,user_id,plan_id,status,paid_at,mp_payment_id,mp_provider_status,amount_ars) values
  ('30000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001',
   'paid',now(),'payment-test-369','approved',70000);
insert into public.memorials(id,user_id,order_id,slug,is_public,is_preview_draft,published_at) values
  ('40000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000001',
   'capsule-media-369',true,false,now());
insert into public.memorial_publications(id,memorial_id,owner_id,revoked_at) values
  ('50000000-0000-4000-8000-000000000001',
   '40000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001',null);

select set_config('request.jwt.claim.role','service_role',false);

do $hito369$
declare
  capsule jsonb;
  capsule_id uuid;
  unconsented jsonb;
  unconsented_id uuid;
  release_result jsonb;
  media_id uuid := '60000000-0000-4000-8000-000000000001';
  public_count integer;
  media_count integer;
begin
  -- Empty text is valid when multimedia is the capsule's content.
  capsule:=public.create_time_capsule_secure(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Recuerdo multimedia','',
    now()+interval '2 hours'
  );
  capsule_id:=(capsule->>'id')::uuid;
  update public.time_capsules set unlock_date=now()-interval '1 minute' where id=capsule_id;

  -- A due capsule without explicit public consent must remain private.
  unconsented:=public.create_time_capsule_secure(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Solo para destinatarios','',
    now()+interval '2 hours'
  );
  unconsented_id:=(unconsented->>'id')::uuid;
  update public.time_capsules set unlock_date=now()-interval '1 minute' where id=unconsented_id;

  perform public.set_time_capsule_public_consent(
    capsule_id,
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    true
  );

  insert into public.time_capsule_media(
    id,capsule_id,memorial_id,owner_id,storage_path,mime_type,byte_size,sha256
  ) values(
    media_id,capsule_id,
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/'||capsule_id::text||'/'||media_id::text,
    'image/jpeg',128,repeat('a',64)
  );

  release_result:=public.release_due_time_capsules(100);
  if (release_result->>'released_count')::integer<>1 then
    raise exception 'EXPECTED_EXACTLY_ONE_CONSENTED_CAPSULE_RELEASED:%',release_result;
  end if;
  if (select release_status from public.time_capsules where id=unconsented_id)<>'locked' then
    raise exception 'UNCONSENTED_CAPSULE_WAS_RELEASED';
  end if;
  if (public.release_due_time_capsules(100)->>'released_count')::integer<>0 then
    raise exception 'RELEASE_SCHEDULER_IS_NOT_IDEMPOTENT';
  end if;

  select count(*) into public_count from public.public_memorial_time_capsules
    where slug='capsule-media-369' and public_ref=(select public_ref from public.time_capsules where id=capsule_id);
  if public_count<>1 then raise exception 'PUBLIC_CAPSULE_WHITELIST_MISSING'; end if;

  select count(*) into media_count from public.public_memorial_time_capsule_media
    where slug='capsule-media-369' and public_ref=(select public_ref from public.time_capsules where id=capsule_id)
      and storage_path like '10000000-0000-4000-8000-000000000001/%';
  if media_count<>1 then raise exception 'CONSENTED_PUBLIC_MEDIA_PROJECTION_MISSING'; end if;

  if has_table_privilege('anon','public.public_memorial_time_capsule_media','select')
     or has_table_privilege('authenticated','public.public_memorial_time_capsule_media','select') then
    raise exception 'BROWSER_ROLE_CAN_READ_PRIVATE_STORAGE_PATHS';
  end if;
  if not has_table_privilege('anon','public.public_memorial_time_capsules','select') then
    raise exception 'PUBLIC_CAPSULE_VIEW_NOT_READABLE';
  end if;

  update public.memorial_publications
    set revoked_at=now()
    where memorial_id='40000000-0000-4000-8000-000000000001';
  if (select release_status from public.time_capsules where id=capsule_id)<>'withdrawn' then
    raise exception 'UNPUBLISH_DID_NOT_WITHDRAW_CAPSULE';
  end if;
  select count(*) into public_count from public.public_memorial_time_capsules
    where slug='capsule-media-369';
  if public_count<>0 then raise exception 'REVOKED_PUBLICATION_STILL_EXPOSES_CAPSULE'; end if;
  select count(*) into media_count from public.public_memorial_time_capsule_media
    where slug='capsule-media-369';
  if media_count<>0 then raise exception 'REVOKED_PUBLICATION_STILL_EXPOSES_MEDIA'; end if;
end
$hito369$;


-- Durable cleanup lifecycle: upload intent reconciliation and token-fenced deletion.
do $hito371$
declare
  capsule_id uuid;
  media_id uuid := '60000000-0000-4000-8000-000000000371';
  path text;
  cleanup_id uuid;
  claimed record;
  stale_token uuid := '70000000-0000-4000-8000-000000000371';
  intent_path text;
  intent_media uuid := '60000000-0000-4000-8000-000000000372';
begin
  select id into capsule_id from public.time_capsules
    where owner_id='10000000-0000-4000-8000-000000000001' order by created_at limit 1;
  if capsule_id is null then raise exception 'HITO371_CAPSULE_FIXTURE_MISSING'; end if;
  path:='10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/'||capsule_id::text||'/'||media_id::text;

  -- A successful upload intent is reconciled against committed media metadata, never deleted.
  intent_path:='10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/'||capsule_id::text||'/'||intent_media::text;
  perform public.enqueue_time_capsule_media_storage_cleanup(
    '10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',capsule_id,intent_path,'upload_intent');
  insert into public.time_capsule_media(id,capsule_id,memorial_id,owner_id,storage_path,mime_type,byte_size,sha256)
  values(intent_media,capsule_id,'40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',intent_path,'image/jpeg',32,repeat('b',64));
  perform public.claim_time_capsule_media_storage_cleanup(100);
  if exists(select 1 from public.time_capsule_media_storage_cleanup where storage_path=intent_path) then
    raise exception 'COMMITTED_UPLOAD_INTENT_WAS_NOT_RECONCILED';
  end if;

  insert into public.time_capsule_media(id,capsule_id,memorial_id,owner_id,storage_path,mime_type,byte_size,sha256)
  values(media_id,capsule_id,'40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',path,'image/jpeg',64,repeat('c',64));

  -- A delete tombstone is claimed only after its metadata is removed.
  perform public.enqueue_time_capsule_media_storage_cleanup(
    '10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',capsule_id,path,'attachment_delete');
  delete from public.time_capsule_media where id=media_id;
  select * into claimed from public.claim_time_capsule_media_storage_cleanup(100)
    where storage_path=path;
  if claimed.cleanup_id is null or claimed.lease_token is null then
    raise exception 'CLEANUP_TOMBSTONE_NOT_CLAIMED';
  end if;
  if public.complete_time_capsule_media_storage_cleanup(claimed.cleanup_id,path,stale_token) then
    raise exception 'STALE_CLEANUP_TOKEN_WAS_ACCEPTED';
  end if;
  if not public.complete_time_capsule_media_storage_cleanup(claimed.cleanup_id,path,claimed.lease_token) then
    raise exception 'CURRENT_CLEANUP_TOKEN_NOT_ACCEPTED';
  end if;
  if exists(select 1 from public.time_capsule_media_storage_cleanup where id=claimed.cleanup_id) then
    raise exception 'COMPLETED_CLEANUP_TOMBSTONE_REMAINS';
  end if;
end
$hito371$;

select 'time_capsule_media_postgres_integration_ok' as result;
