-- Hito 193: audited lifecycle management for commercial partner relationships.
-- Partner status is a business relationship, never an account or authorization role.

create or replace function public.admin_manage_partner_account(
  p_actor_id uuid,p_partner_id uuid,p_partner_code text,p_commission_rate numeric,p_active boolean
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_profile_role text;
  v_existing public.partner_accounts;
  v_has_existing boolean := false;
  v_created boolean := false;
  v_action text;
  v_code text;
begin
  v_code := upper(btrim(coalesce(p_partner_code,'')));
  if p_actor_id is null or p_partner_id is null
     or v_code !~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'
     or p_commission_rate is null or p_commission_rate < 0 or p_commission_rate > 1
     or p_active is null then
    raise exception 'PARTNER_ACCOUNT_INPUT_INVALID';
  end if;
  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope='global'
  ) then raise exception 'PARTNER_ACCOUNT_ACTOR_FORBIDDEN'; end if;

  select p.role into v_profile_role from public.profiles p where p.id=p_partner_id for update;
  if not found then raise exception 'PARTNER_ACCOUNT_TARGET_NOT_FOUND'; end if;
  if v_profile_role <> 'user' then raise exception 'PARTNER_ACCOUNT_TARGET_NOT_USER'; end if;

  select * into v_existing from public.partner_accounts where user_id=p_partner_id for update;
  v_has_existing := found;
  if v_has_existing then
    if v_existing.partner_code=v_code and v_existing.commission_rate=p_commission_rate and v_existing.active=p_active then
      return jsonb_build_object('partner_id',p_partner_id,'partner_code',v_existing.partner_code,
        'commission_rate',v_existing.commission_rate,'active',v_existing.active,'created',false,'changed',false);
    end if;
    v_action := case
      when v_existing.active is distinct from p_active and p_active then 'partner.account.activated'
      when v_existing.active is distinct from p_active and not p_active then 'partner.account.suspended'
      else 'partner.account.updated' end;
    update public.partner_accounts
    set partner_code=v_code,commission_rate=p_commission_rate,active=p_active,updated_at=clock_timestamp()
    where user_id=p_partner_id;
  else
    insert into public.partner_accounts(user_id,partner_code,commission_rate,active)
    values(p_partner_id,v_code,p_commission_rate,p_active);
    v_created := true;
    v_action := case when p_active then 'partner.account.created' else 'partner.account.created_suspended' end;
  end if;

  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,v_action,'platform',p_partner_id,jsonb_build_object(
    'partner_code',v_code,'commission_rate',p_commission_rate,'active',p_active,'relationship_only',true
  ));
  return jsonb_build_object('partner_id',p_partner_id,'partner_code',v_code,
    'commission_rate',p_commission_rate,'active',p_active,'created',v_created,'changed',true);
exception when unique_violation then
  raise exception 'PARTNER_ACCOUNT_CODE_IN_USE';
end;
$$;
revoke all on function public.admin_manage_partner_account(uuid,uuid,text,numeric,boolean) from public,anon,authenticated;
grant execute on function public.admin_manage_partner_account(uuid,uuid,text,numeric,boolean) to service_role;

-- Suspended partners remain visible to administrators so accrued commissions can still be reconciled.
create or replace function public.admin_list_partner_commission_dashboard(
  p_actor_id uuid,p_partner_offset integer default 0,p_order_offset integer default 0,
  p_settlement_offset integer default 0,p_partner_id uuid default null
) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare
  v_partner_id uuid;
  v_partner_count integer := 0;
  v_order_count integer := 0;
  v_settlement_count integer := 0;
  v_partners jsonb := '[]'::jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_settlements jsonb := '[]'::jsonb;
