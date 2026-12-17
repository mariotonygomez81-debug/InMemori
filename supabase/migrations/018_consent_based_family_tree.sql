-- Hito 031: vínculos familiares tipados, aprobación bilateral y exposición pública consentida.
-- Migración versionada para revisión. No aplicar a Supabase remoto desde este hito.

alter table public.memorial_publications
  add column if not exists show_family_tree boolean not null default false,
  add column if not exists family_tree_consent_at timestamptz;

create table if not exists public.memorial_family_links (
  id uuid primary key default gen_random_uuid(),
  requester_memorial_id uuid not null references public.memorials(id) on delete cascade,
  target_memorial_id uuid not null references public.memorials(id) on delete cascade,
  relationship_type text not null check (relationship_type in
    ('parent','child','spouse','sibling','grandparent','grandchild','other')),
  status text not null default 'pending' check (status in ('pending','approved','revoked')),
  requested_by uuid not null references auth.users(id) on delete restrict,
  responded_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  revoked_at timestamptz,
  constraint memorial_family_no_self_link check (requester_memorial_id <> target_memorial_id)
);
create unique index if not exists memorial_family_pair_active_unique
  on public.memorial_family_links(
    least(requester_memorial_id,target_memorial_id),
    greatest(requester_memorial_id,target_memorial_id)
  ) where status <> 'revoked';
create index if not exists memorial_family_target_pending_idx
  on public.memorial_family_links(target_memorial_id,created_at desc) where status='pending';
create index if not exists memorial_family_requester_idx
  on public.memorial_family_links(requester_memorial_id,status);

alter table public.memorial_family_links enable row level security;
revoke all on public.memorial_family_links from public,anon,authenticated;
grant select,insert,update,delete on public.memorial_family_links to service_role;

