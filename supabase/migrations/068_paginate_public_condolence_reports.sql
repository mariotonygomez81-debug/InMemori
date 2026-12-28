-- Hito 170: paginated server-side access to the private public-condolence report queue.
-- The legacy two-argument RPC remains available to existing server callers.
create or replace function public.list_public_condolence_reports(
  p_actor_id uuid,
  p_limit integer,
  p_offset integer
)
returns table(
  report_id uuid,
  memorial_slug text,
  condolence_id uuid,
  author_name text,
  message text,
  reason text,
  details text,
  status text,
  created_at timestamptz,
  version integer
)
language plpgsql
security definer
set search_path=public
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id
      and g.revoked_at is null
      and g.scope in ('operations','global')
  ) then
    raise exception 'ADMIN_ACCESS_REQUIRED';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 51
    or p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'CONDOLENCE_REPORT_PAGE_INVALID';
  end if;

  return query
    select r.id,m.slug,r.condolence_id,c.author_name,c.message,
      r.reason,r.details,r.status,r.created_at,r.version
    from public.condolence_reports r
    join public.memorials m on m.id=r.memorial_id
    left join public.condolences c on c.id=r.condolence_id
    where r.status='open'
    order by r.created_at asc,r.id asc
    limit p_limit
    offset p_offset;
end;
$$;

revoke all on function public.list_public_condolence_reports(uuid,integer,integer)
  from public,anon,authenticated;
grant execute on function public.list_public_condolence_reports(uuid,integer,integer)
  to service_role;

comment on function public.list_public_condolence_reports(uuid,integer,integer) is
  'Server-only paginated read of open public-condolence reports; stable oldest-first ordering.';
