-- Hito 095: expose only the explicitly selected purpose for published profiles; life_status stays private.
create or replace view inmemori_private.public_memorial_profiles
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
  ),'[]'::jsonb) else '[]'::jsonb end as family_links,
  m.story_purpose
from public.memorials m
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null;

create or replace view public.public_memorial_profiles
with (security_invoker=true, security_barrier=true) as
select slug, category, full_name, birth_date, death_date, epitaph, biography, cemetery_name, grave_lat, grave_lng, grave_sector_notes, photos, has_private_video, published_at, family_links, story_purpose
from inmemori_private.public_memorial_profiles;

comment on view public.public_memorial_profiles is 'SECURITY INVOKER wrapper over explicit publication whitelist; story purpose is public, life status remains private.';
