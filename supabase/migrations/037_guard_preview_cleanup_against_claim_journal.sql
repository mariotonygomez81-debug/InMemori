-- Hito 036: do not expire/delete a draft while a durable claim journal exists.
-- Versioned only. Manual review/application required; never applied by this task.
-- Requires 026 and 036. A journal row means destination upload/finalization may be
-- ambiguous; preserve source photos until a separately fenced reconciliation.

create or replace function public.claim_expired_preview_drafts(p_limit integer default 100)
returns table(draft_id uuid, lease_token uuid)
language plpgsql security definer set search_path=public
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'INVALID_PREVIEW_CLEANUP_LIMIT';
  end if;
  return query
  with candidates as (
    select d.id
    from public.preview_drafts d
    where d.claimed_at is null
      and d.expires_at <= clock_timestamp() - interval '15 minutes'
      and (d.cleanup_lease_token is null
        or d.cleanup_lease_expires_at <= clock_timestamp())
      and (d.claim_lease_token is null
        or d.claim_lease_expires_at <= clock_timestamp())
      and not exists (
        select 1 from public.preview_claim_transfers t where t.draft_id = d.id
      )
    order by d.expires_at asc, d.created_at asc
    for update skip locked
    limit p_limit
  )
  update public.preview_drafts d
  set cleanup_lease_token = gen_random_uuid(),
      cleanup_lease_expires_at = clock_timestamp() + interval '15 minutes'
  from candidates c
  where d.id = c.id
  returning d.id, d.cleanup_lease_token;
end;
$$;

create or replace function public.complete_expired_preview_draft_cleanup(
  p_draft_id uuid, p_lease_token uuid
) returns boolean
language plpgsql security definer set search_path=public
as $$
declare deleted_count integer;
begin
  delete from public.preview_drafts d
  where d.id = p_draft_id and d.claimed_at is null
    and d.expires_at <= clock_timestamp() - interval '15 minutes'
    and d.cleanup_lease_token = p_lease_token
    and not exists (
      select 1 from public.preview_claim_transfers t where t.draft_id = p_draft_id
    );
  get diagnostics deleted_count = row_count;
  return deleted_count = 1;
end;
$$;

revoke all on function public.claim_expired_preview_drafts(integer) from public, anon, authenticated;
revoke all on function public.complete_expired_preview_draft_cleanup(uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_expired_preview_drafts(integer) to service_role;
grant execute on function public.complete_expired_preview_draft_cleanup(uuid,uuid) to service_role;

comment on function public.claim_expired_preview_drafts(integer) is
  'Claims expired drafts only when no durable preview claim transfer journal exists; preserves ambiguous destinations and source evidence.';
comment on function public.complete_expired_preview_draft_cleanup(uuid,uuid) is
  'Deletes an expired draft only with the current cleanup lease and no durable preview claim transfer journal.';
