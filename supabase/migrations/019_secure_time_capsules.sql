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
  and p.revoked_at is null;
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
