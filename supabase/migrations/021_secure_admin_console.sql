-- Hito 034: authorization explícita del panel administrativo, separación de propiedad y auditoría.
-- Versionada para revisión. No aplicar en Supabase remoto desde este hito.

create table public.admin_access_grants (
  user_id uuid primary key references auth.users(id) on delete restrict,
  access_level text not null check (access_level in ('admin','superadmin')),
  scope text not null check (scope in ('operations','global')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  reason_code text not null check (reason_code ~ '^[a-z][a-z0-9_]{2,39}$'),
  constraint admin_access_scope_matches_level check (
    (access_level='admin' and scope='operations') or
    (access_level='superadmin' and scope='global')
  )
);
create index admin_access_active_idx on public.admin_access_grants(access_level,scope)
  where revoked_at is null;
alter table public.admin_access_grants enable row level security;
revoke all on public.admin_access_grants from public,anon,authenticated;
grant select,insert,update on public.admin_access_grants to service_role;

-- Los administradores heredados solo se reconocen si su rol fue asignado por la configuración
-- confiable del trigger original, nunca por user_metadata. Superadmin requiere configuración
-- explícita independiente app.settings.superadmin_email.
insert into public.admin_access_grants(user_id,access_level,scope,reason_code)
select p.id,'admin','operations','legacy_admin_bootstrap'
from public.profiles p
join auth.users u on u.id=p.id and u.email_confirmed_at is not null
where p.role='admin'
on conflict(user_id) do nothing;

do $$
declare configured_superadmin text;
begin
  configured_superadmin:=lower(coalesce(current_setting('app.settings.superadmin_email',true),''));
  if configured_superadmin<>'' then
    insert into public.admin_access_grants(user_id,access_level,scope,reason_code)
    select u.id,'superadmin','global','configured_superadmin_bootstrap'
    from auth.users u where lower(u.email)=configured_superadmin and u.email_confirmed_at is not null
    on conflict(user_id) do update
      set access_level='superadmin',scope='global',revoked_at=null,reason_code='configured_superadmin_bootstrap';
  end if;
end $$;

create or replace function public.bootstrap_platform_admin_access()
returns trigger language plpgsql security definer set search_path=public,auth as $$
declare
  configured_admin text;
  configured_superadmin text;
  granted_level text;
  granted_scope text;
  granted_reason text;
begin
  configured_admin:=lower(coalesce(current_setting('app.settings.admin_email',true),''));
  configured_superadmin:=lower(coalesce(current_setting('app.settings.superadmin_email',true),''));
  if new.email_confirmed_at is not null and lower(coalesce(new.email,''))=configured_superadmin and configured_superadmin<>'' then
    insert into public.admin_access_grants(user_id,access_level,scope,reason_code)
    values(new.id,'superadmin','global','configured_superadmin_bootstrap')
    on conflict(user_id) do update set access_level='superadmin',scope='global',revoked_at=null,reason_code='configured_superadmin_bootstrap';
    granted_level:='superadmin'; granted_scope:='global'; granted_reason:='configured_superadmin_bootstrap';
  elsif new.email_confirmed_at is not null and lower(coalesce(new.email,''))=configured_admin and configured_admin<>'' then
    insert into public.admin_access_grants(user_id,access_level,scope,reason_code)
    values(new.id,'admin','operations','configured_admin_bootstrap')
    on conflict(user_id) do nothing;
    granted_level:='admin'; granted_scope:='operations'; granted_reason:='configured_admin_bootstrap';
  end if;
  if granted_level is not null then
    insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
    values(new.id,'admin_access.bootstrapped','user_access',new.id,
      jsonb_build_object('access_level',granted_level,'scope',granted_scope,'reason_code',granted_reason));
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_platform_admin_access on auth.users;
create trigger on_auth_user_platform_admin_access
after insert or update of email_confirmed_at on auth.users for each row execute function public.bootstrap_platform_admin_access();
revoke all on function public.bootstrap_platform_admin_access() from public,anon,authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.admin_access_grants g
    where g.user_id=auth.uid() and g.revoked_at is null
      and g.access_level in ('admin','superadmin')
      and g.scope in ('operations','global')
  );
$$;
create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.admin_access_grants g
    where g.user_id=auth.uid() and g.revoked_at is null
      and g.access_level='superadmin' and g.scope='global'
  );
$$;
revoke all on function public.is_admin() from public,anon;
revoke all on function public.is_superadmin() from public,anon;
grant execute on function public.is_admin() to authenticated,service_role;
grant execute on function public.is_superadmin() to authenticated,service_role;

