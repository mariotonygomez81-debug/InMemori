-- Hito 036: an explicit unpublish must fence any still-running publication attempt.
-- Versioned only. Requires 024, 025 and 017; never applied by static-only work.
-- Lock order matches reserve/publish: memorial -> publication reservation -> media rows.

create or replace function public.unpublish_memorial_secure(
  p_memorial_id uuid,
  p_owner_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  m public.memorials;
  paths jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_memorial_id is null or p_owner_id is null then
    raise exception 'INVALID_UNPUBLISH_REQUEST';
  end if;

  -- This is the same first lock acquired by reserve_memorial_publication and
  -- publish_memorial_secure_reserved. Whichever operation wins defines ordering.
  select * into m
  from public.memorials
  where id = p_memorial_id and user_id = p_owner_id
  for update;
  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;

  -- Delete even an expired reservation: an in-flight request with this attempt
  -- must fail its later wrapper check rather than republish after explicit revoke.
  delete from public.memorial_publication_reservations
  where memorial_id = p_memorial_id and owner_id = p_owner_id;

  if exists (
    select 1
    from public.memorial_publications
    where memorial_id = p_memorial_id
      and owner_id = p_owner_id
      and revoked_at is null
  ) then
    insert into public.memorial_publication_events(
      memorial_id, owner_id, event_type, consent_version, event_data
    ) values (
      p_memorial_id, p_owner_id, 'revoked', 'inmemori-publication-v1', '{}'::jsonb
    );
  end if;

  update public.memorial_publications
  set revoked_at = coalesce(revoked_at, clock_timestamp())
  where memorial_id = p_memorial_id and owner_id = p_owner_id;

  update public.memorials
  set is_public = false, is_preview_draft = true, published_at = null
  where id = p_memorial_id and user_id = p_owner_id;

  -- Visible objects become immediately eligible through 024's trigger.
  -- Already-hidden staged paths retain their 15-minute upload grace period.
  update public.media_items
  set public_visible = false
  where memorial_id = p_memorial_id
    and owner_id = p_owner_id
    and public_storage_path is not null;

  select coalesce(jsonb_agg(public_storage_path), '[]'::jsonb)
  into paths
  from public.media_items
  where memorial_id = p_memorial_id
    and owner_id = p_owner_id
    and public_storage_path is not null;

  return jsonb_build_object('unpublished', true, 'paths', paths);
end;
$$;

revoke all on function public.unpublish_memorial_secure(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.unpublish_memorial_secure(uuid, uuid)
  to service_role;

comment on function public.unpublish_memorial_secure(uuid, uuid) is
  'Idempotently revokes public visibility and cancels any in-flight publication reservation under the memorial lock.';
