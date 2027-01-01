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
  if p_limit < 1 or p_limit > 100 then raise exception 'TIME_CAPSULE_DELIVERY_BATCH_INVALID'; end if;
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
commit;