create or replace function public.get_current_admin_access()
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('access_level',g.access_level,'scope',g.scope,'granted_at',g.granted_at)
  from public.admin_access_grants g
  where g.user_id=auth.uid() and g.revoked_at is null
  limit 1;
$$;
revoke all on function public.get_current_admin_access() from public,anon;
grant execute on function public.get_current_admin_access() to authenticated;

create table public.admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action ~ '^[a-z][a-z0-9_.]{2,79}$'),
  target_type text not null check (target_type in ('order','user_access','platform')),
  target_id uuid,
  details jsonb not null default '{}'::jsonb check (
    jsonb_typeof(details)='object' and octet_length(details::text)<=1024
  ),
  created_at timestamptz not null default now()
);
create index admin_audit_actor_created_idx on public.admin_audit_events(actor_id,created_at desc);
create index admin_audit_target_created_idx on public.admin_audit_events(target_type,target_id,created_at desc);
alter table public.admin_audit_events enable row level security;
revoke all on public.admin_audit_events from public,anon,authenticated;
grant select,insert on public.admin_audit_events to service_role;

insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
select user_id,'admin_access.bootstrapped','user_access',user_id,
       jsonb_build_object('access_level',access_level,'scope',scope,'reason_code',reason_code)
from public.admin_access_grants
where reason_code in ('legacy_admin_bootstrap','configured_superadmin_bootstrap');


-- Las funciones de consulta/gestión de acceso son server-only; actor_id se verifica contra
-- el registro explícito, no contra JWT metadata ni parámetros de rol del navegador.
create or replace function public.grant_platform_admin_access(
  p_actor_id uuid,p_target_id uuid,p_access_level text,p_reason_code text
) returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  actor_grant public.admin_access_grants;
begin
  if p_actor_id is null or p_target_id is null or p_actor_id=p_target_id
     or p_access_level not in ('admin','superadmin')
     or p_reason_code is null or p_reason_code !~ '^[a-z][a-z0-9_]{2,39}$' then
    raise exception 'ADMIN_ACCESS_INPUT_INVALID';
  end if;
  select * into actor_grant from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null and access_level='superadmin' and scope='global'
    for update;
  if not found then raise exception 'ADMIN_SUPERADMIN_REQUIRED'; end if;
  if not exists(select 1 from auth.users where id=p_target_id) then raise exception 'ADMIN_TARGET_NOT_FOUND'; end if;
  insert into public.admin_access_grants(user_id,access_level,scope,granted_by,reason_code)
  values(p_target_id,p_access_level,case when p_access_level='superadmin' then 'global' else 'operations' end,p_actor_id,p_reason_code)
  on conflict(user_id) do update set
    access_level=excluded.access_level,scope=excluded.scope,granted_by=excluded.granted_by,
    granted_at=now(),revoked_at=null,reason_code=excluded.reason_code;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'admin_access.granted','user_access',p_target_id,
    jsonb_build_object('access_level',p_access_level,'reason_code',p_reason_code));
  return jsonb_build_object('granted',true,'access_level',p_access_level,'scope',case when p_access_level='superadmin' then 'global' else 'operations' end);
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
  if not exists(select 1 from public.admin_access_grants where user_id=p_actor_id and revoked_at is null and access_level='superadmin' and scope='global' for update) then
    raise exception 'ADMIN_SUPERADMIN_REQUIRED';
  end if;
  select * into target from public.admin_access_grants where user_id=p_target_id and revoked_at is null for update;
  if not found then raise exception 'ADMIN_ACCESS_NOT_FOUND'; end if;
  update public.admin_access_grants set revoked_at=now(),reason_code=p_reason_code where user_id=p_target_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'admin_access.revoked','user_access',p_target_id,
    jsonb_build_object('previous_access_level',target.access_level,'reason_code',p_reason_code));
  return jsonb_build_object('revoked',true);
end $$;
revoke all on function public.revoke_platform_admin_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.revoke_platform_admin_access(uuid,uuid,text) to service_role;

