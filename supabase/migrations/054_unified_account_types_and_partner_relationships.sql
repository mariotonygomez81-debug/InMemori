-- Hito 079: un único modelo de cuentas (Usuario / Administrador) y relaciones B2B separadas.
-- Aditiva, transaccional y versionada. No aplicar en Supabase remoto sin autorización expresa.

create table public.partner_accounts (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  partner_code text not null unique check (partner_code=btrim(partner_code) and char_length(partner_code)>=2),
  commission_rate numeric(5,4) not null default 0.20 check (commission_rate between 0 and 1),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_accounts_active_idx on public.partner_accounts(active,created_at desc);
alter table public.partner_accounts enable row level security;
revoke all on public.partner_accounts from public,anon,authenticated;
grant select on public.partner_accounts to authenticated;
grant select,insert,update,delete on public.partner_accounts to service_role;
create policy partner_accounts_read_self on public.partner_accounts
  for select to authenticated using (user_id=auth.uid());

-- Convertir la antigua etiqueta de perfil Partner en una relación comercial.
insert into public.partner_accounts(user_id,partner_code,commission_rate)
select id,coalesce(nullif(btrim(partner_code),''),'legacy_'||replace(id::text,'-','')),coalesce(commission_rate,0.20)
from public.profiles
where role='partner'
on conflict(user_id) do update set
  partner_code=excluded.partner_code,
  commission_rate=excluded.commission_rate;

create or replace function public.is_active_partner(p_user_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.partner_accounts pa
    where pa.user_id=p_user_id and pa.active);
$$;
revoke all on function public.is_active_partner(uuid) from public,anon,authenticated;
grant execute on function public.is_active_partner(uuid) to service_role;

-- La columna role expresa exclusivamente el tipo de cuenta, nunca la relación B2B.
do $$
declare constraint_row record;
begin
  for constraint_row in
    select conname from pg_constraint
    where conrelid='public.profiles'::regclass and contype='c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I',constraint_row.conname);
  end loop;
end $$;
update public.profiles set role='user' where role='partner';
alter table public.profiles add constraint profiles_account_type_check
  check (role in ('user','admin'));

-- Las políticas y RPC B2B consultan la relación comercial, no un tercer tipo de cuenta.
drop policy if exists partner_counter_intakes_read_own on public.partner_counter_intakes;
create policy partner_counter_intakes_read_own on public.partner_counter_intakes
  for select to authenticated
  using (partner_id=auth.uid() and exists(select 1 from public.partner_accounts pa where pa.user_id=auth.uid() and pa.active));

do $$
declare definition text;
begin
  select pg_get_functiondef('public.issue_partner_counter_intake_claim(uuid,uuid,text,timestamptz)'::regprocedure)
    into definition;
  definition:=replace(definition,
    'where id=p_partner_id and role=''partner''',
    'where id=p_partner_id and public.is_active_partner(id)');
  execute definition;

  select pg_get_functiondef('public.claim_partner_counter_intake(text,uuid,uuid,text,integer)'::regprocedure)
    into definition;
  definition:=replace(definition,
    'where id=intake_row.partner_id and role=''partner''',
    'where id=intake_row.partner_id and public.is_active_partner(id)');
  definition:=replace(definition,'partner_row public.profiles;','partner_row public.partner_accounts;');
  definition:=replace(definition,'select * into partner_row from public.profiles','select * into partner_row from public.partner_accounts');
  definition:=replace(definition,'where id=intake_row.partner_id and public.is_active_partner(id);',
    'where user_id=intake_row.partner_id and active;');
  execute definition;

  select pg_get_functiondef('public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text)'::regprocedure)
    into definition;
  definition:=replace(definition,
    'p.role=''partner''',
    'public.is_active_partner(p.id)');
  definition:=replace(definition,'select 1 from public.profiles p','select 1 from public.partner_accounts pa');
  definition:=replace(definition,'where p.id=p_partner_id and public.is_active_partner(p.id)',
    'where pa.user_id=p_partner_id and pa.active');
  definition:=replace(definition,'p.partner_code','pa.partner_code');
  execute definition;

  select pg_get_functiondef('public.get_partner_commission_summary(uuid)'::regprocedure)
    into definition;
  definition:=replace(definition,
    'p.role=''partner''',
    'public.is_active_partner(p.id)');
  definition:=replace(definition,'select 1 from public.profiles p','select 1 from public.partner_accounts pa');
  definition:=replace(definition,'where p.id=p_partner_id and public.is_active_partner(p.id)',
    'where pa.user_id=p_partner_id and pa.active');
  execute definition;
