-- Hito 367: private multimedia attachments for owner-managed time capsules.
-- Versioned for review and CI. This migration is not applied to remote Supabase here.
begin;

create table if not exists public.time_capsule_media (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.time_capsules(id) on delete cascade,
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  storage_path text not null unique,
  mime_type text not null check (mime_type in (
    'image/jpeg','image/png','image/webp','video/mp4','video/webm',
    'audio/mpeg','audio/mp4','audio/wav','audio/ogg','application/pdf'
  )),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 104857600),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  constraint time_capsule_media_owner_path check (
    storage_path = owner_id::text || '/' || memorial_id::text || '/' || capsule_id::text || '/' || id::text
  )
);
create index if not exists time_capsule_media_capsule_idx
  on public.time_capsule_media(capsule_id,created_at);

alter table public.time_capsule_media enable row level security;
revoke all on public.time_capsule_media from public,anon,authenticated;
grant select,insert,delete on public.time_capsule_media to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
  'time-capsule-media','time-capsule-media',false,104857600,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm',
        'audio/mpeg','audio/mp4','audio/wav','audio/ogg','application/pdf']
)
on conflict (id) do update set
  public=false,
  file_size_limit=104857600,
  allowed_mime_types=excluded.allowed_mime_types;

-- Storage access is exclusively mediated by authenticated owner APIs using service_role.
drop policy if exists time_capsule_media_no_client_access on storage.objects;
create policy time_capsule_media_no_client_access on storage.objects
  for all to anon,authenticated
  using (bucket_id <> 'time-capsule-media')
  with check (bucket_id <> 'time-capsule-media');

comment on table public.time_capsule_media is
  'Private image, video, audio and PDF attachments for owner-managed time capsules. Access only through owner-checked server routes and short-lived signed URLs.';

commit;
