-- Hito 349: recipients are encrypted drafts until a verified channel adapter is available.
-- Review/version only; do not apply remotely without explicit authorization.
begin;
alter table public.time_capsule_delivery_recipients
  add column if not exists channel_ready boolean not null default false;
comment on column public.time_capsule_delivery_recipients.channel_ready is
  'False until an official, credentialed and tested channel adapter is enabled by an authorized release.';

create or replace function public.claim_due_time_capsule_delivery_jobs(p_limit integer default 25)
returns table (
  job_id uuid, purchase_id uuid, recipient_id uuid, channel text,
  scheduled_at timestamptz, timezone text, idempotency_key text, lease_token uuid
)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then raise exception 'TIME_CAPSULE_DELIVERY_BATCH_INVALID'; end if;
  return query
  with due as (
    select j.id from public.time_capsule_delivery_jobs j
    join public.time_capsule_delivery_purchases p on p.id=j.purchase_id
    join public.time_capsule_delivery_recipients r on r.id=j.recipient_id and r.purchase_id=j.purchase_id
    where p.status='paid'
      and p.retention_expires_at > pg_catalog.now()
      and r.channel_ready=true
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

create or replace function public.guard_time_capsule_private_recipient()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_purchase public.time_capsule_delivery_purchases%rowtype;
begin
  select * into v_purchase from public.time_capsule_delivery_purchases
    where id=new.purchase_id for share;
  if not found or v_purchase.owner_id<>new.owner_id then raise exception 'TIME_CAPSULE_RECIPIENT_OWNER_MISMATCH'; end if;
  if v_purchase.status<>'paid' or v_purchase.retention_expires_at is null or v_purchase.retention_expires_at<=pg_catalog.now()
    then raise exception 'TIME_CAPSULE_PURCHASE_NOT_ACTIVE'; end if;
  if new.channel_ready is distinct from false then raise exception 'TIME_CAPSULE_CHANNEL_NOT_VERIFIED'; end if;
  return new;
end;
$$;
drop trigger if exists time_capsule_private_recipient_guard on public.time_capsule_delivery_recipients;
create trigger time_capsule_private_recipient_guard
before insert or update on public.time_capsule_delivery_recipients
for each row execute function public.guard_time_capsule_private_recipient();

create or replace function public.guard_time_capsule_private_attachment()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_purchase public.time_capsule_delivery_purchases%rowtype;
declare v_catalog public.time_capsule_delivery_catalog%rowtype;
begin
  select * into v_purchase from public.time_capsule_delivery_purchases
    where id=new.purchase_id for share;
  if not found or v_purchase.owner_id<>new.owner_id then raise exception 'TIME_CAPSULE_ATTACHMENT_OWNER_MISMATCH'; end if;
  if v_purchase.status<>'paid' or v_purchase.retention_expires_at is null or v_purchase.retention_expires_at<=pg_catalog.now()
    then raise exception 'TIME_CAPSULE_PURCHASE_NOT_ACTIVE'; end if;
  select * into v_catalog from public.time_capsule_delivery_catalog where id=true and enabled=true for share;
  if not found or new.byte_size>v_catalog.max_attachment_bytes then raise exception 'TIME_CAPSULE_ATTACHMENT_LIMIT_EXCEEDED'; end if;
  if new.storage_path not like new.owner_id::text||'/'||new.purchase_id::text||'/%'
    then raise exception 'TIME_CAPSULE_ATTACHMENT_PATH_INVALID'; end if;
  return new;
end;
$$;
drop trigger if exists time_capsule_private_attachment_guard on public.time_capsule_delivery_attachments;
create trigger time_capsule_private_attachment_guard
before insert or update on public.time_capsule_delivery_attachments
for each row execute function public.guard_time_capsule_private_attachment();

create or replace function public.guard_time_capsule_delivery_job()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_purchase public.time_capsule_delivery_purchases%rowtype;
declare v_recipient public.time_capsule_delivery_recipients%rowtype;
begin
  -- Refund/expiry must be able to cancel already-queued jobs after the purchase
  -- becomes inactive. Only permit a terminal cancellation that preserves linkage.
  if tg_op='UPDATE' and new.status='cancelled'
     and old.status in ('pending','processing','failed')
     and new.purchase_id=old.purchase_id
     and new.recipient_id=old.recipient_id
     and new.channel=old.channel then
    return new;
  end if;
  select * into v_purchase from public.time_capsule_delivery_purchases where id=new.purchase_id for share;
  select * into v_recipient from public.time_capsule_delivery_recipients where id=new.recipient_id for share;
  if not found or v_recipient.purchase_id<>new.purchase_id or v_recipient.channel<>new.channel
    then raise exception 'TIME_CAPSULE_DELIVERY_RECIPIENT_MISMATCH'; end if;
  if v_purchase.status<>'paid' or v_purchase.retention_expires_at is null or v_purchase.retention_expires_at<=pg_catalog.now()
    then raise exception 'TIME_CAPSULE_PURCHASE_NOT_ACTIVE'; end if;
  if v_recipient.channel_ready is distinct from true then raise exception 'TIME_CAPSULE_CHANNEL_NOT_VERIFIED'; end if;
  return new;
end;
$$;
drop trigger if exists time_capsule_delivery_job_guard on public.time_capsule_delivery_jobs;
create trigger time_capsule_delivery_job_guard
before insert or update on public.time_capsule_delivery_jobs
for each row execute function public.guard_time_capsule_delivery_job();

revoke all on function public.guard_time_capsule_private_recipient() from public,anon,authenticated;
revoke all on function public.guard_time_capsule_private_attachment() from public,anon,authenticated;
revoke all on function public.guard_time_capsule_delivery_job() from public,anon,authenticated;

commit;