end $$;

-- Eliminar los atributos comerciales duplicados del perfil: partner_accounts es la fuente canónica.
alter table public.profiles drop column if exists partner_code;
alter table public.profiles drop column if exists commission_rate;

-- Convertir todos los grants administrativos al único tipo "admin" sin cambiar su alcance.
alter table public.admin_access_grants drop constraint if exists admin_access_scope_matches_level;
alter table public.admin_access_grants drop constraint if exists admin_access_grants_access_level_check;
update public.admin_access_grants set access_level='admin' where access_level='superadmin';
alter table public.admin_access_grants
  add constraint admin_access_grants_access_level_check check (access_level='admin'),
  add constraint admin_access_scope_check check (scope in ('operations','global'));

-- El tipo de cuenta administrativa refleja una concesión activa; los privilegios siguen viniendo del grant.
update public.profiles p set role='user'
where p.role='admin' and not exists (
  select 1 from public.admin_access_grants g where g.user_id=p.id and g.revoked_at is null
);
update public.profiles p set role='admin'
where exists (select 1 from public.admin_access_grants g where g.user_id=p.id and g.revoked_at is null);

create or replace function public.guard_profile_account_type_change()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.role is distinct from old.role
     and current_user <> (
       select pg_get_userbyid(relowner) from pg_class where oid='public.profiles'::regclass
     ) then
    raise exception 'PROFILE_ACCOUNT_TYPE_CHANGE_FORBIDDEN';
  end if;
  return new;
end $$;
revoke all on function public.guard_profile_account_type_change() from public,anon,authenticated,service_role;
drop trigger if exists profiles_account_type_guard on public.profiles;
create trigger profiles_account_type_guard
before update of role on public.profiles
for each row execute function public.guard_profile_account_type_change();

-- Actualizar las funciones históricas de autorización conservando alcance y facultades.
do $$
declare item record; definition text;
begin
  for item in
    select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f' and p.proname<>'is_superadmin'
      and pg_get_functiondef(p.oid) ilike '%superadmin%'
  loop
    definition:=pg_get_functiondef(item.oid);
    definition:=replace(definition,
      'g.access_level=''superadmin'' and g.scope=''global''',
      'g.access_level=''admin'' and g.scope=''global''');
    definition:=replace(definition,
      'g.access_level = ''superadmin'' and g.scope = ''global''',
      'g.access_level = ''admin'' and g.scope = ''global''');
    definition:=replace(definition,
      '(g.access_level=''admin'' and g.scope=''operations'') or (g.access_level=''superadmin'' and g.scope=''global'')',
      'g.access_level=''admin'' and g.scope in (''operations'',''global'')');
    definition:=replace(definition,
      '(access_level = ''admin'' and scope = ''operations'') or (access_level = ''superadmin'' and scope = ''global'')',
      'access_level = ''admin'' and scope in (''operations'',''global'')');
    definition:=replace(definition,
      'access_level in (''admin'',''superadmin'')','access_level=''admin''');
    definition:=replace(definition,
      'g.access_level in (''admin'',''superadmin'')','g.access_level=''admin''');
    definition:=replace(definition,'access_level=''superadmin''','access_level=''admin''');
    definition:=replace(definition,'access_level = ''superadmin''','access_level = ''admin''');
    definition:=replace(definition,'SUPERADMIN_REQUIRED','GLOBAL_ADMIN_REQUIRED');
    definition:=replace(definition,'SUPERADMIN','GLOBAL_ADMIN');
    definition:=replace(definition,'superadmin','global_admin');
    execute definition;
  end loop;
end $$;

drop function if exists public.is_superadmin();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.admin_access_grants g
    where g.user_id=auth.uid() and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global'));
$$;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated,service_role;

