-- Disposable PostgreSQL assertions for migration 044.
-- No production users, records or Storage objects are created by this test.
\set ON_ERROR_STOP on

do $$
declare
  v_name text;
  v_oid regclass;
  v_definition text;
  v_columns text[];
  v_function regprocedure;
  v_expected_functions text[] := array[
    'public.finalize_free_memorial_photo(uuid,uuid)',
    'public.finalize_preview_claim_transfer(uuid,text,uuid,bigint)',
    'public.get_current_admin_access()',
    'public.is_admin()',
    'public.is_superadmin()',
    'public.release_free_memorial_photo(uuid,uuid)',
    'public.reserve_free_memorial_photo(uuid,uuid,text,text,bigint)',
    'public.retry_youtube_upload(uuid)'
  ];
begin
  -- The public-facing views must be invoker views with a barrier.
  foreach v_name in array array[
    'public_memorial_profiles',
    'public_memorial_condolence_settings',
    'public_memorial_condolences',
    'public_memorial_time_capsules'
  ] loop
    v_oid := to_regclass('public.' || v_name);
    if v_oid is null then
      raise exception 'PUBLIC_SECURITY_VIEW_MISSING: %', v_name;
    end if;
    if not exists (
      select 1 from pg_class c
      where c.oid=v_oid
        and coalesce(c.reloptions,'{}'::text[]) @> array['security_invoker=true','security_barrier=true']
    ) then
      raise exception 'PUBLIC_VIEW_NOT_SECURITY_INVOKER_WITH_BARRIER: %', v_name;
    end if;
    if not has_table_privilege('anon',v_oid,'SELECT')
      or not has_table_privilege('authenticated',v_oid,'SELECT') then
      raise exception 'PUBLIC_VIEW_SELECT_GRANT_MISSING: %', v_name;
    end if;
  end loop;

  -- The private projection schema contains only the four curated views.
  if not has_schema_privilege('anon','inmemori_private','USAGE')
    or not has_schema_privilege('authenticated','inmemori_private','USAGE') then
    raise exception 'PRIVATE_PROJECTION_SCHEMA_USAGE_MISSING';
  end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='inmemori_private' and c.relkind='v') <> 4 then
    raise exception 'PRIVATE_PROJECTION_VIEW_SET_MISMATCH';
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='inmemori_private' and c.relkind in ('r','m','S','f')
  ) then
    raise exception 'PRIVATE_SCHEMA_CONTAINS_UNEXPECTED_RELATION';
  end if;
  if not has_table_privilege('anon','inmemori_private.public_memorial_profiles','SELECT')
    or not has_table_privilege('authenticated','inmemori_private.public_memorial_profiles','SELECT') then
    raise exception 'PRIVATE_PROJECTION_SELECT_GRANT_MISSING';
  end if;
  if position('non-PostgREST' in coalesce(obj_description('inmemori_private'::regnamespace,'pg_namespace'),''))=0 then
    raise exception 'PRIVATE_SCHEMA_API_EXPOSURE_WARNING_MISSING';
  end if;

  -- Source tables may carry historical table grants, but RLS must deny anon:
  -- no anon/PUBLIC SELECT policy may exist and RLS must be enabled on every source.
  foreach v_name in array array[
    'memorials','memorial_publications','media_items','render_jobs',
    'condolences','time_capsules','orders','profiles'
  ] loop
    if not (select c.relrowsecurity from pg_class c
            where c.oid=to_regclass('public.'||v_name)) then
      raise exception 'SOURCE_TABLE_RLS_DISABLED: %', v_name;
    end if;
    if exists (
      select 1 from pg_policies
      where schemaname='public' and tablename=v_name
        and cmd in ('SELECT','ALL')
        and roles && array['anon','public']::name[]
    ) then
      raise exception 'ANON_SOURCE_TABLE_POLICY_PRESENT: %', v_name;
    end if;
  end loop;

  -- Exact public column allowlists; internal IDs, ownership, PINs, payment,
  -- private paths, YouTube identifiers and moderation state stay hidden.
  select array_agg(column_name::text order by ordinal_position) into v_columns
  from information_schema.columns where table_schema='public' and table_name='public_memorial_profiles';
  if v_columns is distinct from array[
    'slug','category','full_name','birth_date','death_date','epitaph','biography',
    'cemetery_name','grave_lat','grave_lng','grave_sector_notes','photos',
    'has_private_video','published_at','family_links'
  ]::text[] then raise exception 'PUBLIC_PROFILE_COLUMN_ALLOWLIST_CHANGED: %',v_columns; end if;

  select array_agg(column_name::text order by ordinal_position) into v_columns
  from information_schema.columns where table_schema='public' and table_name='public_memorial_condolence_settings';
  if v_columns is distinct from array['slug','accepting_messages','revision']::text[] then
    raise exception 'PUBLIC_CONDOLENCE_SETTINGS_ALLOWLIST_CHANGED: %',v_columns;
  end if;

  select array_agg(column_name::text order by ordinal_position) into v_columns
  from information_schema.columns where table_schema='public' and table_name='public_memorial_condolences';
  if v_columns is distinct from array['slug','author_name','message','created_at','candle_lit']::text[] then
    raise exception 'PUBLIC_CONDOLENCE_ALLOWLIST_CHANGED: %',v_columns;
  end if;

  select array_agg(column_name::text order by ordinal_position) into v_columns
  from information_schema.columns where table_schema='public' and table_name='public_memorial_time_capsules';
  if v_columns is distinct from array['slug','title','message','unlock_date','released_at']::text[] then
    raise exception 'PUBLIC_TIME_CAPSULE_ALLOWLIST_CHANGED: %',v_columns;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema='public'
      and table_name in ('public_memorial_profiles','public_memorial_condolence_settings',
                         'public_memorial_condolences','public_memorial_time_capsules')
      and column_name in (
        'id','memorial_id','user_id','owner_id','access_pin','youtube_video_id',
        'youtube_video_url','youtube_unlisted_url','generated_video_url',
        'storage_path','public_storage_path','moderation_status','is_approved',
        'moderated_by','mp_payment_id','shipping_data','email'
      )
  ) then raise exception 'SENSITIVE_COLUMN_EXPOSED_BY_PUBLIC_VIEW'; end if;

  -- Consent and publication predicates remain in the owner-executed projections.
  v_definition := lower(pg_get_viewdef('inmemori_private.public_memorial_profiles'::regclass,true));
  foreach v_name in array array[
    'p.show_birth_date','p.show_death_date','p.show_epitaph','p.show_biography',
    'p.show_cemetery','p.show_gps','p.show_sector_notes','p.show_family_tree',
    'p.revoked_at is null','m.is_public = true','m.is_preview_draft = false',
    'm.published_at is not null','mi.public_visible = true','mi.upload_status = ''ready''',
    'l.status = ''approved''','op.show_family_tree'
  ] loop
    if position(v_name in v_definition)=0 then
      raise exception 'PROFILE_CONSENT_FILTER_MISSING: %',v_name;
    end if;
  end loop;

  v_definition := lower(pg_get_viewdef('inmemori_private.public_memorial_condolence_settings'::regclass,true));
  if position('p.show_condolences' in v_definition)=0
    or position('p.condolences_consent_at is not null' in v_definition)=0
    or position('p.revoked_at is null' in v_definition)=0
    or position('moderation_status' in v_definition)=0 then
    raise exception 'CONDOLENCE_SETTINGS_CONSENT_FILTER_MISSING';
  end if;

  v_definition := lower(pg_get_viewdef('inmemori_private.public_memorial_condolences'::regclass,true));
  foreach v_name in array array[
    'p.show_condolences = true','p.condolences_consent_at is not null',
    'p.revoked_at is null','c.moderation_status = ''approved''','c.is_approved = true'
  ] loop
    if position(v_name in v_definition)=0 then
      raise exception 'CONDOLENCE_PUBLICATION_FILTER_MISSING: %',v_name;
    end if;
  end loop;

  v_definition := lower(pg_get_viewdef('inmemori_private.public_memorial_time_capsules'::regclass,true));
  foreach v_name in array array[
    'tc.release_status = ''released''','tc.public_release_enabled = true',
    'tc.public_consent_at is not null','tc.unlock_date <= now()',
    'p.revoked_at is null','pl.slug = ''legado''',
    'mp_provider_status = ''approved''','time_capsule'
  ] loop
    if position(v_name in v_definition)=0 then
      raise exception 'TIME_CAPSULE_PUBLICATION_FILTER_MISSING: %',v_name;
    end if;
  end loop;

  -- Trigger-only SECURITY DEFINER functions are no longer RPC-callable.
  foreach v_name in array array[
    'public.handle_new_user()',
    'public.enforce_memorial_photo_limit()',
    'public.prevent_client_memorial_publication()'
  ] loop
    v_function := to_regprocedure(v_name);
    if v_function is null then raise exception 'TRIGGER_FUNCTION_MISSING: %',v_name; end if;
    if has_function_privilege('anon',v_function,'EXECUTE')
      or has_function_privilege('authenticated',v_function,'EXECUTE') then
      raise exception 'TRIGGER_FUNCTION_STILL_RPC_EXECUTABLE: %',v_name;
    end if;
    if not exists(select 1 from pg_trigger where tgfoid=v_function and not tgisinternal) then
      raise exception 'TRIGGER_FUNCTION_NO_LONGER_BOUND: %',v_name;
    end if;
  end loop;

  -- These eight authenticated RPCs remain available because each enforces auth.uid()
  -- and resource ownership internally; do not revoke their grants as a bulk fix.
  foreach v_name in array v_expected_functions loop
    v_function := to_regprocedure(v_name);
    if v_function is null or not has_function_privilege('authenticated',v_function,'EXECUTE')
      or has_function_privilege('anon',v_function,'EXECUTE') then
      raise exception 'AUTHENTICATED_RPC_GRANT_CONTRACT_MISMATCH: %',v_name;
    end if;
    if position('auth.uid()' in lower(pg_get_functiondef(v_function)))=0 then
      raise exception 'AUTHENTICATED_RPC_MISSING_SESSION_BINDING: %',v_name;
    end if;
  end loop;
end $$;

-- Exercise the four public views under actual client DB roles. Source tables remain
-- inaccessible to anon; the non-API projections supply only the curated view output.
set role anon;
select count(*) from public.public_memorial_profiles;
select count(*) from public.public_memorial_condolence_settings;
select count(*) from public.public_memorial_condolences;
select count(*) from public.public_memorial_time_capsules;
reset role;

set role authenticated;
select count(*) from public.public_memorial_profiles;
select count(*) from public.public_memorial_condolence_settings;
select count(*) from public.public_memorial_condolences;
select count(*) from public.public_memorial_time_capsules;
reset role;

select 'Migration 044 invoker views, whitelist, consent predicates and trigger/RPC grants: OK' as result;