begin
  if p_actor_id is null or p_partner_offset is null or p_partner_offset < 0 or p_partner_offset > 100000
     or p_order_offset is null or p_order_offset < 0 or p_order_offset > 100000
     or p_settlement_offset is null or p_settlement_offset < 0 or p_settlement_offset > 100000 then
    raise exception 'PARTNER_COMMISSION_DASHBOARD_INPUT_INVALID';
  end if;
  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then raise exception 'PARTNER_COMMISSION_DASHBOARD_ACTOR_FORBIDDEN'; end if;

  if p_partner_id is not null and not exists (
    select 1 from public.partner_accounts pa where pa.user_id=p_partner_id
  ) then raise exception 'PARTNER_COMMISSION_DASHBOARD_PARTNER_INVALID'; end if;

  select coalesce(p_partner_id,(select pa.user_id from public.partner_accounts pa
    order by pa.partner_code,pa.user_id limit 1)) into v_partner_id;

  with page as (
    select pa.user_id,pa.partner_code,pa.active,pr.full_name,pr.email
    from public.partner_accounts pa left join public.profiles pr on pr.id=pa.user_id
    order by pa.partner_code,pa.user_id offset p_partner_offset limit 51
  ), numbered as (
    select page.*,row_number() over(order by partner_code,user_id) as row_number from page
  )
  select count(*),coalesce(jsonb_agg(jsonb_build_object(
    'id',user_id,'partner_code',partner_code,'active',active,'full_name',full_name,'email',email
  ) order by partner_code,user_id) filter(where row_number<=50),'[]'::jsonb)
  into v_partner_count,v_partners from numbered;

  if v_partner_id is not null then
    with page as (
      select o.id,o.partner_id,o.amount_ars,o.commission_ars,o.paid_at,o.created_at,
        pl.name as plan_name,pl.slug as plan_slug
      from public.orders o left join public.plans pl on pl.id=o.plan_id
      where o.partner_id=v_partner_id
        and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null and o.mp_payment_id is not null
        and o.mp_provider_status='approved' and o.commission_ars>0
        and o.commission_rate_snapshot is not null
        and not exists(select 1 from public.partner_commission_settlement_items i where i.order_id=o.id)
      order by o.paid_at asc,o.id asc offset p_order_offset limit 51
    ), numbered as (
      select page.*,row_number() over(order by paid_at,id) as row_number from page
    )
    select count(*),coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'partner_id',partner_id,'amount_ars',amount_ars,'commission_ars',commission_ars,
      'paid_at',paid_at,'created_at',created_at,
      'plans',case when plan_name is null and plan_slug is null then null
        else jsonb_build_object('name',plan_name,'slug',plan_slug) end
    ) order by paid_at,id) filter(where row_number<=50),'[]'::jsonb)
    into v_order_count,v_orders from numbered;
  end if;

  with page as (
    select s.id,s.partner_id,s.reference,s.total_ars,s.item_count,s.created_at,
      coalesce(nullif(btrim(pr.full_name),''),nullif(btrim(pr.email),''),'Aliado') as partner_name
    from public.partner_commission_settlements s left join public.profiles pr on pr.id=s.partner_id
    order by s.created_at desc,s.id desc offset p_settlement_offset limit 51
  ), numbered as (
    select page.*,row_number() over(order by created_at desc,id desc) as row_number from page
  )
  select count(*),coalesce(jsonb_agg(jsonb_build_object(
    'id',id,'partner_id',partner_id,'partner_name',partner_name,'reference',reference,
    'total_ars',total_ars,'item_count',item_count,'created_at',created_at
  ) order by created_at desc,id desc) filter(where row_number<=50),'[]'::jsonb)
  into v_settlement_count,v_settlements from numbered;

  return jsonb_build_object(
    'selectedPartnerId',v_partner_id,
    'partners',jsonb_build_object('items',v_partners,'nextOffset',p_partner_offset+least(v_partner_count,50),'hasMore',v_partner_count>50),
    'eligibleOrders',jsonb_build_object('items',v_orders,'nextOffset',p_order_offset+least(v_order_count,50),'hasMore',v_order_count>50),
    'settlements',jsonb_build_object('items',v_settlements,'nextOffset',p_settlement_offset+least(v_settlement_count,50),'hasMore',v_settlement_count>50)
  );
