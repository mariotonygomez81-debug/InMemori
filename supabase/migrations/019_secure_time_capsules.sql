-- Hito 032: cápsulas del tiempo con liberación controlada por reloj del servidor y consentimiento público independiente.
-- Versionada para CI/revisión. No aplicar a Supabase remoto desde este hito.

alter table public.time_capsules
  add column if not exists release_status text not null default 'locked'
    check (release_status in ('locked','released','withdrawn')),
  add column if not exists public_release_enabled boolean not null default false,
  add column if not exists public_consent_at timestamptz,
  add column if not exists released_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- El contenido deja de ser legible directamente por anon/authenticated incluso después de unlock_date.
drop policy if exists capsules_read_owner_or_released on public.time_capsules;
drop policy if exists capsules_insert_owner on public.time_capsules;
drop policy if exists capsules_update_owner on public.time_capsules;
drop policy if exists capsules_delete_owner on public.time_capsules;
revoke all on public.time_capsules from public,anon,authenticated;
grant select,insert,update,delete on public.time_capsules to service_role;

create table if not exists public.time_capsule_events (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid references public.time_capsules(id) on delete set null,
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('created','updated','public_consent_granted','public_consent_withdrawn','released','publication_revoked','deleted')),
  event_at timestamptz not null default now(),
  event_data jsonb not null default '{}'::jsonb
);
create index if not exists time_capsule_events_memorial_idx
  on public.time_capsule_events(memorial_id,event_at desc);
alter table public.time_capsule_events enable row level security;
revoke all on public.time_capsule_events from public,anon,authenticated;
grant select,insert on public.time_capsule_events to service_role;

create or replace function public.guard_time_capsule_server_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    if tg_op='INSERT' then
      raise exception 'TIME_CAPSULE_SERVER_API_REQUIRED';
    end if;
    if new.release_status is distinct from old.release_status
      or new.public_release_enabled is distinct from old.public_release_enabled
      or new.public_consent_at is distinct from old.public_consent_at
      or new.released_at is distinct from old.released_at
      or new.owner_id is distinct from old.owner_id
      or new.memorial_id is distinct from old.memorial_id then
      raise exception 'TIME_CAPSULE_SERVER_FIELDS_ONLY';
    end if;
  end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists time_capsule_server_fields on public.time_capsules;
create trigger time_capsule_server_fields
before insert or update on public.time_capsules
for each row execute function public.guard_time_capsule_server_fields();
revoke all on function public.guard_time_capsule_server_fields() from public,anon,authenticated;

-- Alta atómica: el cupo por memorial y la elegibilidad del plan se verifican bajo bloqueo transaccional.
create or replace function public.create_time_capsule_secure(
  p_memorial_id uuid,p_owner_id uuid,p_title text,p_message text,p_unlock_date timestamptz
) returns jsonb language plpgsql security definer set search_path=public as $capsule$
declare
  v_memorial public.memorials%rowtype;
  v_order public.orders%rowtype;
  v_plan public.plans%rowtype;
  v_capsule public.time_capsules%rowtype;
  v_count integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 100
    or p_message is null or char_length(btrim(p_message)) not between 1 and 5000 then
    raise exception 'TIME_CAPSULE_CONTENT_INVALID';
  end if;
  if p_unlock_date is null or p_unlock_date < now()+interval '1 hour'
    or p_unlock_date > now()+interval '36525 days' then
    raise exception 'TIME_CAPSULE_UNLOCK_DATE_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_memorial_id::text,0));
  select * into v_memorial from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or v_memorial.order_id is null then raise exception 'TIME_CAPSULE_NOT_OWNED_OR_PAID'; end if;
  select * into v_order from public.orders where id=v_memorial.order_id and user_id=p_owner_id;
  if not found or v_order.status not in ('paid','queued_render','ready_to_print','printed','shipped')
    or v_order.paid_at is null or v_order.mp_payment_id is null or v_order.mp_provider_status<>'approved' then
    raise exception 'TIME_CAPSULE_PAYMENT_NOT_APPROVED';
  end if;
  select * into v_plan from public.plans where id=v_order.plan_id;
  if not found or v_plan.slug<>'legado' or coalesce((v_plan.features->>'time_capsule')::boolean,false)=false
    or v_order.amount_ars<>v_plan.price_ars then raise exception 'TIME_CAPSULE_PLAN_NOT_ELIGIBLE'; end if;
  select count(*) into v_count from public.time_capsules where memorial_id=p_memorial_id and owner_id=p_owner_id;
  if v_count>=10 then raise exception 'TIME_CAPSULE_LIMIT_REACHED'; end if;
  insert into public.time_capsules(memorial_id,owner_id,title,message,unlock_date,release_status,public_release_enabled)
  values(p_memorial_id,p_owner_id,btrim(p_title),btrim(p_message),p_unlock_date,'locked',false)
  returning * into v_capsule;
  insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
  values(v_capsule.id,p_memorial_id,p_owner_id,'created');
  return to_jsonb(v_capsule);
end;
$capsule$;
revoke all on function public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz) to service_role;