-- Auditoría de administración operativa y transición de logística: nunca marca pagos.
create or replace function public.admin_advance_order_fulfillment(
  p_actor_id uuid,p_order_id uuid,p_next_status text,p_tracking_code text default null
) returns jsonb language plpgsql security definer set search_path=public as $$
declare order_row public.orders;
begin
  if p_actor_id is null or p_order_id is null or p_next_status not in ('printed','shipped') then
    raise exception 'ADMIN_ORDER_ACTION_INVALID';
  end if;
  if not exists(select 1 from public.admin_access_grants where user_id=p_actor_id and revoked_at is null and access_level in ('admin','superadmin')) then
    raise exception 'ADMIN_ACCESS_REQUIRED';
  end if;
  if p_next_status='shipped' and (p_tracking_code is null or char_length(btrim(p_tracking_code)) not between 3 and 80) then
    raise exception 'ADMIN_TRACKING_REQUIRED';
  end if;
  if p_next_status='printed' and p_tracking_code is not null then raise exception 'ADMIN_TRACKING_NOT_ALLOWED'; end if;
  select * into order_row from public.orders where id=p_order_id for update;
  if not found then raise exception 'ADMIN_ORDER_NOT_FOUND'; end if;
  if order_row.paid_at is null or order_row.mp_payment_id is null or order_row.mp_provider_status is distinct from 'approved' then
    raise exception 'ADMIN_ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  if not ((order_row.status='ready_to_print' and p_next_status='printed') or
          (order_row.status='printed' and p_next_status='shipped')) then
    raise exception 'ADMIN_ORDER_TRANSITION_INVALID';
  end if;
  update public.orders set status=p_next_status,
    tracking_code=case when p_next_status='shipped' then btrim(p_tracking_code) else tracking_code end
  where id=p_order_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'order.fulfillment.'||p_next_status,'order',p_order_id,
    jsonb_build_object('previous_status',order_row.status,'next_status',p_next_status,'tracking_suffix',
      case when p_tracking_code is null then null else right(btrim(p_tracking_code),4) end));
  return jsonb_build_object('order_id',p_order_id,'status',p_next_status);
end $$;
revoke all on function public.admin_advance_order_fulfillment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_advance_order_fulfillment(uuid,uuid,text,text) to service_role;

-- Quitar el permiso administrativo heredado de edición sobre perfiles, precios y contenido del memorial.
drop policy if exists profiles_read_self_admin on public.profiles;
drop policy if exists profiles_update_self_admin on public.profiles;
create policy profiles_read_self on public.profiles for select to authenticated using(id=auth.uid());
create policy profiles_update_self on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());

drop policy if exists plans_admin_all on public.plans;
create policy plans_service_managed on public.plans for select to anon,authenticated using(true);

drop policy if exists orders_admin_all on public.orders;
revoke update,delete on public.orders from authenticated;
grant select,insert on public.orders to authenticated;

drop policy if exists memorials_update_owner_admin on public.memorials;
create policy memorials_update_owner_only on public.memorials for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists memorials_delete_admin on public.memorials;

drop policy if exists media_update_owner on public.media_items;
create policy media_update_owner_only on public.media_items for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists media_delete_owner on public.media_items;
create policy media_delete_owner_only on public.media_items for delete to authenticated using(owner_id=auth.uid());

-- Los administradores consultan resúmenes operativos a través de endpoints server-side.
-- No reciben acceso directo a contenido privado, consentimiento ni mensajes.

-- El panel consulta estos recursos a través de APIs autenticadas con service_role.
-- El rol admin no obtiene acceso directo a filas privadas ni a datos de envío/pago completos.
drop policy if exists orders_read_related on public.orders;
drop policy if exists orders_admin_read on public.orders;
create policy orders_read_owner_only on public.orders
  for select to authenticated using(user_id=auth.uid());

drop policy if exists memorials_read_public_owner on public.memorials;
drop policy if exists memorials_read_owner_only on public.memorials;
create policy memorials_read_public_owner_only on public.memorials
  for select to authenticated using(
    (is_public and not is_preview_draft and published_at is not null) or user_id=auth.uid()
  );

drop policy if exists render_jobs_read_owner on public.render_jobs;
create policy render_jobs_read_owner_only on public.render_jobs
  for select to authenticated using(
    exists(select 1 from public.memorials m where m.id=memorial_id and m.user_id=auth.uid())
  );

drop policy if exists media_read_public_owner on public.media_items;
drop policy if exists media_read_owner_only on public.media_items;
create policy media_read_public_owner_only on public.media_items
  for select to authenticated using(
    exists(select 1 from public.memorials m where m.id=memorial_id and
      ((m.is_public and not m.is_preview_draft and m.published_at is not null) or m.user_id=auth.uid()))
  );

drop policy if exists memorial_public_admin_insert on storage.objects;
