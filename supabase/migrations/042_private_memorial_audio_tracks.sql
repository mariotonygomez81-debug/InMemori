-- Etapa 3 / audio privado por homenaje. Versionada únicamente: NO aplicar remotamente.
-- Requiere 001, 010, 014 y 041. Bucket y policies se crean solo al aplicar esta migración.
-- No habilita endpoints ni carga desde navegador; todas las RPC quedan service_role-only.

create table public.memorial_audio_tracks (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique default gen_random_uuid(),
  owner_id uuid not null,
  memorial_id uuid not null references public.memorials(id) on delete restrict,
  storage_path text not null unique,
  mime_type text not null check (mime_type in (
    'audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/ogg','audio/flac'
  )),
  byte_size bigint not null check (byte_size between 1 and 52428800),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending','ready','deleting')),
  is_selected boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  ready_at timestamptz,
  deleting_at timestamptz,
  constraint memorial_audio_track_state_fields check (
    (status='pending' and ready_at is null and deleting_at is null and not is_selected)
    or (status='ready' and ready_at is not null and deleting_at is null)
    or (status='deleting' and deleting_at is not null and not is_selected)
  ),
  constraint memorial_audio_track_path_shape check (
    storage_path ~ ('^'||owner_id::text||'/'||memorial_id::text||'/audio/'||attempt_id::text||'[.](mp3|m4a|aac|wav|ogg|flac)$')
  )
);

create unique index memorial_audio_one_selected_per_memorial_uidx
  on public.memorial_audio_tracks(memorial_id) where is_selected and status='ready';
create unique index memorial_audio_one_pending_per_memorial_uidx
  on public.memorial_audio_tracks(memorial_id) where status='pending';
create index memorial_audio_tracks_owner_memorial_idx
  on public.memorial_audio_tracks(owner_id,memorial_id,status,created_at desc);

alter table public.memorial_audio_tracks enable row level security;
revoke all on public.memorial_audio_tracks from public,anon,authenticated;
grant select,insert,update,delete on public.memorial_audio_tracks to service_role;

-- Tombstones are permanent evidence: successful DELETE is periodically reconciled
-- because a late Storage response can materialize the same immutable object later.
create table public.memorial_audio_storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null unique references public.memorial_audio_tracks(id) on delete restrict,
  storage_path text not null unique,
  requested_at timestamptz not null default clock_timestamp(),
  next_attempt_at timestamptz not null default clock_timestamp()+interval '15 minutes',
  attempts integer not null default 0 check (attempts>=0),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_delete_confirmed_at timestamptz,
  last_error_code text check (last_error_code is null or last_error_code in
    ('STORAGE_REMOVE_FAILED','STORAGE_EXCEPTION','COMPLETION_UNCONFIRMED')),
  updated_at timestamptz not null default clock_timestamp(),
  constraint memorial_audio_cleanup_lease_pair check (
    (lease_token is null and lease_expires_at is null)
    or (lease_token is not null and lease_expires_at is not null)
  )
);
create index memorial_audio_cleanup_due_idx
  on public.memorial_audio_storage_cleanup(next_attempt_at,requested_at,id);
alter table public.memorial_audio_storage_cleanup enable row level security;
revoke all on public.memorial_audio_storage_cleanup from public,anon,authenticated;
grant select,insert,update,delete on public.memorial_audio_storage_cleanup to service_role;

alter table public.render_jobs
  add column music_track_id uuid references public.memorial_audio_tracks(id) on delete restrict;
create index render_jobs_music_track_active_idx
  on public.render_jobs(music_track_id,status) where music_track_id is not null;

