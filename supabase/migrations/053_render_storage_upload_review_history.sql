-- Append-only, superadmin-only history for human render upload review decisions.
-- Versioned only. CI applies this migration to disposable PostgreSQL; never apply remotely without approval.
create or replace function public.list_render_storage_upload_review_events(
  p_actor_id uuid,p_review_id uuid,p_limit integer default 26,
  p_after_created_at timestamptz default null,p_after_event_id uuid default null
)
returns table(
  event_id uuid,review_id uuid,job_id uuid,actor_id uuid,action text,
  previous_status text,next_status text,reason_code text,
  reconciliation_state text,last_outcome text,
  original_sha256 text,original_byte_size bigint,
  observed_sha256 text,observed_byte_size bigint,
  review_version integer,created_at timestamptz
)
language plpgsql security definer set search_path=public
as $$
begin
  if p_actor_id is null or p_review_id is null then
    raise exception 'RENDER_UPLOAD_REVIEW_HISTORY_INPUT_INVALID';
  end if;
  if not exists(select 1 from public.admin_access_grants g where g.user_id=p_actor_id
    and g.revoked_at is null and g.access_level='superadmin' and g.scope='global') then
    raise exception 'RENDER_UPLOAD_REVIEW_SUPERADMIN_REQUIRED';
  end if;
  if p_limit is null or p_limit<1 or p_limit>51
    or ((p_after_created_at is null)<>(p_after_event_id is null)) then
    raise exception 'RENDER_UPLOAD_REVIEW_HISTORY_QUERY_INVALID';
  end if;
  if not exists(select 1 from public.render_storage_upload_intents i
    where i.review_id=p_review_id
      and exists(select 1 from public.render_jobs j where j.id=i.job_id
        and j.status='completed' and i.storage_path is distinct from j.generated_video_storage_path)) then
    raise exception 'RENDER_UPLOAD_REVIEW_NOT_FOUND';
  end if;
  return query
  select e.id,e.review_id,e.job_id,e.actor_id,e.action,e.previous_status,e.next_status,
    e.reason_code,e.reconciliation_state,e.last_outcome,e.original_sha256,e.original_byte_size,
    e.observed_sha256,e.observed_byte_size,e.review_version,e.created_at
  from public.render_storage_upload_review_events e
  where e.review_id=p_review_id
    and (p_after_created_at is null or (e.created_at,e.id)<(p_after_created_at,p_after_event_id))
  order by e.created_at desc,e.id desc
  limit p_limit;
end;
$$;
revoke all on function public.list_render_storage_upload_review_events(uuid,uuid,integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.list_render_storage_upload_review_events(uuid,uuid,integer,timestamptz,uuid) to service_role;
