-- Hito 226: disambiguate the output parameter from the cleanup queue column.
-- The original claim RPC returned SQLSTATE 42702 because media_id is both a
-- RETURNS TABLE output variable and the unique queue column.
-- Preserve the lease, stale-upload recovery, ordering, limits and service-role fence.
create or replace function public.claim_paid_photo_storage_cleanup(p_limit integer default 100)
returns table(media_id uuid,owner_id uuid,memorial_id uuid,storage_path text,lease_token uuid,requested_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'INVALID_CLEANUP_LIMIT'; end if;

  with stale_candidates as (
    select id from public.media_items
    where upload_status='pending' and media_type='photo'
      and created_at <= clock_timestamp() - interval '15 minutes'
    order by created_at,id
    for update skip locked
    limit p_limit
  ), abandoned as (
    update public.media_items mi
    set upload_status='deleting'
    from stale_candidates c
    where mi.id=c.id
    returning mi.id,mi.owner_id,mi.memorial_id,mi.storage_path
  )
  insert into public.paid_photo_storage_cleanup(media_id,owner_id,memorial_id,storage_path)
  select abandoned.id,abandoned.owner_id,abandoned.memorial_id,abandoned.storage_path from abandoned
  on conflict on constraint paid_photo_storage_cleanup_media_id_key do nothing;

  return query
  with candidates as (
    select q.id from public.paid_photo_storage_cleanup q
    where q.next_attempt_at <= clock_timestamp()
      and (q.lease_token is null or q.lease_expires_at <= clock_timestamp())
    order by q.next_attempt_at,q.requested_at,q.id
    for update skip locked limit p_limit
  ), claimed as (
    update public.paid_photo_storage_cleanup q
    set lease_token=gen_random_uuid(),
        lease_expires_at=clock_timestamp()+interval '15 minutes',
        attempts=q.attempts+1,last_error_code=null,updated_at=clock_timestamp()
    from candidates c where q.id=c.id
    returning q.media_id,q.owner_id,q.memorial_id,q.storage_path,q.lease_token,q.requested_at
  )
  select c.media_id,c.owner_id,c.memorial_id,c.storage_path,c.lease_token,c.requested_at from claimed c;
end;
$$;

revoke all on function public.claim_paid_photo_storage_cleanup(integer) from public,anon,authenticated;
grant execute on function public.claim_paid_photo_storage_cleanup(integer) to service_role;
