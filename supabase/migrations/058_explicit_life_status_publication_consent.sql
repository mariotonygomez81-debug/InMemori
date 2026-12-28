-- Hito 096: consentimiento separado, explícito y revocable para exponer el estado vital.
alter table public.memorial_publications
  add column if not exists show_life_status boolean not null default false,
  add column if not exists life_status_consent_version text,
  add column if not exists life_status_consent_at timestamptz;
alter table public.memorial_publications drop constraint if exists memorial_publications_life_status_consent_version_check;
alter table public.memorial_publications add constraint memorial_publications_life_status_consent_version_check
  check (life_status_consent_version is null or life_status_consent_version='inmemori-life-status-v1');
alter table public.memorial_publication_events drop constraint if exists memorial_publication_events_event_type_check;
alter table public.memorial_publication_events add constraint memorial_publication_events_event_type_check
  check (event_type in ('published','revoked','life_status_consent','life_status_consent_revoked'));

create or replace function public.set_memorial_life_status_publication_consent(p_memorial_id uuid,p_owner_id uuid,p_consent_version text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare m public.memorials; p public.memorial_publications;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 if p_consent_version is distinct from 'inmemori-life-status-v1' then raise exception 'INVALID_LIFE_STATUS_CONSENT'; end if;
 select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
 if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
 if m.is_public is distinct from true or m.is_preview_draft is distinct from false or m.published_at is null
   or m.life_status not in ('alive','deceased') then raise exception 'LIFE_STATUS_NOT_PUBLISHABLE'; end if;
 select * into p from public.memorial_publications where memorial_id=p_memorial_id and owner_id=p_owner_id and revoked_at is null for update;
 if not found then raise exception 'ACTIVE_PUBLICATION_REQUIRED'; end if;
 update public.memorial_publications set show_life_status=true,life_status_consent_version=p_consent_version,life_status_consent_at=now()
  where memorial_id=p_memorial_id and owner_id=p_owner_id;
 insert into public.memorial_publication_events(memorial_id,owner_id,event_type,consent_version,event_data)
  values(p_memorial_id,p_owner_id,'life_status_consent','inmemori-publication-v1',
   jsonb_build_object('life_status_consent_version',p_consent_version,'life_status',m.life_status));
 return jsonb_build_object('enabled',true);
end; $$;
revoke all on function public.set_memorial_life_status_publication_consent(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_memorial_life_status_publication_consent(uuid,uuid,text) to service_role;

create or replace function public.revoke_memorial_life_status_publication_consent(p_memorial_id uuid,p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare m public.memorials; p public.memorial_publications;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
 if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
 select * into p from public.memorial_publications where memorial_id=p_memorial_id and owner_id=p_owner_id for update;
 if not found then raise exception 'PUBLICATION_NOT_FOUND'; end if;
 if p.show_life_status then
  insert into public.memorial_publication_events(memorial_id,owner_id,event_type,consent_version,event_data)
   values(p_memorial_id,p_owner_id,'life_status_consent_revoked','inmemori-publication-v1',
    jsonb_build_object('life_status_consent_version',p.life_status_consent_version));
 end if;
 update public.memorial_publications set show_life_status=false,life_status_consent_version=null,life_status_consent_at=null
  where memorial_id=p_memorial_id and owner_id=p_owner_id;
 return jsonb_build_object('enabled',false);
end; $$;
revoke all on function public.revoke_memorial_life_status_publication_consent(uuid,uuid) from public,anon,authenticated;
grant execute on function public.revoke_memorial_life_status_publication_consent(uuid,uuid) to service_role;

create or replace view inmemori_private.public_memorial_profiles with (security_barrier=true) as
select m.slug,m.category,m.full_name,
 case when p.show_birth_date then m.birth_date else null end as birth_date,
 case when p.show_death_date then m.death_date else null end as death_date,
 case when p.show_epitaph then m.epitaph else null end as epitaph,
 case when p.show_biography then coalesce(m.biography_ai_enhanced,m.biography_raw) else null end as biography,
 case when p.show_cemetery then m.cemetery_name else null end as cemetery_name,
 case when p.show_gps then m.grave_lat else null end as grave_lat,
 case when p.show_gps then m.grave_lng else null end as grave_lng,
 case when p.show_sector_notes then m.grave_sector_notes else null end as grave_sector_notes,
 coalesce((select jsonb_agg(jsonb_build_object('path',mi.public_storage_path,'sort_order',mi.sort_order) order by mi.sort_order,mi.created_at)
  from public.media_items mi where mi.memorial_id=m.id and mi.public_visible=true and mi.public_storage_path is not null
   and mi.media_type='photo' and mi.upload_status='ready'),'[]'::jsonb) as photos,
 exists(select 1 from public.render_jobs r where r.memorial_id=m.id
  and (r.youtube_upload_status='uploaded' or r.generated_video_storage_path is not null)) as has_private_video,
 m.published_at,
 case when p.show_family_tree then coalesce((select jsonb_agg(jsonb_build_object('slug',other.slug,'full_name',other.full_name,'category',other.category,
  'relationship',case when l.requester_memorial_id=m.id then l.relationship_type else
   case l.relationship_type when 'parent' then 'child' when 'child' then 'parent' when 'grandparent' then 'grandchild'
    when 'grandchild' then 'grandparent' else l.relationship_type end end) order by other.full_name)
  from public.memorial_family_links l
  join public.memorials other on other.id=case when l.requester_memorial_id=m.id then l.target_memorial_id else l.requester_memorial_id end
  join public.memorial_publications op on op.memorial_id=other.id and op.owner_id=other.user_id
  where l.status='approved' and (l.requester_memorial_id=m.id or l.target_memorial_id=m.id)
   and other.is_public and not other.is_preview_draft and other.published_at is not null and op.revoked_at is null and op.show_family_tree),'[]'::jsonb)
 else '[]'::jsonb end as family_links,
 m.story_purpose,
 case when p.show_life_status and p.life_status_consent_version='inmemori-life-status-v1' then m.life_status else null end as life_status
from public.memorials m join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null and p.revoked_at is null;

create or replace view public.public_memorial_profiles with (security_invoker=true,security_barrier=true) as
select slug,category,full_name,birth_date,death_date,epitaph,biography,cemetery_name,grave_lat,grave_lng,
 grave_sector_notes,photos,has_private_video,published_at,family_links,story_purpose,life_status
from inmemori_private.public_memorial_profiles;
comment on view public.public_memorial_profiles is 'life_status is NULL unless the owner separately consents with inmemori-life-status-v1; consent is revocable.';
