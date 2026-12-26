-- Hito 178: preserve the account holder's ability to revoke consent until processing begins.
-- The request row is locked before checking the durable run ledger. This matches
-- begin_account_deletion_run's lock order and makes withdrawal/start mutually exclusive.
create or replace function public.withdraw_account_deletion_request(p_user_id uuid,p_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.account_deletion_requests;
begin
  if coalesce(auth.role(),'')<>'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  select * into r
  from public.account_deletion_requests
  where id=p_request_id and user_id=p_user_id
  for update;

  if not found or r.status not in ('requested','reviewing','on_hold','approved') then
    raise exception 'ACCOUNT_DELETION_WITHDRAWAL_NOT_ALLOWED';
  end if;

  -- A run row is durable evidence that the processor has taken ownership.
  -- Even a blocked/expired run may have performed partial treatment, so it is
  -- never safe to reinterpret it as a pre-processing cancellation.
  if exists (
    select 1
    from public.account_deletion_processing_runs
    where request_id=p_request_id
  ) then
    raise exception 'ACCOUNT_DELETION_PROCESSING_ALREADY_STARTED';
  end if;

  update public.account_deletion_requests
  set status='withdrawn',updated_at=clock_timestamp()
  where id=p_request_id;

  insert into public.account_deletion_request_events(request_id,actor_id,event_type,details)
  values (
    p_request_id,p_user_id,'withdrawn',
    jsonb_build_object('withdrawal_stage',r.status,'processing_started',false)
  );
  return true;
end;
$$;

revoke all on function public.withdraw_account_deletion_request(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.withdraw_account_deletion_request(uuid,uuid)
  to service_role;