-- Consentimiento atómico con la revocación del perfil: ambos flujos bloquean primero la fila del memorial.
create or replace function public.set_time_capsule_public_consent(
  p_capsule_id uuid,p_memorial_id uuid,p_owner_id uuid,p_enabled boolean
) returns jsonb language plpgsql security definer set search_path=public as $consent$
declare v_memorial public.memorials%rowtype; v_capsule public.time_capsules%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into v_memorial from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_OWNED'; end if;
  select * into v_capsule from public.time_capsules
    where id=p_capsule_id and memorial_id=p_memorial_id and owner_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_FOUND'; end if;
  if p_enabled then
    if not v_memorial.is_public or v_memorial.is_preview_draft or v_memorial.published_at is null
      or not exists(select 1 from public.memorial_publications p
        where p.memorial_id=p_memorial_id and p.owner_id=p_owner_id and p.revoked_at is null)
      or not exists(
        select 1 from public.orders o join public.plans pl on pl.id=o.plan_id
        where o.id=v_memorial.order_id and o.user_id=p_owner_id
          and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
          and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
          and o.amount_ars=pl.price_ars and pl.slug='legado'
          and coalesce((pl.features->>'time_capsule')::boolean,false)
      ) then
      raise exception 'TIME_CAPSULE_PUBLICATION_REQUIRED';
    end if;
    update public.time_capsules set public_release_enabled=true,public_consent_at=now(),
      release_status=case when release_status='withdrawn' then 'locked' else release_status end
      where id=p_capsule_id;
    insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
      values(p_capsule_id,p_memorial_id,p_owner_id,'public_consent_granted');
  else
    update public.time_capsules set public_release_enabled=false,public_consent_at=null,release_status='withdrawn'
      where id=p_capsule_id;
    insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
      values(p_capsule_id,p_memorial_id,p_owner_id,'public_consent_withdrawn');
  end if;
  return jsonb_build_object('updated',true,'public_release_enabled',p_enabled);
end;
$consent$;
revoke all on function public.set_time_capsule_public_consent(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_time_capsule_public_consent(uuid,uuid,uuid,boolean) to service_role;

-- Vista pública de lista blanca: no incluye IDs, owner_id, memorial_id ni cápsulas bloqueadas.
create or replace view public.public_memorial_time_capsules
with (security_barrier=true) as
select m.slug,tc.title,tc.message,tc.unlock_date,tc.released_at
from public.time_capsules tc
join public.memorials m on m.id=tc.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where tc.release_status='released'
  and tc.public_release_enabled=true
  and tc.public_consent_at is not null
  and tc.unlock_date <= now()
  and m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null
  and exists(
    select 1 from public.orders o join public.plans pl on pl.id=o.plan_id
    where o.id=m.order_id and o.user_id=m.user_id
      and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
      and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
      and o.amount_ars=pl.price_ars and pl.slug='legado'
      and coalesce((pl.features->>'time_capsule')::boolean,false)
  );
revoke all on public.public_memorial_time_capsules from public;
grant select on public.public_memorial_time_capsules to anon,authenticated;

-- Liberación por lotes usando exclusivamente el reloj de PostgreSQL. Solo service_role puede invocarla.
create or replace function public.release_due_time_capsules(p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ids uuid[]; v_count integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit < 1 or p_limit > 500 then raise exception 'TIME_CAPSULE_BATCH_LIMIT_INVALID'; end if;
  with due as (
    select tc.id
    from public.time_capsules tc
    join public.memorials m on m.id=tc.memorial_id
    join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
    where tc.release_status='locked'
      and tc.public_release_enabled=true and tc.public_consent_at is not null
      and tc.unlock_date <= now()
      and m.is_public=true and m.is_preview_draft=false and m.published_at is not null
      and p.revoked_at is null
      and exists(
        select 1 from public.orders o join public.plans pl on pl.id=o.plan_id
        where o.id=m.order_id and o.user_id=m.user_id
          and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
          and o.paid_at is not null and o.mp_payment_id is not null and o.mp_provider_status='approved'
          and o.amount_ars=pl.price_ars and pl.slug='legado'
          and coalesce((pl.features->>'time_capsule')::boolean,false)
      )
    order by tc.unlock_date,tc.created_at
    for update of tc skip locked
    limit p_limit
  ), released as (
    update public.time_capsules tc
      set release_status='released',released_at=now(),updated_at=now()
    from due where tc.id=due.id
    returning tc.id,tc.memorial_id,tc.owner_id
  ), events as (
    insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
    select id,memorial_id,owner_id,'released' from released
    returning id
  )
  select coalesce(array_agg(id),array[]::uuid[]) into v_ids from released;
  v_count:=coalesce(array_length(v_ids,1),0);
  return jsonb_build_object('released_count',v_count,'capsule_ids',to_jsonb(v_ids));
end;
$$;
revoke all on function public.release_due_time_capsules(integer) from public,anon,authenticated;
grant execute on function public.release_due_time_capsules(integer) to service_role;

-- Al retirar la publicación completa se revocan consentimientos y cápsulas públicas.
create or replace function public.withdraw_time_capsules_on_unpublish()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_capsule record;
begin
  if old.revoked_at is null and new.revoked_at is not null then
    for v_capsule in
      update public.time_capsules
        set public_release_enabled=false,public_consent_at=null,release_status='withdrawn',updated_at=now()
      where memorial_id=new.memorial_id and owner_id=new.owner_id
        and (public_release_enabled=true or release_status<>'withdrawn')
      returning id,memorial_id,owner_id
    loop
      insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
      values(v_capsule.id,v_capsule.memorial_id,v_capsule.owner_id,'publication_revoked');
    end loop;
  end if;
  return new;
end;
$$;
drop trigger if exists time_capsule_unpublish_revocation on public.memorial_publications;
create trigger time_capsule_unpublish_revocation
after update of revoked_at on public.memorial_publications
for each row execute function public.withdraw_time_capsules_on_unpublish();
revoke all on function public.withdraw_time_capsules_on_unpublish() from public,anon,authenticated;