create or replace function public.guard_render_job_memorial_audio_track()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare track_row public.memorial_audio_tracks; memorial_owner uuid;
begin
  if new.music_track_id is null then return new; end if;
  if tg_op='UPDATE' and new.music_track_id is not distinct from old.music_track_id
    and new.memorial_id is not distinct from old.memorial_id then
    return new;
  end if;
  select * into track_row from public.memorial_audio_tracks
    where id=new.music_track_id and status='ready' and is_selected;
  if not found or track_row.memorial_id is distinct from new.memorial_id then
    raise exception 'RENDER_AUDIO_TRACK_MEMORIAL_MISMATCH';
  end if;
  select user_id into memorial_owner from public.memorials where id=new.memorial_id;
  if memorial_owner is null or memorial_owner is distinct from track_row.owner_id then
    raise exception 'RENDER_AUDIO_TRACK_OWNER_MISMATCH';
  end if;
  return new;
end;
$$;
create trigger render_job_memorial_audio_track_guard
  before insert or update of music_track_id,memorial_id on public.render_jobs
  for each row execute function public.guard_render_job_memorial_audio_track();
revoke all on function public.guard_render_job_memorial_audio_track() from public,anon,authenticated,service_role;

-- Storage bucket is private and capped. Do not silently change an existing bucket.
do $$
begin
  if exists(select 1 from storage.buckets where id='memorial-audio') then
    if exists(select 1 from storage.buckets where id='memorial-audio' and
      (public is true or file_size_limit is distinct from 52428800 or
       allowed_mime_types is distinct from array['audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/ogg','audio/flac'])) then
      raise exception 'MEMORIAL_AUDIO_BUCKET_CONFIGURATION_MISMATCH';
    end if;
  else
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values('memorial-audio','memorial-audio',false,52428800,
      array['audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/ogg','audio/flac']);
  end if;
end;
$$;

-- Restrictive deny policies ensure no client policy can accidentally grant access.
drop policy if exists memorial_audio_client_deny on storage.objects;
create policy memorial_audio_client_deny on storage.objects
  as restrictive for all to anon,authenticated
  using (bucket_id <> 'memorial-audio')
  with check (bucket_id <> 'memorial-audio');

create or replace function public.guard_memorial_audio_cleanup_journal()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='DELETE' then raise exception 'MEMORIAL_AUDIO_CLEANUP_JOURNAL_IMMUTABLE'; end if;
  if new.id is distinct from old.id or new.track_id is distinct from old.track_id
    or new.storage_path is distinct from old.storage_path or new.requested_at is distinct from old.requested_at then
    raise exception 'MEMORIAL_AUDIO_CLEANUP_IDENTITY_IMMUTABLE';
  end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$$;
create trigger memorial_audio_cleanup_journal_guard
  before update or delete on public.memorial_audio_storage_cleanup
  for each row execute function public.guard_memorial_audio_cleanup_journal();
revoke all on function public.guard_memorial_audio_cleanup_journal() from public,anon,authenticated,service_role;

create or replace function public.guard_memorial_audio_track()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='DELETE' then raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_REQUIRED'; end if;
  if new.id is distinct from old.id
    or new.attempt_id is distinct from old.attempt_id
    or new.owner_id is distinct from old.owner_id
    or new.memorial_id is distinct from old.memorial_id
    or new.storage_path is distinct from old.storage_path
    or new.mime_type is distinct from old.mime_type
    or new.byte_size is distinct from old.byte_size
    or new.content_sha256 is distinct from old.content_sha256
    or new.created_at is distinct from old.created_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_IDENTITY_IMMUTABLE';
  end if;
  if old.status='pending' then
    if new.status not in ('ready','deleting') then
      raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID';
    end if;
  elsif old.status='ready' then
    if new.status not in ('ready','deleting') then
      raise exception 'MEMORIAL_AUDIO_TRACK_TRANSITION_INVALID';
    end if;
  else
    if new.status<>'deleting' then
      raise exception 'MEMORIAL_AUDIO_TRACK_TOMBSTONE_IMMUTABLE';
    end if;
  end if;
  if old.ready_at is not null and new.ready_at is distinct from old.ready_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_IMMUTABLE';
  end if;
  if old.deleting_at is not null and new.deleting_at is distinct from old.deleting_at then
    raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_IMMUTABLE';
  end if;
  if new.status='ready' and new.ready_at is null then
    raise exception 'MEMORIAL_AUDIO_TRACK_READY_TIME_REQUIRED';
  end if;
  if new.status='deleting' and new.deleting_at is null then
    raise exception 'MEMORIAL_AUDIO_TRACK_DELETING_TIME_REQUIRED';
  end if;
  if new.status<>'ready' and new.is_selected then
    raise exception 'MEMORIAL_AUDIO_TRACK_SELECTION_INVALID';
  end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$$;
