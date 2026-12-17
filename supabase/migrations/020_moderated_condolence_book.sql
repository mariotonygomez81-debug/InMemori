-- Hito 033: libro de condolencias privado por defecto, moderación y vela virtual persistente.
alter table public.memorial_publications
  add column if not exists show_condolences boolean not null default false,
  add column if not exists condolences_consent_at timestamptz;

alter table public.condolences
  add column if not exists moderation_status text not null default 'pending'
    check (moderation_status in ('pending','approved','rejected')),
  add column if not exists candle_lit boolean not null default false,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderated_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

update public.condolences
set moderation_status=case when is_approved then 'approved' else 'pending' end,
    moderated_at=case when is_approved then coalesce(updated_at,created_at) else null end
where moderation_status='pending' and is_approved=true;

create index if not exists condolences_memorial_moderation_idx
  on public.condolences(memorial_id,moderation_status,created_at desc);
create index if not exists condolences_created_idx on public.condolences(created_at desc);

-- El acceso directo anterior permitía leer mensajes pendientes y modificar moderación desde el cliente.
drop policy if exists condolences_read_approved_or_owner on public.condolences;
drop policy if exists condolences_public_insert on public.condolences;
drop policy if exists condolences_owner_moderate on public.condolences;
drop policy if exists condolences_owner_delete on public.condolences;
revoke all on public.condolences from public,anon,authenticated;
grant select,insert,update,delete on public.condolences to service_role;

create table if not exists public.condolence_events (
  id uuid primary key default gen_random_uuid(),
  condolence_id uuid references public.condolences(id) on delete set null,
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in
    ('submitted','approved','rejected','deleted','candle_requested','publication_consent_granted','publication_consent_withdrawn')),
  created_at timestamptz not null default now()
);
create index if not exists condolence_events_rate_idx
  on public.condolence_events(memorial_id,event_type,created_at desc);
alter table public.condolence_events enable row level security;
revoke all on public.condolence_events from public,anon,authenticated;
grant select,insert on public.condolence_events to service_role;

-- El servidor controla moderación y vela; no se aceptan actualizaciones directas desde clientes.
create or replace function public.guard_condolence_server_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'CONDOLENCE_SERVER_API_REQUIRED';
  end if;
  if tg_op='UPDATE' then
    if new.memorial_id is distinct from old.memorial_id then raise exception 'CONDOLENCE_MEMORIAL_IMMUTABLE'; end if;
    new.is_approved := new.moderation_status='approved';
  else
    new.is_approved := false;
    new.moderation_status := 'pending';
    new.moderated_at := null;
    new.moderated_by := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists condolences_server_fields on public.condolences;
create trigger condolences_server_fields
before insert or update on public.condolences
for each row execute function public.guard_condolence_server_fields();
revoke all on function public.guard_condolence_server_fields() from public,anon,authenticated;