-- El bootstrap automático crea únicamente administradores operativos.
create or replace function public.bootstrap_platform_admin_access()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare configured_admin text;
begin
  configured_admin:=lower(coalesce(current_setting('app.settings.admin_email',true),''));
  if new.email_confirmed_at is not null and configured_admin<>''
     and lower(coalesce(new.email,''))=configured_admin then
    insert into public.admin_access_grants(user_id,access_level,scope,reason_code)
    values(new.id,'admin','operations','configured_admin_bootstrap')
    on conflict(user_id) do nothing;
    update public.profiles set role='admin' where id=new.id;
    insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
    values(new.id,'admin_access.bootstrapped','user_access',new.id,
      jsonb_build_object('access_level','admin','scope','operations','reason_code','configured_admin_bootstrap'));
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_platform_admin_access on auth.users;
create trigger on_auth_user_platform_admin_access
after insert or update of email_confirmed_at on auth.users
for each row execute function public.bootstrap_platform_admin_access();
revoke all on function public.bootstrap_platform_admin_access() from public,anon,authenticated;

-- Solo un administrador con alcance global puede conceder o revocar accesos administrativos.
drop function if exists public.grant_platform_admin_access(uuid,uuid,text,text);
create or replace function public.grant_platform_admin_access(
  p_actor_id uuid,p_target_id uuid,p_scope text,p_reason_code text
) returns jsonb language plpgsql security definer set search_path=public,auth as $$
begin
  if p_actor_id is null or p_target_id is null or p_actor_id=p_target_id
     or p_scope not in ('operations','global')
     or p_reason_code is null or p_reason_code !~ '^[a-z][a-z0-9_]{2,39}$' then
    raise exception 'ADMIN_ACCESS_INPUT_INVALID';
  end if;
  perform 1 from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null
      and access_level='admin' and scope='global' for update;
  if not found then raise exception 'ADMIN_GLOBAL_SCOPE_REQUIRED'; end if;
  if not exists(select 1 from auth.users where id=p_target_id) then
    raise exception 'ADMIN_TARGET_NOT_FOUND';
  end if;
  insert into public.admin_access_grants(user_id,access_level,scope,granted_by,reason_code)
  values(p_target_id,'admin',p_scope,p_actor_id,p_reason_code)
  on conflict(user_id) do update set access_level='admin',scope=excluded.scope,
    granted_by=excluded.granted_by,granted_at=now(),revoked_at=null,reason_code=excluded.reason_code;
  update public.profiles set role='admin' where id=p_target_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'admin_access.granted','user_access',p_target_id,
    jsonb_build_object('access_level','admin','scope',p_scope,'reason_code',p_reason_code));
  return jsonb_build_object('granted',true,'access_level','admin','scope',p_scope);
end $$;
revoke all on function public.grant_platform_admin_access(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.grant_platform_admin_access(uuid,uuid,text,text) to service_role;

create or replace function public.revoke_platform_admin_access(
  p_actor_id uuid,p_target_id uuid,p_reason_code text
) returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare target public.admin_access_grants;
begin
  if p_actor_id is null or p_target_id is null or p_actor_id=p_target_id
     or p_reason_code is null or p_reason_code !~ '^[a-z][a-z0-9_]{2,39}$' then
    raise exception 'ADMIN_ACCESS_INPUT_INVALID';
  end if;
  perform 1 from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null
      and access_level='admin' and scope='global' for update;
  if not found then raise exception 'ADMIN_GLOBAL_SCOPE_REQUIRED'; end if;
  select * into target from public.admin_access_grants
    where user_id=p_target_id and revoked_at is null for update;
  if not found then raise exception 'ADMIN_ACCESS_NOT_FOUND'; end if;
  update public.admin_access_grants set revoked_at=now(),reason_code=p_reason_code
    where user_id=p_target_id;
  update public.profiles set role='user' where id=p_target_id
    and not exists(select 1 from public.admin_access_grants g where g.user_id=p_target_id and g.revoked_at is null);
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'admin_access.revoked','user_access',p_target_id,
    jsonb_build_object('previous_scope',target.scope,'reason_code',p_reason_code));
  return jsonb_build_object('revoked',true);
end $$;
revoke all on function public.revoke_platform_admin_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.revoke_platform_admin_access(uuid,uuid,text) to service_role;

comment on table public.partner_accounts is
  'Relaciones comerciales B2B habilitadas; no representa un tipo de cuenta ni un rol de autenticación.';
comment on column public.profiles.role is
  'Tipo de cuenta: user o admin. Las capacidades comerciales B2B viven en partner_accounts.';
