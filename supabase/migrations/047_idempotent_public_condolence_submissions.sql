-- P0: public condolence submission retries are idempotent after ambiguous HTTP responses.
-- Versioned and validated only in disposable PostgreSQL CI; never applied remotely here.
alter table public.condolences add column if not exists submission_key uuid;
create unique index if not exists condolences_memorial_submission_key_uidx
  on public.condolences(memorial_id,submission_key) where submission_key is not null;
drop function if exists public.submit_public_condolence_secure(text,text,text,boolean);
create function public.submit_public_condolence_secure(
  p_slug text,p_author_name text,p_message text,p_candle_lit boolean,p_submission_key uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_memorial public.memorials%rowtype;
  v_existing public.condolences%rowtype;
  v_id uuid;
  v_recent integer;
  v_hour integer;
  v_pending integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_submission_key is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug)>80
    or length(btrim(coalesce(p_author_name,''))) not between 2 and 80
    or length(btrim(coalesce(p_message,''))) not between 1 and 1000
    or p_author_name ~ '[<>[:cntrl:]]'
    or replace(replace(replace(p_message,chr(9),''),chr(10),''),chr(13),'') ~ '[[:cntrl:]]' then
    raise exception 'CONDOLENCE_CONTENT_INVALID';
  end if;
  select * into v_memorial from public.memorials where slug=p_slug for update;
  if not found then raise exception 'CONDOLENCE_MEMORIAL_NOT_PUBLIC'; end if;

  -- Check the receipt before rate limits/consent so a lost response can be recovered safely.
  select * into v_existing from public.condolences
    where memorial_id=v_memorial.id and submission_key=p_submission_key;
  if found then
    if v_existing.author_name is distinct from btrim(p_author_name)
      or v_existing.message is distinct from btrim(p_message)
      or v_existing.candle_lit is distinct from coalesce(p_candle_lit,false) then
      raise exception 'CONDOLENCE_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('id',v_existing.id,'status',v_existing.moderation_status,
      'candle_lit',v_existing.candle_lit,'duplicate',true);
  end if;
  if not v_memorial.is_public or v_memorial.is_preview_draft or v_memorial.published_at is null then
    raise exception 'CONDOLENCE_MEMORIAL_NOT_PUBLIC';
  end if;
  if not exists(select 1 from public.memorial_publications p where p.memorial_id=v_memorial.id
    and p.owner_id=v_memorial.user_id and p.revoked_at is null and p.show_condolences=true
    and p.condolences_consent_at is not null) then
    raise exception 'CONDOLENCE_SUBMISSIONS_DISABLED';
  end if;
  select count(*) into v_recent from public.condolence_events where memorial_id=v_memorial.id
    and event_type='submitted' and created_at>now()-interval '10 minutes';
  select count(*) into v_hour from public.condolence_events where memorial_id=v_memorial.id
    and event_type='submitted' and created_at>now()-interval '1 hour';
  if v_recent>=5 or v_hour>=20 then raise exception 'CONDOLENCE_RATE_LIMITED'; end if;
  select count(*) into v_pending from public.condolences where memorial_id=v_memorial.id
    and moderation_status='pending';
  if v_pending>=100 then raise exception 'CONDOLENCE_PENDING_LIMIT'; end if;
  insert into public.condolences(memorial_id,author_name,message,is_approved,moderation_status,candle_lit,submission_key)
    values(v_memorial.id,btrim(p_author_name),btrim(p_message),false,'pending',coalesce(p_candle_lit,false),p_submission_key)
    returning id into v_id;
  insert into public.condolence_events(condolence_id,memorial_id,event_type)
    values(v_id,v_memorial.id,'submitted');
  if coalesce(p_candle_lit,false) then
    insert into public.condolence_events(condolence_id,memorial_id,event_type)
      values(v_id,v_memorial.id,'candle_requested');
  end if;
  return jsonb_build_object('id',v_id,'status','pending','candle_lit',coalesce(p_candle_lit,false),'duplicate',false);
end;
$$;
revoke all on function public.submit_public_condolence_secure(text,text,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.submit_public_condolence_secure(text,text,text,boolean,uuid) to service_role;
