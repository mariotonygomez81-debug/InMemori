-- Keep capsule content mutations and their audit records in one PostgreSQL transaction.
-- Versioned for disposable CI/review only; never applied remotely by this change.
create or replace function public.update_time_capsule_secure(
  p_capsule_id uuid,p_memorial_id uuid,p_owner_id uuid,
  p_title text default null,p_message text default null,p_unlock_date timestamptz default null
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_memorial public.memorials%rowtype;
  v_capsule public.time_capsules%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_title is null and p_message is null and p_unlock_date is null then
    raise exception 'TIME_CAPSULE_UPDATE_EMPTY';
  end if;
  if p_title is not null and char_length(btrim(p_title)) not between 1 and 100
    or p_message is not null and char_length(btrim(p_message)) not between 1 and 5000 then
    raise exception 'TIME_CAPSULE_CONTENT_INVALID';
  end if;
  if p_unlock_date is not null and
    (p_unlock_date < now()+interval '1 hour' or p_unlock_date > now()+interval '36525 days') then
    raise exception 'TIME_CAPSULE_UNLOCK_DATE_INVALID';
  end if;
  select * into v_memorial from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_OWNED'; end if;
  select * into v_capsule from public.time_capsules
    where id=p_capsule_id and memorial_id=p_memorial_id and owner_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_FOUND'; end if;
  if v_capsule.release_status='released' then raise exception 'TIME_CAPSULE_ALREADY_RELEASED'; end if;

  update public.time_capsules set
    title=coalesce(btrim(p_title),title),
    message=coalesce(btrim(p_message),message),
    unlock_date=coalesce(p_unlock_date,unlock_date)
  where id=p_capsule_id returning * into v_capsule;
  insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
    values(p_capsule_id,p_memorial_id,p_owner_id,'updated');
  return to_jsonb(v_capsule);
end;
$$;

create or replace function public.delete_time_capsule_secure(
  p_capsule_id uuid,p_memorial_id uuid,p_owner_id uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_memorial public.memorials%rowtype;
  v_capsule public.time_capsules%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  select * into v_memorial from public.memorials
    where id=p_memorial_id and user_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_OWNED'; end if;
  select * into v_capsule from public.time_capsules
    where id=p_capsule_id and memorial_id=p_memorial_id and owner_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_FOUND'; end if;

  -- Event and deletion commit or roll back together; the FK preserves the audit row with a null capsule_id.
  insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
    values(p_capsule_id,p_memorial_id,p_owner_id,'deleted');
  delete from public.time_capsules where id=p_capsule_id;
  return jsonb_build_object('deleted',true,'capsule_id',p_capsule_id);
end;
$$;

revoke all on function public.update_time_capsule_secure(uuid,uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.delete_time_capsule_secure(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.update_time_capsule_secure(uuid,uuid,uuid,text,text,timestamptz) to service_role;
grant execute on function public.delete_time_capsule_secure(uuid,uuid,uuid) to service_role;