create or replace function public.submit_public_condolence_secure(
  p_slug text,p_author_name text,p_message text,p_candle_lit boolean default false
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_memorial public.memorials%rowtype;
  v_id uuid;
  v_recent integer;
  v_hour integer;
  v_pending integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug)>80
    or length(btrim(coalesce(p_author_name,''))) not between 2 and 80
    or length(btrim(coalesce(p_message,''))) not between 1 and 1000
    or p_author_name ~ '[<>[:cntrl:]]' or replace(replace(replace(p_message,chr(9),''),chr(10),''),chr(13),'') ~ '[[:cntrl:]]' then
    raise exception 'CONDOLENCE_CONTENT_INVALID';
  end if;
  select * into v_memorial from public.memorials where slug=p_slug for update;
  if not found or not v_memorial.is_public or v_memorial.is_preview_draft or v_memorial.published_at is null then
    raise exception 'CONDOLENCE_MEMORIAL_NOT_PUBLIC';
  end if;
  if not exists(select 1 from public.memorial_publications p
    where p.memorial_id=v_memorial.id and p.owner_id=v_memorial.user_id
      and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null) then
    raise exception 'CONDOLENCE_SUBMISSIONS_DISABLED';
  end if;
  select count(*) into v_recent from public.condolence_events
    where memorial_id=v_memorial.id and event_type='submitted' and created_at>now()-interval '10 minutes';
  select count(*) into v_hour from public.condolence_events
    where memorial_id=v_memorial.id and event_type='submitted' and created_at>now()-interval '1 hour';
  if v_recent>=5 or v_hour>=20 then raise exception 'CONDOLENCE_RATE_LIMITED'; end if;
  select count(*) into v_pending from public.condolences
    where memorial_id=v_memorial.id and moderation_status='pending';
  if v_pending>=100 then raise exception 'CONDOLENCE_PENDING_LIMIT'; end if;
  insert into public.condolences(memorial_id,author_name,message,is_approved,moderation_status,candle_lit)
    values(v_memorial.id,btrim(p_author_name),btrim(p_message),false,'pending',coalesce(p_candle_lit,false))
    returning id into v_id;
  insert into public.condolence_events(condolence_id,memorial_id,event_type)
    values(v_id,v_memorial.id,'submitted');
  if coalesce(p_candle_lit,false) then
    insert into public.condolence_events(condolence_id,memorial_id,event_type)
      values(v_id,v_memorial.id,'candle_requested');
  end if;
  return jsonb_build_object('id',v_id,'status','pending','candle_lit',coalesce(p_candle_lit,false));
