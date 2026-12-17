-- Anonymous, private and expiring preview drafts. Apply after 008.
create table public.preview_drafts (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  category text not null check (category in ('person','pet')),
  full_name text not null check (char_length(full_name) between 2 and 120),
  birth_date date,
  death_date date,
  epitaph text check (epitaph is null or char_length(epitaph) <= 180),
  biography_raw text check (biography_raw is null or char_length(biography_raw) <= 10000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '48 hours'),
  claimed_user_id uuid references auth.users(id),
  claimed_memorial_id uuid references public.memorials(id),
  claimed_at timestamptz,
  check (birth_date is null or death_date is null or birth_date <= death_date),
  check ((claimed_user_id is null and claimed_memorial_id is null and claimed_at is null)
      or (claimed_user_id is not null and claimed_memorial_id is not null and claimed_at is not null))
);
create index preview_drafts_expiry_idx on public.preview_drafts(expires_at) where claimed_at is null;

create table public.preview_draft_photos (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.preview_drafts(id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check (byte_size between 1 and 5242880),
  sort_order smallint not null check (sort_order between 0 and 2),
  created_at timestamptz not null default now(),
  unique(draft_id, sort_order)
);

alter table public.preview_drafts enable row level security;
alter table public.preview_draft_photos enable row level security;
revoke all on public.preview_drafts, public.preview_draft_photos from anon, authenticated;
grant select, insert, update, delete on public.preview_drafts, public.preview_draft_photos to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('memorial-preview-temp','memorial-preview-temp',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

create or replace function public.reserve_preview_photo(
  p_draft_id uuid, p_storage_path text, p_mime_type text, p_byte_size integer
)
returns table(photo_id uuid, sort_order smallint)
language plpgsql security definer set search_path=public
as $$
declare next_order integer;
begin
  perform 1 from public.preview_drafts
   where id=p_draft_id and claimed_at is null and expires_at > now()
   for update;
  if not found then raise exception 'PREVIEW_DRAFT_NOT_AVAILABLE'; end if;
  if p_mime_type not in ('image/jpeg','image/png','image/webp')
     or p_byte_size < 1 or p_byte_size > 5242880
     or p_storage_path not like p_draft_id::text || '/%' then
    raise exception 'INVALID_PREVIEW_PHOTO';
  end if;
  select count(*) into next_order from public.preview_draft_photos where draft_id=p_draft_id;
  if next_order >= 3 then raise exception 'PREVIEW_PHOTO_LIMIT'; end if;
  return query
    insert into public.preview_draft_photos(draft_id,storage_path,mime_type,byte_size,sort_order)
    values(p_draft_id,p_storage_path,p_mime_type,p_byte_size,next_order)
    returning id, public.preview_draft_photos.sort_order;
end;
$$;
revoke all on function public.reserve_preview_photo(uuid,text,text,integer) from public, anon, authenticated;
grant execute on function public.reserve_preview_photo(uuid,text,text,integer) to service_role;

create or replace function public.release_preview_photo(p_photo_id uuid)
returns void language sql security definer set search_path=public
as $$ delete from public.preview_draft_photos where id=p_photo_id $$;
revoke all on function public.release_preview_photo(uuid) from public, anon, authenticated;
grant execute on function public.release_preview_photo(uuid) to service_role;

create or replace function public.claim_preview_draft(p_draft_id uuid, p_memorial_id uuid, p_token_hash text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare draft_row public.preview_drafts;
declare generated_slug text;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  select * into draft_row from public.preview_drafts where id=p_draft_id for update;
  if not found or p_token_hash is null or draft_row.token_hash <> p_token_hash then raise exception 'PREVIEW_DRAFT_NOT_FOUND'; end if;
  if draft_row.claimed_at is not null then
    if draft_row.claimed_user_id=auth.uid() then return draft_row.claimed_memorial_id; end if;
    raise exception 'PREVIEW_DRAFT_ALREADY_CLAIMED';
  end if;
  if draft_row.expires_at <= now() then raise exception 'PREVIEW_DRAFT_EXPIRED'; end if;
  if exists(select 1 from public.memorials where id=p_memorial_id) then
    raise exception 'MEMORIAL_ID_ALREADY_EXISTS';
  end if;

  generated_slug := 'preview-' || replace(p_memorial_id::text,'-','');
  insert into public.memorials(
    id,user_id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,is_public,is_preview_draft
  ) values (
    p_memorial_id,auth.uid(),generated_slug,draft_row.category,draft_row.full_name,
    draft_row.birth_date,draft_row.death_date,draft_row.epitaph,draft_row.biography_raw,false,true
  );

  insert into public.media_items(memorial_id,owner_id,media_type,storage_path,sort_order)
  select p_memorial_id,auth.uid(),'photo',
    auth.uid()::text || '/' || p_memorial_id::text || '/' || id::text ||
      case mime_type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' else '.webp' end,
    sort_order
  from public.preview_draft_photos where draft_id=p_draft_id order by sort_order;

  update public.preview_drafts
  set claimed_user_id=auth.uid(),claimed_memorial_id=p_memorial_id,claimed_at=now()
  where id=p_draft_id;
  return p_memorial_id;
end;
$$;
revoke all on function public.claim_preview_draft(uuid,uuid,text) from public, anon;
grant execute on function public.claim_preview_draft(uuid,uuid,text) to authenticated;
