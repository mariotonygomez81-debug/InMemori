-- Paid private time-capsule delivery foundation.
-- Versioned for review/CI. This migration is NOT applied to remote Supabase by this commit.
begin;

create table if not exists public.time_capsule_delivery_catalog (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  price_ars integer not null check (price_ars > 0),
  retention_days integer not null check (retention_days between 30 and 36500),
  max_attachment_bytes bigint not null check (max_attachment_bytes between 1 and 1073741824),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.time_capsule_delivery_catalog enable row level security;
revoke all on public.time_capsule_delivery_catalog from public, anon, authenticated;
grant select, insert, update on public.time_capsule_delivery_catalog to service_role;

create table if not exists public.time_capsule_delivery_purchases (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  capsule_id uuid not null references public.time_capsules(id) on delete restrict,
  memorial_id uuid not null references public.memorials(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending_payment'
    check (status in ('pending_payment','paid','expired','cancelled','refunded')),
  amount_ars integer not null check (amount_ars > 0),
  retention_days integer not null check (retention_days between 30 and 36500),
  checkout_idempotency_key uuid not null,
  mp_preference_id text,
  mp_init_point text,
  mp_payment_id text,
  mp_provider_status text,
  paid_at timestamptz,
  retention_expires_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique(owner_id, checkout_idempotency_key),
  unique(mp_preference_id),
  unique(mp_payment_id),
  unique(capsule_id)
);
create index if not exists time_capsule_delivery_purchases_owner_idx
  on public.time_capsule_delivery_purchases(owner_id, created_at desc);
create index if not exists time_capsule_delivery_purchases_retention_idx
  on public.time_capsule_delivery_purchases(retention_expires_at)
  where status='paid';
alter table public.time_capsule_delivery_purchases enable row level security;
revoke all on public.time_capsule_delivery_purchases from public, anon, authenticated;
grant select, insert, update on public.time_capsule_delivery_purchases to service_role;

create table if not exists public.time_capsule_delivery_recipients (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  purchase_id uuid not null references public.time_capsule_delivery_purchases(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  channel text not null check (channel in ('email','whatsapp','instagram','facebook')),
  destination_ciphertext bytea not null,
  destination_fingerprint text not null check (destination_fingerprint ~ '^[a-f0-9]{64}$'),
  display_name text,
  consent_confirmed_at timestamptz not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique(purchase_id, channel, destination_fingerprint)
);
create index if not exists time_capsule_delivery_recipients_purchase_idx
  on public.time_capsule_delivery_recipients(purchase_id);
alter table public.time_capsule_delivery_recipients enable row level security;
revoke all on public.time_capsule_delivery_recipients from public, anon, authenticated;
grant select, insert, update, delete on public.time_capsule_delivery_recipients to service_role;

create table if not exists public.time_capsule_delivery_attachments (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  purchase_id uuid not null references public.time_capsule_delivery_purchases(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete restrict,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
  byte_size bigint not null check (byte_size > 0),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default pg_catalog.now()
);
create index if not exists time_capsule_delivery_attachments_purchase_idx
  on public.time_capsule_delivery_attachments(purchase_id);
alter table public.time_capsule_delivery_attachments enable row level security;
revoke all on public.time_capsule_delivery_attachments from public, anon, authenticated;
grant select, insert, delete on public.time_capsule_delivery_attachments to service_role;

create table if not exists public.time_capsule_delivery_jobs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  purchase_id uuid not null references public.time_capsule_delivery_purchases(id) on delete restrict,
  recipient_id uuid not null references public.time_capsule_delivery_recipients(id) on delete restrict,
  channel text not null check (channel in ('email','whatsapp','instagram','facebook')),
  scheduled_at timestamptz not null,
  timezone text not null,
  status text not null default 'pending'
    check (status in ('pending','processing','sent','delivered','failed','cancelled','expired')),
  idempotency_key text not null unique,
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default pg_catalog.now(),
  lease_token uuid,
  lease_until timestamptz,
  provider_message_id text,
  last_error_code text,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique(purchase_id, recipient_id, scheduled_at)
);
create index if not exists time_capsule_delivery_jobs_due_idx
  on public.time_capsule_delivery_jobs(next_attempt_at, scheduled_at)
  where status in ('pending','failed');
create index if not exists time_capsule_delivery_jobs_lease_idx
  on public.time_capsule_delivery_jobs(lease_until)
  where status='processing';
alter table public.time_capsule_delivery_jobs enable row level security;
revoke all on public.time_capsule_delivery_jobs from public, anon, authenticated;
grant select, insert, update on public.time_capsule_delivery_jobs to service_role;

create table if not exists public.time_capsule_delivery_storage_cleanup (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  storage_path text not null unique,
  purchase_id uuid references public.time_capsule_delivery_purchases(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','processing','removed','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default pg_catalog.now(),
  lease_token uuid,
  lease_until timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
create index if not exists time_capsule_delivery_storage_cleanup_due_idx
  on public.time_capsule_delivery_storage_cleanup(next_attempt_at)
  where status in ('pending','failed');
alter table public.time_capsule_delivery_storage_cleanup enable row level security;
revoke all on public.time_capsule_delivery_storage_cleanup from public, anon, authenticated;
grant select, insert, update on public.time_capsule_delivery_storage_cleanup to service_role;

insert into storage.buckets(id,name,public)
values ('time-capsule-private','time-capsule-private',false)
on conflict (id) do update set public=false;

create or replace function public.claim_due_time_capsule_delivery_jobs(p_limit integer default 25)
returns table (
  job_id uuid, purchase_id uuid, recipient_id uuid, channel text,
  scheduled_at timestamptz, timezone text, idempotency_key text, lease_token uuid
)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit < 1 or p_limit > 100 then raise exception 'TIME_CAPSULE_DELIVERY_BATCH_INVALID'; end if;
  return query
  with due as (
    select j.id from public.time_capsule_delivery_jobs j
    join public.time_capsule_delivery_purchases p on p.id=j.purchase_id
    where p.status='paid'
      and p.retention_expires_at > pg_catalog.now()
      and j.scheduled_at <= pg_catalog.now()
      and j.next_attempt_at <= pg_catalog.now()
      and (j.status in ('pending','failed') or
           (j.status='processing' and j.lease_until < pg_catalog.now()))
    order by j.scheduled_at,j.created_at
    for update of j skip locked limit p_limit
  )
  update public.time_capsule_delivery_jobs j
    set status='processing',attempts=j.attempts+1,
        lease_token=pg_catalog.gen_random_uuid(),
        lease_until=pg_catalog.now()+interval '5 minutes',
        updated_at=pg_catalog.now()
  from due where j.id=due.id
  returning j.id,j.purchase_id,j.recipient_id,j.channel,j.scheduled_at,j.timezone,
            j.idempotency_key,j.lease_token;
end;
$$;
revoke all on function public.claim_due_time_capsule_delivery_jobs(integer) from public,anon,authenticated;
grant execute on function public.claim_due_time_capsule_delivery_jobs(integer) to service_role;

create or replace function public.complete_time_capsule_delivery_job(
  p_job_id uuid,p_lease_token uuid,p_result text,p_provider_message_id text default null,
  p_error_code text default null,p_retry_seconds integer default 300
) returns boolean
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_result not in ('sent','delivered','failed') then raise exception 'TIME_CAPSULE_DELIVERY_RESULT_INVALID'; end if;
  if p_retry_seconds < 30 or p_retry_seconds > 86400 then raise exception 'TIME_CAPSULE_RETRY_INTERVAL_INVALID'; end if;
  update public.time_capsule_delivery_jobs
  set status=p_result,
      provider_message_id=case when p_result in ('sent','delivered') then p_provider_message_id else provider_message_id end,
      sent_at=case when p_result in ('sent','delivered') then coalesce(sent_at,pg_catalog.now()) else sent_at end,
      delivered_at=case when p_result='delivered' then pg_catalog.now() else delivered_at end,
      last_error_code=case when p_result='failed' then left(coalesce(p_error_code,'PROVIDER_FAILURE'),80) else null end,
      next_attempt_at=case when p_result='failed' then pg_catalog.now()+p_retry_seconds*interval '1 second' else next_attempt_at end,
      lease_token=null,lease_until=null,updated_at=pg_catalog.now()
  where id=p_job_id and status='processing' and lease_token=p_lease_token;
  return found;
end;
$$;
revoke all on function public.complete_time_capsule_delivery_job(uuid,uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.complete_time_capsule_delivery_job(uuid,uuid,text,text,text,integer) to service_role;

commit;
