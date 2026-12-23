-- Hito 152: private reporting and audited platform review for public condolences.
-- Reporting never hides, deletes or changes the publication state of a message.

create table public.condolence_reports (
  id uuid primary key default gen_random_uuid(),
  memorial_id uuid not null references public.memorials(id) on delete cascade,
  condolence_id uuid references public.condolences(id) on delete set null,
  report_key uuid not null,
  reason text not null check (reason in ('spam','harassment','personal_information','impersonation','other')),
  details text not null default '' check (char_length(details)<=500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  version integer not null default 0 check (version>=0),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  resolution_reason text check (resolution_reason is null or resolution_reason in ('reviewed','no_action','duplicate','insufficient_information')),
  last_request_id uuid,
  unique (condolence_id,report_key)
);
create index condolence_reports_queue_idx on public.condolence_reports(status,created_at,id);
create index condolence_reports_memorial_idx on public.condolence_reports(memorial_id,created_at desc);
alter table public.condolence_reports enable row level security;
revoke all on public.condolence_reports from public,anon,authenticated;
grant select,insert,update,delete on public.condolence_reports to service_role;

create or replace function public.submit_public_condolence_report(
  p_slug text,p_condolence_id uuid,p_report_key uuid,p_reason text,p_details text default ''
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  m public.memorials%rowtype;
  c public.condolences%rowtype;
  existing public.condolence_reports%rowtype;
  v_message_count integer;
  v_memorial_count integer;
  v_details text;
  new_id uuid;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  v_details:=btrim(regexp_replace(coalesce(p_details,''),'[[:cntrl:]]',' ','g'));
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*
    raise exception 'CONDOLENCE_REPORT_INPUT_INVALID';
  end if;

  select * into m from public.memorials where slug=p_slug for update;
  if not found or not m.is_public or m.is_preview_draft or m.published_at is null then
    raise exception 'CONDOLENCE_REPORT_MEMORIAL_NOT_PUBLIC';
  end if;
  if not exists (
    select 1 from public.memorial_publications p
    where p.memorial_id=m.id and p.owner_id=m.user_id
      and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  ) then raise exception 'CONDOLENCE_REPORTS_DISABLED'; end if;

  select * into c from public.condolences
  where id=p_condolence_id and memorial_id=m.id
    and moderation_status='approved' and is_approved=true;
  if not found then raise exception 'CONDOLENCE_REPORT_TARGET_NOT_PUBLIC'; end if;

  select * into existing from public.condolence_reports
  where condolence_id=p_condolence_id and report_key=p_report_key;
  if found then
    if existing.reason is distinct from p_reason
      or existing.details is distinct from v_details then
      raise exception 'CONDOLENCE_REPORT_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('id',existing.id,'duplicate',true,'status',existing.status);
  end if;

  select count(*) into v_message_count from public.condolence_reports
    where condolence_id=p_condolence_id and created_at>now()-interval '1 hour';
  select count(*) into v_memorial_count from public.condolence_reports
    where memorial_id=m.id and created_at>now()-interval '1 hour';
  if v_message_count>=5 or v_memorial_count>=30 then raise exception 'CONDOLENCE_REPORT_RATE_LIMITED'; end if;

  insert into public.condolence_reports(memorial_id,condolence_id,report_key,reason,details)
  values(m.id,p_condolence_id,p_report_key,p_reason,v_details)
  returning id into new_id;
  return jsonb_build_object('id',new_id,'duplicate',false,'status','open');
end;
$$;
revoke all on function public.submit_public_condolence_report(text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_public_condolence_report(text,uuid,uuid,text,text) to service_role;

create or replace function public.list_public_condolence_reports(p_actor_id uuid,p_limit integer default 50)
returns table(
  report_id uuid,memorial_slug text,condolence_id uuid,author_name text,message text,
  reason text,details text,status text,created_at timestamptz,version integer
) language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.scope in ('operations','global')
  ) then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
  if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'CONDOLENCE_REPORT_LIMIT_INVALID'; end if;

  return query
    select r.id,m.slug,r.condolence_id,c.author_name,c.message,r.reason,r.details,r.status,r.created_at,r.version
    from public.condolence_reports r
    join public.memorials m on m.id=r.memorial_id
    left join public.condolences c on c.id=r.condolence_id
    where r.status='open'
    order by r.created_at asc,r.id asc
    limit p_limit;
end;
$$;
revoke all on function public.list_public_condolence_reports(uuid,integer) from public,anon,authenticated;
grant execute on function public.list_public_condolence_reports(uuid,integer) to service_role;

create or replace function public.resolve_public_condolence_report(
  p_actor_id uuid,p_report_id uuid,p_expected_version integer,p_request_id uuid,
  p_decision text,p_reason_code text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.condolence_reports%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.scope in ('operations','global')
  ) then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
  if p_decision is null or p_decision not in ('resolved','dismissed')
    or p_reason_code is null or p_reason_code not in ('reviewed','no_action','duplicate','insufficient_information')
    or p_expected_version is null or p_expected_version<0 or p_request_id is null then
    raise exception 'CONDOLENCE_REPORT_INPUT_INVALID';
  end if;

  select * into r from public.condolence_reports where id=p_report_id for update;
  if not found then raise exception 'CONDOLENCE_REPORT_NOT_FOUND'; end if;
  if r.last_request_id=p_request_id then
    if r.status is distinct from p_decision or r.resolution_reason is distinct from p_reason_code then
      raise exception 'CONDOLENCE_REPORT_REQUEST_CONFLICT';
    end if;
    return jsonb_build_object('updated',false,'status',r.status,'version',r.version,'duplicate',true);
  end if;
  if r.status<>'open' or r.version<>p_expected_version then raise exception 'CONDOLENCE_REPORT_STALE'; end if;

  update public.condolence_reports
  set status=p_decision,version=version+1,reviewed_at=now(),reviewed_by=p_actor_id,
    resolution_reason=p_reason_code,last_request_id=p_request_id
  where id=p_report_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'public_condolence_report.'||p_decision,'platform',null,
    jsonb_build_object('report_id',p_report_id,'reason_code',p_reason_code,
      'previous_version',r.version,'version',r.version+1));
  return jsonb_build_object('updated',true,'status',p_decision,'version',r.version+1,'duplicate',false);
end;
$$;
revoke all on function public.resolve_public_condolence_report(uuid,uuid,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function public.resolve_public_condolence_report(uuid,uuid,integer,uuid,text,text) to service_role;

-- Preserve the non-API owner-executed projection; append the opaque report target ID.
create or replace view inmemori_private.public_memorial_condolences
with (security_barrier=true) as
select m.slug,c.author_name,c.message,c.created_at,c.candle_lit,c.id
from public.condolences c
join public.memorials m on m.id=c.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  and c.moderation_status='approved' and c.is_approved=true;
revoke all on inmemori_private.public_memorial_condolences from public,anon,authenticated,service_role;
grant select on inmemori_private.public_memorial_condolences to anon,authenticated,service_role;

create or replace view public.public_memorial_condolences
with (security_invoker=true,security_barrier=true) as
select slug,author_name,message,created_at,candle_lit,id
from inmemori_private.public_memorial_condolences;
revoke all on public.public_memorial_condolences from public,anon,authenticated;
grant select on public.public_memorial_condolences to anon,authenticated;

comment on table public.condolence_reports is
  'Private reports of public condolence messages; only platform admin RPCs can review. Reporting never changes publication state.';
 or length(p_slug)>80
    or p_condolence_id is null or p_report_key is null or p_reason is null
    or p_reason not in ('spam','harassment','personal_information','impersonation','other')
    or char_length(v_details)>500 then
    raise exception 'CONDOLENCE_REPORT_INPUT_INVALID';
  end if;

  select * into m from public.memorials where slug=p_slug for update;
  if not found or not m.is_public or m.is_preview_draft or m.published_at is null then
    raise exception 'CONDOLENCE_REPORT_MEMORIAL_NOT_PUBLIC';
  end if;
  if not exists (
    select 1 from public.memorial_publications p
    where p.memorial_id=m.id and p.owner_id=m.user_id
      and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  ) then raise exception 'CONDOLENCE_REPORTS_DISABLED'; end if;

  select * into c from public.condolences
  where id=p_condolence_id and memorial_id=m.id
    and moderation_status='approved' and is_approved=true;
  if not found then raise exception 'CONDOLENCE_REPORT_TARGET_NOT_PUBLIC'; end if;

  select * into existing from public.condolence_reports
  where condolence_id=p_condolence_id and report_key=p_report_key;
  if found then
    if existing.reason is distinct from p_reason
      or existing.details is distinct from btrim(coalesce(p_details,'')) then
      raise exception 'CONDOLENCE_REPORT_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('id',existing.id,'duplicate',true,'status',existing.status);
  end if;

  select count(*) into v_message_count from public.condolence_reports
    where condolence_id=p_condolence_id and created_at>now()-interval '1 hour';
  select count(*) into v_memorial_count from public.condolence_reports
    where memorial_id=m.id and created_at>now()-interval '1 hour';
  if v_message_count>=5 or v_memorial_count>=30 then raise exception 'CONDOLENCE_REPORT_RATE_LIMITED'; end if;

  insert into public.condolence_reports(memorial_id,condolence_id,report_key,reason,details)
  values(m.id,p_condolence_id,p_report_key,p_reason,btrim(coalesce(p_details,'')))
  returning id into new_id;
  return jsonb_build_object('id',new_id,'duplicate',false,'status','open');
end;
$$;
revoke all on function public.submit_public_condolence_report(text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_public_condolence_report(text,uuid,uuid,text,text) to service_role;

create or replace function public.list_public_condolence_reports(p_actor_id uuid,p_limit integer default 50)
returns table(
  report_id uuid,memorial_slug text,condolence_id uuid,author_name text,message text,
  reason text,details text,status text,created_at timestamptz,version integer
) language plpgsql security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.scope in ('operations','global')
  ) then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
  if p_limit is null or p_limit<1 or p_limit>50 then raise exception 'CONDOLENCE_REPORT_LIMIT_INVALID'; end if;

  return query
    select r.id,m.slug,r.condolence_id,c.author_name,c.message,r.reason,r.details,r.status,r.created_at,r.version
    from public.condolence_reports r
    join public.memorials m on m.id=r.memorial_id
    left join public.condolences c on c.id=r.condolence_id
    where r.status='open'
    order by r.created_at asc,r.id asc
    limit p_limit;
end;
$$;
revoke all on function public.list_public_condolence_reports(uuid,integer) from public,anon,authenticated;
grant execute on function public.list_public_condolence_reports(uuid,integer) to service_role;

create or replace function public.resolve_public_condolence_report(
  p_actor_id uuid,p_report_id uuid,p_expected_version integer,p_request_id uuid,
  p_decision text,p_reason_code text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.condolence_reports%rowtype;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.scope in ('operations','global')
  ) then raise exception 'ADMIN_ACCESS_REQUIRED'; end if;
  if p_decision is null or p_decision not in ('resolved','dismissed')
    or p_reason_code is null or p_reason_code not in ('reviewed','no_action','duplicate','insufficient_information')
    or p_expected_version is null or p_expected_version<0 or p_request_id is null then
    raise exception 'CONDOLENCE_REPORT_INPUT_INVALID';
  end if;

  select * into r from public.condolence_reports where id=p_report_id for update;
  if not found then raise exception 'CONDOLENCE_REPORT_NOT_FOUND'; end if;
  if r.last_request_id=p_request_id then
    return jsonb_build_object('updated',false,'status',r.status,'version',r.version,'duplicate',true);
  end if;
  if r.status<>'open' or r.version<>p_expected_version then raise exception 'CONDOLENCE_REPORT_STALE'; end if;

  update public.condolence_reports
  set status=p_decision,version=version+1,reviewed_at=now(),reviewed_by=p_actor_id,
    resolution_reason=p_reason_code,last_request_id=p_request_id
  where id=p_report_id;
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'public_condolence_report.'||p_decision,'platform',null,
    jsonb_build_object('report_id',p_report_id,'reason_code',p_reason_code,
      'previous_version',r.version,'version',r.version+1));
  return jsonb_build_object('updated',true,'status',p_decision,'version',r.version+1,'duplicate',false);
end;
$$;
revoke all on function public.resolve_public_condolence_report(uuid,uuid,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function public.resolve_public_condolence_report(uuid,uuid,integer,uuid,text,text) to service_role;

-- Preserve the non-API owner-executed projection; append the opaque report target ID.
create or replace view inmemori_private.public_memorial_condolences
with (security_barrier=true) as
select m.slug,c.author_name,c.message,c.created_at,c.candle_lit,c.id
from public.condolences c
join public.memorials m on m.id=c.memorial_id
join public.memorial_publications p on p.memorial_id=m.id and p.owner_id=m.user_id
where m.is_public=true and m.is_preview_draft=false and m.published_at is not null
  and p.revoked_at is null and p.show_condolences=true and p.condolences_consent_at is not null
  and c.moderation_status='approved' and c.is_approved=true;
revoke all on inmemori_private.public_memorial_condolences from public,anon,authenticated,service_role;
grant select on inmemori_private.public_memorial_condolences to anon,authenticated,service_role;

create or replace view public.public_memorial_condolences
with (security_invoker=true,security_barrier=true) as
select slug,author_name,message,created_at,candle_lit,id
from inmemori_private.public_memorial_condolences;
revoke all on public.public_memorial_condolences from public,anon,authenticated;
grant select on public.public_memorial_condolences to anon,authenticated;

comment on table public.condolence_reports is
  'Private reports of public condolence messages; only platform admin RPCs can review. Reporting never changes publication state.';