create trigger memorial_audio_track_guard
  before update or delete on public.memorial_audio_tracks
  for each row execute function public.guard_memorial_audio_track();
revoke all on function public.guard_memorial_audio_track() from public,anon,authenticated,service_role;

create or replace function public.enqueue_memorial_audio_cleanup(p_track_id uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare track_row public.memorial_audio_tracks; queue_id uuid;
begin
  select * into track_row from public.memorial_audio_tracks where id=p_track_id for update;
  if not found or track_row.status<>'deleting' or track_row.is_selected then
    raise exception 'MEMORIAL_AUDIO_CLEANUP_NOT_ELIGIBLE';
  end if;
  insert into public.memorial_audio_storage_cleanup(track_id,storage_path)
  values(track_row.id,track_row.storage_path)
  on conflict(track_id) do update set
    next_attempt_at=least(public.memorial_audio_storage_cleanup.next_attempt_at,clock_timestamp()+interval '15 minutes'),
    updated_at=clock_timestamp()
  returning id into queue_id;
  return queue_id;
end;
$$;

create or replace function public.reserve_memorial_audio_track(
  p_memorial_id uuid,p_owner_id uuid,p_mime_type text,p_byte_size bigint,p_content_sha256 text
) returns table(track_id uuid,attempt_id uuid,storage_path text)
language plpgsql security definer set search_path=public as $$
declare m public.memorials; o public.orders; p public.plans; new_track public.memorial_audio_tracks; ext text; attempt_uuid uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_memorial_id is null or p_owner_id is null
    or p_mime_type not in ('audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/ogg','audio/flac')
    or p_byte_size is null or p_byte_size not between 1 and 52428800
    or p_content_sha256 is null or p_content_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_MEMORIAL_AUDIO_METADATA';
  end if;
  select * into m from public.memorials
  where id=p_memorial_id and user_id=p_owner_id and is_preview_draft=true and is_public=false
  for update;
  if not found or m.order_id is null then raise exception 'PAID_PRIVATE_MEMORIAL_REQUIRED'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id for update;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
    or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.slug not in ('homenaje','legado') or p.includes_ai_video is distinct from true
    or p.price_ars<>o.amount_ars
    or (p.slug='homenaje' and (p.price_ars<>50000 or p.max_photos<>30))
    or (p.slug='legado' and (p.price_ars<>70000 or p.max_photos<>60)) then
    raise exception 'PAID_VIDEO_PLAN_REQUIRED';
  end if;
  if exists(select 1 from public.memorial_audio_tracks
    where memorial_id=p_memorial_id and status='pending') then
    raise exception 'MEMORIAL_AUDIO_UPLOAD_IN_PROGRESS';
  end if;
  ext:=case p_mime_type
    when 'audio/mpeg' then 'mp3' when 'audio/mp4' then 'm4a'
    when 'audio/aac' then 'aac' when 'audio/wav' then 'wav'
    when 'audio/ogg' then 'ogg' when 'audio/flac' then 'flac' end;
  attempt_uuid:=gen_random_uuid();
  insert into public.memorial_audio_tracks(
    attempt_id,owner_id,memorial_id,storage_path,mime_type,byte_size,content_sha256,status,is_selected
  ) values (
    attempt_uuid,p_owner_id,p_memorial_id,
    p_owner_id::text||'/'||p_memorial_id::text||'/audio/'||attempt_uuid::text||'.'||ext,
    p_mime_type,p_byte_size,p_content_sha256,'pending',false
  ) returning * into new_track;
  return query select new_track.id,new_track.attempt_id,new_track.storage_path;
end;
$$;

create or replace function public.finalize_memorial_audio_track(p_track_id uuid,p_owner_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare track_row public.memorial_audio_tracks; m public.memorials; o public.orders; p public.plans; previous public.memorial_audio_tracks; target_memorial_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select memorial_id into target_memorial_id from public.memorial_audio_tracks
    where id=p_track_id and owner_id=p_owner_id and status='pending';
  if target_memorial_id is null then return false; end if;
  select * into m from public.memorials where id=target_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null or not m.is_preview_draft or m.is_public then
    raise exception 'PAID_PRIVATE_MEMORIAL_REQUIRED';
  end if;
  select * into track_row from public.memorial_audio_tracks
    where id=p_track_id and owner_id=p_owner_id and status='pending' for update;
  if not found then return false; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
    or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  select * into p from public.plans where id=o.plan_id;
  if not found or p.slug not in ('homenaje','legado') or p.includes_ai_video is distinct from true
    or p.price_ars<>o.amount_ars then raise exception 'PAID_VIDEO_PLAN_REQUIRED'; end if;
  select * into previous from public.memorial_audio_tracks
    where memorial_id=m.id and is_selected and status='ready' for update;
  if found then
    if exists(select 1 from public.render_jobs where music_track_id=previous.id and status in ('pending','processing')) then
      raise exception 'MEMORIAL_AUDIO_TRACK_IN_USE';
    end if;
    update public.memorial_audio_tracks
      set is_selected=false,status='deleting',deleting_at=clock_timestamp()
      where id=previous.id;
    perform public.enqueue_memorial_audio_cleanup(previous.id);
  end if;
  update public.memorial_audio_tracks
    set status='ready',is_selected=true,ready_at=clock_timestamp()
    where id=p_track_id and owner_id=p_owner_id and status='pending';
  return found;
end;
$$;

create or replace function public.request_delete_memorial_audio_track(p_track_id uuid,p_owner_id uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare track_row public.memorial_audio_tracks; m public.memorials; o public.orders; queue_id uuid; target_memorial_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select memorial_id into target_memorial_id from public.memorial_audio_tracks
    where id=p_track_id and owner_id=p_owner_id and status='ready';
  if target_memorial_id is null then raise exception 'MEMORIAL_AUDIO_TRACK_NOT_FOUND'; end if;
  select * into m from public.memorials where id=target_memorial_id and user_id=p_owner_id for update;
  if not found or m.order_id is null then raise exception 'PAID_PRIVATE_MEMORIAL_REQUIRED'; end if;
  select * into track_row from public.memorial_audio_tracks
    where id=p_track_id and owner_id=p_owner_id and status='ready' for update;
  if not found then raise exception 'MEMORIAL_AUDIO_TRACK_NOT_FOUND'; end if;
  select * into o from public.orders where id=m.order_id and user_id=p_owner_id;
  if not found or o.status not in ('paid','queued_render','ready_to_print','printed','shipped')
    or o.paid_at is null or o.mp_payment_id is null or o.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  if exists(select 1 from public.render_jobs where music_track_id=p_track_id and status in ('pending','processing')) then
    raise exception 'MEMORIAL_AUDIO_TRACK_IN_USE';
  end if;
  update public.memorial_audio_tracks
    set is_selected=false,status='deleting',deleting_at=clock_timestamp()
    where id=p_track_id;
  queue_id:=public.enqueue_memorial_audio_cleanup(p_track_id);
  return queue_id;
end;
$$;

-- Claims stale pending attempts only after the 15-minute grace, then lease due tombstones.
create or replace function public.claim_memorial_audio_storage_cleanup(p_limit integer default 100)
returns table(track_id uuid,storage_path text,lease_token uuid,requested_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;
  with stale as (
    select id from public.memorial_audio_tracks
    where status='pending' and created_at<=clock_timestamp()-interval '15 minutes'
    order by created_at,id for update skip locked limit p_limit
  ), tombstoned as (
    update public.memorial_audio_tracks t
    set status='deleting',is_selected=false,deleting_at=clock_timestamp()
    from stale s where t.id=s.id returning t.id
  )
  insert into public.memorial_audio_storage_cleanup(track_id,storage_path,next_attempt_at)
  select t.id,t.storage_path,clock_timestamp()
  from public.memorial_audio_tracks t
  join tombstoned x on x.id=t.id on conflict on constraint memorial_audio_storage_cleanup_track_id_key do nothing;

  return query
  with candidates as (
    select q.id from public.memorial_audio_storage_cleanup q
    join public.memorial_audio_tracks t on t.id=q.track_id and t.status='deleting'
    where q.next_attempt_at<=clock_timestamp()
      and (q.lease_token is null or q.lease_expires_at<=clock_timestamp())
      and not exists(select 1 from public.render_jobs j
        where j.music_track_id=t.id and j.status in ('pending','processing'))
    order by q.next_attempt_at,q.requested_at,q.id
    for update of q skip locked limit p_limit
  ), claimed as (
    update public.memorial_audio_storage_cleanup q
    set lease_token=gen_random_uuid(),lease_expires_at=clock_timestamp()+interval '15 minutes',
      attempts=q.attempts+1,last_error_code=null,updated_at=clock_timestamp()
    from candidates c where q.id=c.id
    returning q.track_id,q.storage_path,q.lease_token,q.requested_at
  )
  select c.track_id,c.storage_path,c.lease_token,c.requested_at from claimed c;
end;
$$;

-- A confirmed Storage DELETE is not terminal: keep tombstone and recheck every 15m
-- to catch an upload response that materializes the object after the earlier DELETE.
create or replace function public.complete_memorial_audio_storage_cleanup(
  p_track_id uuid,p_storage_path text,p_lease_token uuid
) returns boolean language plpgsql security definer set search_path=public as $$
declare q public.memorial_audio_storage_cleanup;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_track_id is null or p_storage_path is null or p_lease_token is null then
    raise exception 'INVALID_CLEANUP_COMPLETION';
  end if;
  perform 1 from public.memorial_audio_tracks
    where id=p_track_id and storage_path=p_storage_path and status='deleting' for update;
  if not found then raise exception 'MEMORIAL_AUDIO_TOMBSTONE_MISMATCH'; end if;
  update public.memorial_audio_storage_cleanup
    set lease_token=null,lease_expires_at=null,last_delete_confirmed_at=clock_timestamp(),
      next_attempt_at=clock_timestamp()+interval '15 minutes',updated_at=clock_timestamp()
    where track_id=p_track_id and storage_path=p_storage_path and lease_token=p_lease_token
    returning * into q;
  return found;
end;
$$;

create or replace function public.release_memorial_audio_storage_cleanup(
  p_track_id uuid,p_lease_token uuid,p_error_code text
) returns boolean language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_track_id is null or p_lease_token is null or p_error_code not in
    ('STORAGE_REMOVE_FAILED','STORAGE_EXCEPTION','COMPLETION_UNCONFIRMED') then
    raise exception 'INVALID_CLEANUP_RELEASE';
  end if;
  update public.memorial_audio_storage_cleanup
    set lease_token=null,lease_expires_at=null,last_error_code=p_error_code,
      next_attempt_at=clock_timestamp()+make_interval(
        secs=>least(3600,30*(2^least(greatest(attempts-1,0),7))::integer)
      ),updated_at=clock_timestamp()
    where track_id=p_track_id and lease_token=p_lease_token;
  return found;
end;
$$;

-- Extend the existing enqueue contract without breaking historical three-key jobs.
create or replace function public.enqueue_memorial_render_with_audio(
  p_memorial_id uuid,p_user_id uuid,p_audio_options jsonb
) returns public.render_jobs language plpgsql security definer set search_path=public as $$
declare
  job_row public.render_jobs;
  normalized jsonb;
  track_id uuid;
  track_row public.memorial_audio_tracks;
  locked_memorial_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_audio_options is null or jsonb_typeof(p_audio_options)<>'object'
    or jsonb_typeof(p_audio_options->'voice_id')<>'string'
    or p_audio_options->>'voice_id' not in ('es-AR-ElenaNeural','es-AR-TomasNeural')
    or jsonb_typeof(p_audio_options->'include_narration')<>'boolean'
    or jsonb_typeof(p_audio_options->'music_track')<>'string'
    or p_audio_options->>'music_track' not in ('none','default_instrumental','memorial_track')
    or (select count(*) from jsonb_object_keys(p_audio_options)) not in (3,4)
    or not (p_audio_options ?& array['voice_id','include_narration','music_track']) then
    raise exception 'INVALID_RENDER_AUDIO_OPTIONS';
  end if;

  -- Lock order is memorial -> track -> render job, matching reserve/finalize/delete.
  select id into locked_memorial_id
  from public.memorials
  where id=p_memorial_id and user_id=p_user_id
    and is_preview_draft=true and is_public=false
  for update;
  if not found then raise exception 'PRIVATE_MEMORIAL_NOT_FOUND'; end if;

  if p_audio_options->>'music_track'='memorial_track' then
    if (select count(*) from jsonb_object_keys(p_audio_options))<>4
      or coalesce(p_audio_options->>'music_track_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'INVALID_MEMORIAL_AUDIO_TRACK';
    end if;
    track_id:=(p_audio_options->>'music_track_id')::uuid;
    select * into track_row from public.memorial_audio_tracks
      where id=track_id and memorial_id=p_memorial_id and owner_id=p_user_id
        and status='ready' and is_selected for update;
    if not found then raise exception 'MEMORIAL_AUDIO_TRACK_NOT_AVAILABLE'; end if;
  else
    if (select count(*) from jsonb_object_keys(p_audio_options))<>3
      or p_audio_options ? 'music_track_id' then raise exception 'INVALID_RENDER_AUDIO_OPTIONS'; end if;
  end if;

  normalized:=jsonb_build_object(
    'voice_id',p_audio_options->>'voice_id',
    'include_narration',(p_audio_options->>'include_narration')::boolean,
    'music_track',p_audio_options->>'music_track'
  );
  select * into job_row from public.enqueue_memorial_render(p_memorial_id,p_user_id);
  if job_row.status='pending' then
    update public.render_jobs set options=coalesce(options,'{}'::jsonb)||normalized,
      music_track_id=track_id,updated_at=clock_timestamp()
      where id=job_row.id and status='pending' returning * into job_row;
  end if;
  return job_row;
end;
$$;

revoke all on function public.enqueue_memorial_audio_cleanup(uuid) from public,anon,authenticated;
revoke all on function public.reserve_memorial_audio_track(uuid,uuid,text,bigint,text) from public,anon,authenticated;
revoke all on function public.finalize_memorial_audio_track(uuid,uuid) from public,anon,authenticated;
revoke all on function public.request_delete_memorial_audio_track(uuid,uuid) from public,anon,authenticated;
revoke all on function public.claim_memorial_audio_storage_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_memorial_audio_storage_cleanup(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_memorial_audio_storage_cleanup(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.enqueue_memorial_render_with_audio(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_memorial_audio_track(uuid,uuid,text,bigint,text) to service_role;
grant execute on function public.finalize_memorial_audio_track(uuid,uuid) to service_role;
grant execute on function public.request_delete_memorial_audio_track(uuid,uuid) to service_role;
grant execute on function public.claim_memorial_audio_storage_cleanup(integer) to service_role;
grant execute on function public.complete_memorial_audio_storage_cleanup(uuid,text,uuid) to service_role;
grant execute on function public.release_memorial_audio_storage_cleanup(uuid,uuid,text) to service_role;
grant execute on function public.enqueue_memorial_render_with_audio(uuid,uuid,jsonb) to service_role;

comment on table public.memorial_audio_tracks is
  'Private per-memorial instrumental audio catalog. Immutable object paths and durable tombstones; service_role only.';
comment on table public.memorial_audio_storage_cleanup is
  'Permanent reconciliation journal for private audio object deletion; successful deletes are rechecked every 15 minutes.';
