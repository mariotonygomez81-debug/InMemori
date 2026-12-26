-- Hito 153: archivo reversible de borradores gratuitos, privados y sin orden.
alter table public.memorials add column if not exists archived_at timestamptz;
create index if not exists memorials_owner_archived_created_idx on public.memorials(user_id, archived_at, created_at desc);
comment on column public.memorials.archived_at is 'Archivo reversible elegido por el titular. Solo aplica a borradores gratuitos privados sin orden; no elimina contenido ni archivos.';

create or replace function public.guard_free_memorial_draft_archive_state()
returns trigger
language plpgsql
set search_path = public
as $guard$
begin
  if old.archived_at is not null
     and (new.order_id is distinct from old.order_id
       or new.is_preview_draft is distinct from old.is_preview_draft
       or new.is_public is distinct from old.is_public
       or new.published_at is distinct from old.published_at) then
    raise exception 'ARCHIVED_DRAFT_STATE_LOCKED';
  end if;
  if new.archived_at is distinct from old.archived_at
     and (new.is_preview_draft is distinct from true
       or new.is_public is distinct from false
       or new.order_id is not null
       or new.published_at is not null) then
    raise exception 'DRAFT_ARCHIVE_STATE_NOT_ELIGIBLE';
  end if;
  return new;
end;
$guard$;
drop trigger if exists memorials_guard_free_draft_archive_state on public.memorials;
create trigger memorials_guard_free_draft_archive_state
before update on public.memorials
for each row execute function public.guard_free_memorial_draft_archive_state();

create or replace function public.archive_free_memorial_draft(p_memorial_id uuid, p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare m public.memorials;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
 if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
 if m.is_preview_draft is distinct from true or m.is_public is distinct from false or m.order_id is not null then raise exception 'DRAFT_NOT_ARCHIVABLE'; end if;
 if m.archived_at is not null then return jsonb_build_object('archived',true,'alreadyArchived',true); end if;
 update public.memorials set archived_at=now() where id=p_memorial_id and user_id=p_owner_id;
 return jsonb_build_object('archived',true,'alreadyArchived',false);
end; $$;

create or replace function public.restore_free_memorial_draft(p_memorial_id uuid, p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare m public.memorials;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
 select * into m from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
 if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
 if m.is_preview_draft is distinct from true or m.is_public is distinct from false or m.order_id is not null then raise exception 'DRAFT_NOT_RESTORABLE'; end if;
 if m.archived_at is null then return jsonb_build_object('archived',false,'alreadyRestored',true); end if;
 update public.memorials set archived_at=null where id=p_memorial_id and user_id=p_owner_id;
 return jsonb_build_object('archived',false,'alreadyRestored',false);
end; $$;

revoke all on function public.archive_free_memorial_draft(uuid,uuid) from public,anon,authenticated;
revoke all on function public.restore_free_memorial_draft(uuid,uuid) from public,anon,authenticated;
grant execute on function public.archive_free_memorial_draft(uuid,uuid) to service_role;
grant execute on function public.restore_free_memorial_draft(uuid,uuid) to service_role;