end;
$$;
revoke all on function public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid) to service_role;

-- An inactive commercial relationship blocks partner portal access, not administrative settlement of already earned commissions.
create or replace function public.admin_record_partner_commission_settlement(
  p_actor_id uuid,p_partner_id uuid,p_order_ids uuid[],p_reference text,p_notes text default null
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  order_row public.orders;
  settlement_id uuid;
  order_count integer := 0;
  total_commission bigint := 0;
  normalized_reference text;
  normalized_notes text;
begin
  normalized_reference := btrim(coalesce(p_reference,''));
  normalized_notes := nullif(btrim(coalesce(p_notes,'')),'');
  if p_actor_id is null or p_partner_id is null
     or normalized_reference !~ '^.{3,120}$'
     or (normalized_notes is not null and char_length(normalized_notes)>500)
     or p_order_ids is null or cardinality(p_order_ids)<1 or cardinality(p_order_ids)>200
     or array_position(p_order_ids,null) is not null
     or (select count(distinct id) from unnest(p_order_ids) as ids(id)) <> cardinality(p_order_ids) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_INPUT_INVALID';
  end if;
  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then raise exception 'PARTNER_COMMISSION_SETTLEMENT_ACTOR_FORBIDDEN'; end if;
  if not exists(select 1 from public.partner_accounts pa where pa.user_id=p_partner_id) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_PARTNER_INVALID';
  end if;

  for order_row in
    select o.* from public.orders o where o.id=any(p_order_ids) order by o.id for update of o
  loop
    order_count := order_count + 1;
    if order_row.partner_id is distinct from p_partner_id then raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_PARTNER_MISMATCH'; end if;
    if order_row.status not in ('paid','queued_render','ready_to_print','printed','shipped')
       or order_row.paid_at is null or order_row.mp_payment_id is null
       or order_row.mp_provider_status is distinct from 'approved' then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_PAYMENT_NOT_VERIFIED';
    end if;
    if order_row.commission_ars<=0 or order_row.commission_rate_snapshot is null
       or order_row.commission_rate_snapshot not between 0 and 1 then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_NO_COMMISSION';
    end if;
    if exists(select 1 from public.partner_commission_settlement_items i where i.order_id=order_row.id) then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_ALREADY_SETTLED';
    end if;
    total_commission := total_commission + order_row.commission_ars;
  end loop;
  if order_count <> cardinality(p_order_ids) then raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_NOT_FOUND'; end if;
  if total_commission<=0 then raise exception 'PARTNER_COMMISSION_SETTLEMENT_TOTAL_INVALID'; end if;

  insert into public.partner_commission_settlements(partner_id,created_by,reference,notes,total_ars,item_count)
  values(p_partner_id,p_actor_id,normalized_reference,normalized_notes,total_commission,order_count)
  returning id into settlement_id;
  insert into public.partner_commission_settlement_items(
    settlement_id,partner_id,order_id,order_amount_ars,commission_ars,
    commission_rate_snapshot,provider_payment_id,paid_at
  )
  select settlement_id,o.partner_id,o.id,o.amount_ars,o.commission_ars,
    o.commission_rate_snapshot,o.mp_payment_id,o.paid_at
  from public.orders o where o.id=any(p_order_ids) order by o.id;

  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'partner.commission.settlement_recorded','platform',settlement_id,
    jsonb_build_object('partner_id',p_partner_id,'item_count',order_count,
      'total_ars',total_commission,'reference',normalized_reference));
  return jsonb_build_object('settlement_id',settlement_id,'partner_id',p_partner_id,
    'item_count',order_count,'total_ars',total_commission,'reference',normalized_reference);
end;
$$;
revoke all on function public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text) from public,anon,authenticated;
grant execute on function public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text) to service_role;
