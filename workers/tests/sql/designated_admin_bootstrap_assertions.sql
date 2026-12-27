-- CI-only contract for the designated platform administrator bootstrap.
-- The fixture is inserted before the timestamped migrations to model an existing Auth account.

do $designated_admin_backfill$
declare
  profile_role text;
  grant_row public.admin_access_grants;
  handler_definition text;
begin
  select role into profile_role
  from public.profiles
  where id='11111111-1111-4111-8111-111111111111';
  if profile_role is distinct from 'admin' then
    raise exception 'DESIGNATED_ADMIN_PROFILE_BACKFILL_FAILED';
  end if;

  select * into grant_row
  from public.admin_access_grants
  where user_id='11111111-1111-4111-8111-111111111111';
  if not found or grant_row.access_level <> 'admin' or grant_row.scope <> 'global'
     or grant_row.revoked_at is not null
     or grant_row.reason_code <> 'designated_owner_bootstrap'
     or grant_row.granted_by is not null then
    raise exception 'DESIGNATED_ADMIN_GLOBAL_GRANT_BACKFILL_FAILED';
  end if;

  select pg_get_functiondef('public.handle_new_user()'::regprocedure)
    into handler_definition;
  if position('DESIGNATED_OWNER_BOOTSTRAP' in upper(handler_definition))=0
     or position('SCOPE' in upper(handler_definition))=0
     or position('GLOBAL' in upper(handler_definition))=0
     or not exists(
       select 1 from pg_trigger
       where tgrelid='auth.users'::regclass
         and tgname='on_auth_user_created' and not tgisinternal
     ) then
    raise exception 'DESIGNATED_ADMIN_NEW_USER_TRIGGER_MISSING';
  end if;
end $designated_admin_backfill$;

-- Recreate the same identity after the backfill check to exercise the future-signup trigger.
delete from public.admin_access_grants
where user_id='11111111-1111-4111-8111-111111111111';
delete from auth.users
where id='11111111-1111-4111-8111-111111111111';

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values(
  '11111111-1111-4111-8111-111111111111',
  'mario.tony.gomez81@gmail.com',
  now(),
  '{"full_name":"Designated Admin CI","role":"user"}'::jsonb
);

do $designated_admin_signup$
begin
  if (select role from public.profiles where id='11111111-1111-4111-8111-111111111111') is distinct from 'admin'
     or not exists(
       select 1 from public.admin_access_grants
       where user_id='11111111-1111-4111-8111-111111111111'
         and access_level='admin' and scope='global' and revoked_at is null
         and reason_code='designated_owner_bootstrap'
     ) then
    raise exception 'DESIGNATED_ADMIN_NEW_USER_BOOTSTRAP_FAILED';
  end if;
end $designated_admin_signup$;

-- Client-controlled metadata must never promote an ordinary account.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values(
  '22222222-2222-4222-8222-222222222222',
  'ordinary-user-ci@example.invalid',
  now(),
  '{"full_name":"Ordinary User","role":"admin","access_level":"admin","scope":"global"}'::jsonb
);

do $ordinary_user_guard$
begin
  if (select role from public.profiles where id='22222222-2222-4222-8222-222222222222') is distinct from 'user'
     or exists(select 1 from public.admin_access_grants where user_id='22222222-2222-4222-8222-222222222222') then
    raise exception 'CLIENT_METADATA_ADMIN_ESCALATION';
  end if;
end $ordinary_user_guard$;