end;
$$;
revoke all on function public.submit_public_condolence_secure(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_public_condolence_secure(text,text,text,boolean) to service_role;

create or replace function public.set_memorial_condolences_consent(
  p_memorial_id uuid,p_owner_id uuid,p_enabled boolean
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_memorial public.memorials%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into v_memorial from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'CONDOLENCE_MEMORIAL_NOT_OWNED'; end if;
  if p_enabled then
    if not v_memorial.is_public or v_memorial.is_preview_draft or v_memorial.published_at is null
      or not exists(select 1 from public.memorial_publications p where p.memorial_id=p_memorial_id
        and p.owner_id=p_owner_id and p.revoked_at is null) then
      raise exception 'CONDOLENCE_PUBLICATION_REQUIRED';
    end if;
    update public.memorial_publications set show_condolences=true,condolences_consent_at=now()
      where memorial_id=p_memorial_id and owner_id=p_owner_id and revoked_at is null;
    insert into public.condolence_events(memorial_id,actor_id,event_type)
      values(p_memorial_id,p_owner_id,'publication_consent_granted');
  else
    update public.memorial_publications set show_condolences=false,condolences_consent_at=null
      where memorial_id=p_memorial_id and owner_id=p_owner_id;
    insert into public.condolence_events(memorial_id,actor_id,event_type)
      values(p_memorial_id,p_owner_id,'publication_consent_withdrawn');
  end if;
  return jsonb_build_object('updated',true,'show_condolences',p_enabled);
end;
$$;
revoke all on function public.set_memorial_condolences_consent(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_memorial_condolences_consent(uuid,uuid,boolean) to service_role;

create or replace function public.moderate_public_condolence(
  p_condolence_id uuid,p_owner_id uuid,p_action text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_memorial_id uuid; v_memorial public.memorials%rowtype; v_condolence public.condolences%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_action not in ('approve','reject') then raise exception 'CONDOLENCE_ACTION_INVALID'; end if;
  select memorial_id into v_memorial_id from public.condolences where id=p_condolence_id;
  if not found then raise exception 'CONDOLENCE_NOT_FOUND'; end if;
  select * into v_memorial from public.memorials where id=v_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'CONDOLENCE_NOT_OWNED'; end if;
  select * into v_condolence from public.condolences where id=p_condolence_id and memorial_id=v_memorial_id for update;
  if not found then raise exception 'CONDOLENCE_NOT_FOUND'; end if;
  if v_condolence.moderation_status='approved' and p_action='approve' then
    return jsonb_build_object('updated',false,'status','approved');
  end if;
  if v_condolence.moderation_status='rejected' and p_action='reject' then
    return jsonb_build_object('updated',false,'status','rejected');
  end if;
  update public.condolences set moderation_status=case when p_action='approve' then 'approved' else 'rejected' end,
    is_approved=(p_action='approve'),moderated_at=now(),moderated_by=p_owner_id
    where id=p_condolence_id;
  insert into public.condolence_events(condolence_id,memorial_id,actor_id,event_type)
    values(p_condolence_id,v_memorial_id,p_owner_id,case when p_action='approve' then 'approved' else 'rejected' end);
  return jsonb_build_object('updated',true,'status',case when p_action='approve' then 'approved' else 'rejected' end);
end;
$$;
revoke all on function public.moderate_public_condolence(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.moderate_public_condolence(uuid,uuid,text) to service_role;

create or replace function public.delete_public_condolence(
  p_condolence_id uuid,p_owner_id uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_memorial_id uuid; v_memorial public.memorials%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select memorial_id into v_memorial_id from public.condolences where id=p_condolence_id;
  if not found then raise exception 'CONDOLENCE_NOT_FOUND'; end if;
  select * into v_memorial from public.memorials where id=v_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'CONDOLENCE_NOT_OWNED'; end if;
  delete from public.condolences where id=p_condolence_id and memorial_id=v_memorial_id;
  insert into public.condolence_events(condolence_id,memorial_id,actor_id,event_type)
    values(null,v_memorial_id,p_owner_id,'deleted');
  return jsonb_build_object('deleted',true);
end;
$$;
revoke all on function public.delete_public_condolence(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_public_condolence(uuid,uuid) to service_role;

-- Revocar el consentimiento de condolencias al retirar el perfil completo. La republicación exige consentimiento nuevo.
create or replace function public.withdraw_condolences_on_unpublish()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.revoked_at is null and new.revoked_at is not null then
    if old.show_condolences then
      insert into public.condolence_events(memorial_id,actor_id,event_type)
        values(new.memorial_id,new.owner_id,'publication_consent_withdrawn');
    end if;
    update public.memorial_publications set show_condolences=false,condolences_consent_at=null
      where memorial_id=new.memorial_id and owner_id=new.owner_id;
  end if;
  return new;
end;
$$;
drop trigger if exists condolences_unpublish_revocation on public.memorial_publications;
create trigger condolences_unpublish_revocation
after update of revoked_at on public.memorial_publications
for each row execute function public.withdraw_condolences_on_unpublish();
revoke all on function public.withdraw_condolences_on_unpublish() from public,anon,authenticated;

-- Vistas públicas con lista blanca: sin IDs, moderación, email, owner ni mensajes pendientes.
create or replace view public.public_memorial_condolence_settings
with (security_barrier=true) as
select m.slug,
  (p.show_condolences and p.condolences_consent_at is not null and p.revoked_at is null) as accepting_messages,
  md5(coalesce((
    select string_agg(c.id::text || ':' || c.updated_at::text,',' order by c.created_at,c.id)
    from public.condolences c
    where c.memorial_id=m.id and c.moderation_status='approved' and c.is_approved=true
      and p.show_condolences and p.condolences_consent_at is not null and p.revoked_at is null
  ),'')) as revision
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null;
revoke all on public.public_memorial_condolence_settings from public;
grant select on public.public_memorial_condolence_settings to anon,authenticated;

create or replace view public.public_memorial_condolences
with (security_barrier=true) as
select m.slug,c.author_name,c.message,c.created_at,c.candle_lit
from public.condolences c
join public.memorials m on m.id=c.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  and c.moderation_status='approved' and c.is_approved=true;
revoke all on public.public_memorial_condolences from public;
grant select on public.public_memorial_condolences to anon,authenticated;

comment on table public.condolences is 'Mensajes de condolencia. Acceso únicamente por APIs/RPC service_role; nunca lectura directa pública.';
comment on view public.public_memorial_condolences is 'Allowlist pública: solo mensajes aprobados en homenajes publicados con consentimiento vigente.';