create table if not exists public.memorial_family_link_events (
  id uuid primary key default gen_random_uuid(),
  link_id uuid references public.memorial_family_links(id) on delete set null,
  requester_memorial_id uuid not null references public.memorials(id) on delete cascade,
  target_memorial_id uuid not null references public.memorials(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('requested','approved','revoked','family_consent_enabled','family_consent_withdrawn')),
  event_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists memorial_family_link_events_pair_idx
  on public.memorial_family_link_events(requester_memorial_id,target_memorial_id,created_at desc);
alter table public.memorial_family_link_events enable row level security;
revoke all on public.memorial_family_link_events from public,anon,authenticated;
grant select,insert on public.memorial_family_link_events to service_role;

-- Al retirar la publicación completa, revoca los vínculos y obliga a consentirlos de nuevo tras una eventual republicación.
create or replace function public.revoke_family_links_on_profile_unpublish()
returns trigger language plpgsql security definer set search_path=public as $family$
declare v_link record;
begin
  perform pg_advisory_xact_lock(hashtextextended('inmemori-family-tree-ancestry',0));
  if old.revoked_at is null and new.revoked_at is not null then
    update public.memorial_publications
      set show_family_tree=false,family_tree_consent_at=null
      where memorial_id=new.memorial_id and owner_id=new.owner_id;
    for v_link in
      update public.memorial_family_links
        set status='revoked',revoked_at=now(),responded_by=new.owner_id,responded_at=now()
      where status in ('pending','approved')
        and (requester_memorial_id=new.memorial_id or target_memorial_id=new.memorial_id)
      returning id,requester_memorial_id,target_memorial_id
    loop
      insert into public.memorial_family_link_events(
        link_id,requester_memorial_id,target_memorial_id,actor_id,event_type
      ) values(
        v_link.id,v_link.requester_memorial_id,v_link.target_memorial_id,new.owner_id,'family_consent_withdrawn'
      );
    end loop;
  end if;
  return new;
end;
$family$;
drop trigger if exists memorial_family_unpublish_revocation on public.memorial_publications;
create trigger memorial_family_unpublish_revocation
after update of revoked_at on public.memorial_publications
for each row execute function public.revoke_family_links_on_profile_unpublish();
revoke all on function public.revoke_family_links_on_profile_unpublish() from public,anon,authenticated;

create or replace function public.guard_memorial_family_link()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_source uuid;
  v_destination uuid;
  v_cycle boolean := false;
begin
  if new.requester_memorial_id = new.target_memorial_id then
    raise exception 'FAMILY_LINK_SELF_REFERENCE';
  end if;
  if tg_op='UPDATE' and (
    new.requester_memorial_id is distinct from old.requester_memorial_id or
    new.target_memorial_id is distinct from old.target_memorial_id or
    new.relationship_type is distinct from old.relationship_type
  ) then
    raise exception 'FAMILY_LINK_IDENTITY_IMMUTABLE';
  end if;
  if new.status='approved' and (tg_op='INSERT' or old.status is distinct from 'approved') then
    -- Serializa altas/aprobaciones para impedir ciclos por dos aprobaciones concurrentes.
    perform pg_advisory_xact_lock(hashtextextended('inmemori-family-tree-ancestry',0));
    if not exists (
      select 1 from public.memorials a
      join public.memorial_publications ap on ap.memorial_id=a.id and ap.owner_id=a.user_id
      join public.memorials b on b.id=new.target_memorial_id
      join public.memorial_publications bp on bp.memorial_id=b.id and bp.owner_id=b.user_id
      where a.id=new.requester_memorial_id and a.user_id=new.requested_by
        and a.is_public and not a.is_preview_draft and a.published_at is not null and ap.revoked_at is null and ap.show_family_tree
        and b.is_public and not b.is_preview_draft and b.published_at is not null and bp.revoked_at is null and bp.show_family_tree
    ) then
      raise exception 'FAMILY_LINK_REQUIRES_BOTH_PUBLIC_CONSENTS';
    end if;
    if new.relationship_type in ('parent','grandparent') then
      v_source := new.target_memorial_id; v_destination := new.requester_memorial_id;
    elsif new.relationship_type in ('child','grandchild') then
      v_source := new.requester_memorial_id; v_destination := new.target_memorial_id;
    else
      return new;
    end if;
    with recursive edges(src,dst) as (
      select case when l.relationship_type in ('parent','grandparent') then l.target_memorial_id else l.requester_memorial_id end,
             case when l.relationship_type in ('parent','grandparent') then l.requester_memorial_id else l.target_memorial_id end
      from public.memorial_family_links l
      where l.status='approved' and l.id is distinct from new.id
        and l.relationship_type in ('parent','child','grandparent','grandchild')
      union
      select v_source,v_destination
    ), reachable(node) as (
      select v_destination
      union
      select e.dst from reachable r join edges e on e.src=r.node
    )
    select exists(select 1 from reachable where node=v_source) into v_cycle;
    if v_cycle then raise exception 'FAMILY_LINK_ANCESTRY_CYCLE'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists memorial_family_link_guard on public.memorial_family_links;
create trigger memorial_family_link_guard before insert or update on public.memorial_family_links
for each row execute function public.guard_memorial_family_link();
revoke all on function public.guard_memorial_family_link() from public,anon,authenticated;

create or replace function public.set_memorial_family_consent(
  p_memorial_id uuid, p_owner_id uuid, p_enabled boolean
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_owner uuid;
  v_link record;
begin
  perform pg_advisory_xact_lock(hashtextextended('inmemori-family-tree-ancestry',0));
  select m.user_id into v_owner from public.memorials m
  where m.id=p_memorial_id and m.user_id=p_owner_id
    and m.is_public and not m.is_preview_draft and m.published_at is not null;
  if v_owner is null then raise exception 'FAMILY_MEMORIAL_NOT_PUBLISHED_OR_OWNED'; end if;
  update public.memorial_publications
  set show_family_tree=p_enabled,
      family_tree_consent_at=case when p_enabled then now() else null end
  where memorial_id=p_memorial_id and owner_id=p_owner_id and revoked_at is null;
  if not found then raise exception 'FAMILY_PUBLICATION_CONSENT_MISSING'; end if;
  if p_enabled then
    insert into public.memorial_family_link_events(requester_memorial_id,target_memorial_id,actor_id,event_type)
    values(p_memorial_id,p_memorial_id,p_owner_id,'family_consent_enabled');
  else
    for v_link in
      update public.memorial_family_links set status='revoked',revoked_at=now(),responded_by=p_owner_id,responded_at=now()
      where status in ('pending','approved')
        and (requester_memorial_id=p_memorial_id or target_memorial_id=p_memorial_id)
      returning id,requester_memorial_id,target_memorial_id
    loop
      insert into public.memorial_family_link_events(link_id,requester_memorial_id,target_memorial_id,actor_id,event_type)
      values(v_link.id,v_link.requester_memorial_id,v_link.target_memorial_id,p_owner_id,'family_consent_withdrawn');
    end loop;
  end if;
  return jsonb_build_object('enabled',p_enabled);
end;
$$;
revoke all on function public.set_memorial_family_consent(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_memorial_family_consent(uuid,uuid,boolean) to service_role;

create or replace function public.request_memorial_family_link(
  p_requester_memorial_id uuid, p_target_memorial_id uuid, p_owner_id uuid, p_relationship_type text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('inmemori-family-tree-ancestry',0));
  if p_requester_memorial_id=p_target_memorial_id then raise exception 'FAMILY_LINK_SELF_REFERENCE'; end if;
  if p_relationship_type not in ('parent','child','spouse','sibling','grandparent','grandchild','other') then
    raise exception 'FAMILY_LINK_TYPE_INVALID';
  end if;
  if not exists (
    select 1 from public.memorials a
    join public.memorial_publications ap on ap.memorial_id=a.id and ap.owner_id=a.user_id
    join public.memorials b on b.id=p_target_memorial_id
    join public.memorial_publications bp on bp.memorial_id=b.id and bp.owner_id=b.user_id
    where a.id=p_requester_memorial_id and a.user_id=p_owner_id
      and a.is_public and not a.is_preview_draft and a.published_at is not null and ap.revoked_at is null and ap.show_family_tree
      and b.is_public and not b.is_preview_draft and b.published_at is not null and bp.revoked_at is null and bp.show_family_tree
  ) then raise exception 'FAMILY_LINK_REQUIRES_BOTH_PUBLIC_CONSENTS'; end if;
  insert into public.memorial_family_links(requester_memorial_id,target_memorial_id,relationship_type,requested_by)
  values(p_requester_memorial_id,p_target_memorial_id,p_relationship_type,p_owner_id)
  returning id into v_id;
  insert into public.memorial_family_link_events(link_id,requester_memorial_id,target_memorial_id,actor_id,event_type)
  values(v_id,p_requester_memorial_id,p_target_memorial_id,p_owner_id,'requested');
  return jsonb_build_object('id',v_id,'status','pending');
end;
$$;
revoke all on function public.request_memorial_family_link(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.request_memorial_family_link(uuid,uuid,uuid,text) to service_role;

create or replace function public.approve_memorial_family_link(p_link_id uuid,p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_link public.memorial_family_links%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('inmemori-family-tree-ancestry',0));
  select * into v_link from public.memorial_family_links where id=p_link_id for update;
  if not found or not exists(select 1 from public.memorials where id=v_link.target_memorial_id and user_id=p_owner_id) then
    raise exception 'FAMILY_LINK_NOT_AUTHORIZED';
  end if;
  if v_link.status='approved' then return jsonb_build_object('approved',true,'already_approved',true); end if;
  if v_link.status<>'pending' then raise exception 'FAMILY_LINK_NOT_PENDING'; end if;
  update public.memorial_family_links set status='approved',responded_by=p_owner_id,responded_at=now()
  where id=p_link_id;
  insert into public.memorial_family_link_events(link_id,requester_memorial_id,target_memorial_id,actor_id,event_type)
  values(v_link.id,v_link.requester_memorial_id,v_link.target_memorial_id,p_owner_id,'approved');
  return jsonb_build_object('approved',true);
end;
$$;
revoke all on function public.approve_memorial_family_link(uuid,uuid) from public,anon,authenticated;
grant execute on function public.approve_memorial_family_link(uuid,uuid) to service_role;

create or replace function public.revoke_memorial_family_link(p_link_id uuid,p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_link public.memorial_family_links%rowtype;
begin
  select * into v_link from public.memorial_family_links where id=p_link_id for update;
  if not found or not exists(
    select 1 from public.memorials where id in (v_link.requester_memorial_id,v_link.target_memorial_id) and user_id=p_owner_id
  ) then raise exception 'FAMILY_LINK_NOT_AUTHORIZED'; end if;
  if v_link.status='revoked' then return jsonb_build_object('revoked',true,'already_revoked',true); end if;
  update public.memorial_family_links set status='revoked',revoked_at=now(),responded_by=p_owner_id,responded_at=now()
  where id=p_link_id;
  insert into public.memorial_family_link_events(link_id,requester_memorial_id,target_memorial_id,actor_id,event_type)
  values(v_link.id,v_link.requester_memorial_id,v_link.target_memorial_id,p_owner_id,'revoked');
  return jsonb_build_object('revoked',true);
end;
$$;
revoke all on function public.revoke_memorial_family_link(uuid,uuid) from public,anon,authenticated;
grant execute on function public.revoke_memorial_family_link(uuid,uuid) to service_role;

drop view if exists public.public_memorial_profiles;
create view public.public_memorial_profiles
with (security_barrier=true) as
select
  m.slug,
  m.category,
  m.full_name,
  case when p.show_birth_date then m.birth_date else null end as birth_date,
  case when p.show_death_date then m.death_date else null end as death_date,
  case when p.show_epitaph then m.epitaph else null end as epitaph,
  case when p.show_biography then coalesce(m.biography_ai_enhanced,m.biography_raw) else null end as biography,
  case when p.show_cemetery then m.cemetery_name else null end as cemetery_name,
  case when p.show_gps then m.grave_lat else null end as grave_lat,
  case when p.show_gps then m.grave_lng else null end as grave_lng,
  case when p.show_sector_notes then m.grave_sector_notes else null end as grave_sector_notes,
  coalesce((
    select jsonb_agg(jsonb_build_object('path',mi.public_storage_path,'sort_order',mi.sort_order)
                     order by mi.sort_order,mi.created_at)
    from public.media_items mi
    where mi.memorial_id=m.id and mi.public_visible=true
      and mi.public_storage_path is not null and mi.media_type='photo'
      and mi.upload_status='ready'
  ),'[]'::jsonb) as photos,
  exists(select 1 from public.render_jobs r where r.memorial_id=m.id
    and (r.youtube_upload_status='uploaded' or r.generated_video_storage_path is not null)) as has_private_video,
  m.published_at,
  case when p.show_family_tree then coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',other.slug,'full_name',other.full_name,'category',other.category,
      'relationship',case when l.requester_memorial_id=m.id then l.relationship_type else
        case l.relationship_type when 'parent' then 'child' when 'child' then 'parent'
          when 'grandparent' then 'grandchild' when 'grandchild' then 'grandparent'
          else l.relationship_type end end
    ) order by other.full_name)
    from public.memorial_family_links l
    join public.memorials other on other.id=case when l.requester_memorial_id=m.id then l.target_memorial_id else l.requester_memorial_id end
    join public.memorial_publications op on op.memorial_id=other.id and op.owner_id=other.user_id
    where l.status='approved' and (l.requester_memorial_id=m.id or l.target_memorial_id=m.id)
      and other.is_public and not other.is_preview_draft and other.published_at is not null
      and op.revoked_at is null and op.show_family_tree
  ),'[]'::jsonb) else '[]'::jsonb end as family_links
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null;
revoke all on public.public_memorial_profiles from public;
grant select on public.public_memorial_profiles to anon,authenticated;
