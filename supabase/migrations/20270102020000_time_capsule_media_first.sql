-- Hito 368: allow capsules whose content is entirely multimedia.
-- Versioned for review and CI. Do not apply to remote Supabase without explicit authorization.
begin;

create or replace function public.create_time_capsule_secure(
  p_memorial_id uuid,p_owner_id uuid,p_title text,p_message text,p_unlock_date timestamptz
) returns jsonb language plpgsql security definer set search_path=public as $capsule$
declare
  v_memorial public.memorials%rowtype;
  v_order public.orders%rowtype;
  v_plan public.plans%rowtype;
  v_capsule public.time_capsules%rowtype;
  v_count integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 100
    or char_length(btrim(coalesce(p_message,''))) > 5000 then
    raise exception 'TIME_CAPSULE_CONTENT_INVALID';
  end if;
  if p_unlock_date is null or p_unlock_date < now()+interval '1 hour'
    or p_unlock_date > now()+interval '36525 days' then
    raise exception 'TIME_CAPSULE_UNLOCK_DATE_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_memorial_id::text,0));
  select * into v_memorial from public.memorials where id=p_memorial_id and user_id=p_owner_id for update;
  if not found or v_memorial.order_id is null then raise exception 'TIME_CAPSULE_NOT_OWNED_OR_PAID'; end if;
  select * into v_order from public.orders where id=v_memorial.order_id and user_id=p_owner_id;
  if not found or v_order.status not in ('paid','queued_render','ready_to_print','printed','shipped')
    or v_order.paid_at is null or v_order.mp_payment_id is null or v_order.mp_provider_status<>'approved' then
    raise exception 'TIME_CAPSULE_PAYMENT_NOT_APPROVED';
  end if;
  select * into v_plan from public.plans where id=v_order.plan_id;
  if not found or v_plan.slug<>'legado' or coalesce((v_plan.features->>'time_capsule')::boolean,false)=false
    or v_order.amount_ars<>v_plan.price_ars then raise exception 'TIME_CAPSULE_PLAN_NOT_ELIGIBLE'; end if;
  select count(*) into v_count from public.time_capsules where memorial_id=p_memorial_id and owner_id=p_owner_id;
  if v_count>=10 then raise exception 'TIME_CAPSULE_LIMIT_REACHED'; end if;
  insert into public.time_capsules(memorial_id,owner_id,title,message,unlock_date,release_status,public_release_enabled)
  values(p_memorial_id,p_owner_id,btrim(p_title),coalesce(btrim(p_message),''),p_unlock_date,'locked',false)
  returning * into v_capsule;
  insert into public.time_capsule_events(capsule_id,memorial_id,owner_id,event_type)
  values(v_capsule.id,p_memorial_id,p_owner_id,'created');
  return to_jsonb(v_capsule);
end;
$capsule$;

revoke all on function public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz) to service_role;

comment on function public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz) is
  'Creates a private scheduled capsule; message may be empty when multimedia attachments provide the content.';

commit;
