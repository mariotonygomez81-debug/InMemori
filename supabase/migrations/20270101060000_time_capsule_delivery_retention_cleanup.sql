-- Hito 351: expire paid capsule delivery data and reconcile private attachment removal.
-- Versioned for CI/review only. Do not apply to remote Supabase without explicit authorization.
begin;

alter table public.time_capsule_delivery_storage_cleanup
  add column if not exists last_error_code text;

create index if not exists time_capsule_delivery_storage_cleanup_lease_idx
  on public.time_capsule_delivery_storage_cleanup(lease_until)
  where status='processing';

create or replace function public.claim_expired_time_capsule_attachment_cleanup(p_limit integer default 100)
returns table (
  cleanup_id uuid, purchase_id uuid, storage_path text, lease_token uuid, requested_at timestamptz
)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'TIME_CAPSULE_CLEANUP_BATCH_INVALID'; end if;

  update public.time_capsule_delivery_purchases
    set status='expired',updated_at=pg_catalog.now()
    where status='paid' and retention_expires_at is not null
      and retention_expires_at<=pg_catalog.now();

  update public.time_capsule_delivery_jobs j
    set status='cancelled',lease_token=null,lease_until=null,updated_at=pg_catalog.now()
    from public.time_capsule_delivery_purchases p
    where p.id=j.purchase_id and p.status in ('expired','refunded')
      and j.status in ('pending','processing','failed');

  insert into public.time_capsule_delivery_storage_cleanup(storage_path,purchase_id)
    select a.storage_path,a.purchase_id
    from public.time_capsule_delivery_attachments a
    join public.time_capsule_delivery_purchases p on p.id=a.purchase_id
    where p.status in ('expired','refunded')
       or (p.retention_expires_at is not null and p.retention_expires_at<=pg_catalog.now())
    on conflict on constraint time_capsule_delivery_storage_cleanup_storage_path_key do nothing;

  -- Recipient destinations and delivery history are no longer needed after expiry/refund.
  delete from public.time_capsule_delivery_jobs j
    using public.time_capsule_delivery_purchases p
    where p.id=j.purchase_id and p.status in ('expired','refunded');
  delete from public.time_capsule_delivery_recipients r
    using public.time_capsule_delivery_purchases p
    where p.id=r.purchase_id and p.status in ('expired','refunded');

  return query
  with due as (
    select q.id from public.time_capsule_delivery_storage_cleanup q
    where q.next_attempt_at<=pg_catalog.now()
      and (q.status in ('pending','failed')
        or (q.status='processing' and q.lease_until<pg_catalog.now()))
    order by q.created_at,q.id
    for update skip locked
    limit p_limit
  )
  update public.time_capsule_delivery_storage_cleanup q
    set status='processing',attempts=q.attempts+1,
        lease_token=pg_catalog.gen_random_uuid(),
        lease_until=pg_catalog.now()+interval '5 minutes',
        last_error_code=null,updated_at=pg_catalog.now()
    from due where q.id=due.id
    returning q.id,q.purchase_id,q.storage_path,q.lease_token,q.created_at;
end;
$$;

create or replace function public.complete_expired_time_capsule_attachment_cleanup(
  p_cleanup_id uuid,p_purchase_id uuid,p_storage_path text,p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=''
as $$
declare v_completed boolean;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.time_capsule_delivery_storage_cleanup
    set status='removed',lease_token=null,lease_until=null,last_error_code=null,updated_at=pg_catalog.now()
    where id=p_cleanup_id and purchase_id=p_purchase_id and storage_path=p_storage_path
      and status='processing' and lease_token=p_lease_token;
  v_completed:=found;
  if not v_completed then return false; end if;
  delete from public.time_capsule_delivery_attachments
    where purchase_id=p_purchase_id and storage_path=p_storage_path;
  return true;
end;
$$;

create or replace function public.release_expired_time_capsule_attachment_cleanup(
  p_cleanup_id uuid,p_lease_token uuid,p_error_code text
) returns boolean
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  update public.time_capsule_delivery_storage_cleanup
    set status='failed',lease_token=null,lease_until=null,
        next_attempt_at=pg_catalog.now()+least(21600,30*(2^least(greatest(attempts-1,0),10))::integer)*interval '1 second',
        last_error_code=case when p_error_code in ('STORAGE_REMOVE_FAILED','STORAGE_EXCEPTION','STORAGE_PATH_INVALID','COMPLETION_UNCONFIRMED')
          then p_error_code else 'STORAGE_EXCEPTION' end,
        updated_at=pg_catalog.now()
    where id=p_cleanup_id and status='processing' and lease_token=p_lease_token;
  return found;
end;
$$;

revoke all on function public.claim_expired_time_capsule_attachment_cleanup(integer) from public,anon,authenticated;
revoke all on function public.complete_expired_time_capsule_attachment_cleanup(uuid,uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.release_expired_time_capsule_attachment_cleanup(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_expired_time_capsule_attachment_cleanup(integer) to service_role;
grant execute on function public.complete_expired_time_capsule_attachment_cleanup(uuid,uuid,text,uuid) to service_role;
grant execute on function public.release_expired_time_capsule_attachment_cleanup(uuid,uuid,text) to service_role;

commit;
