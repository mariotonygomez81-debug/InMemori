-- Hito 174: complete, server-paginated B2B commission dashboard.
-- Read-only listing; settlement writes remain exclusively in admin_record_partner_commission_settlement.
create or replace function public.admin_list_partner_commission_dashboard(
  p_actor_id uuid,
  p_partner_offset integer default 0,
  p_order_offset integer default 0,
  p_settlement_offset integer default 0,
  p_partner_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_partner_id uuid;
  v_partner_count integer := 0;
  v_order_count integer := 0;
  v_settlement_count integer := 0;
  v_partners jsonb := '[]'::jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_settlements jsonb := '[]'::jsonb;
begin
  if p_actor_id is null
     or p_partner_offset is null or p_partner_offset < 0 or p_partner_offset > 100000
     or p_order_offset is null or p_order_offset < 0 or p_order_offset > 100000
     or p_settlement_offset is null or p_settlement_offset < 0 or p_settlement_offset > 100000 then
    raise exception 'PARTNER_COMMISSION_DASHBOARD_INPUT_INVALID';
  end if;

  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then
    raise exception 'PARTNER_COMMISSION_DASHBOARD_ACTOR_FORBIDDEN';
  end if;

  if p_partner_id is not null and not exists (
    select 1 from public.partner_accounts pa
    where pa.user_id=p_partner_id and pa.active is true
  ) then
    raise exception 'PARTNER_COMMISSION_DASHBOARD_PARTNER_INVALID';
  end if;

  select coalesce(
    p_partner_id,
    (select pa.user_id from public.partner_accounts pa
     where pa.active is true order by pa.partner_code,pa.user_id limit 1)
  ) into v_partner_id;

  with page as (
    select pa.user_id,pa.partner_code,pr.full_name,pr.email
    from public.partner_accounts pa
    left join public.profiles pr on pr.id=pa.user_id
    where pa.active is true
    order by pa.partner_code,pa.user_id
    offset p_partner_offset limit 51
  ), numbered as (
    select page.*,row_number() over(order by partner_code,user_id) as row_number
    from page
  )
  select count(*),
    coalesce(jsonb_agg(jsonb_build_object(
      'id',user_id,'partner_code',partner_code,'full_name',full_name,'email',email
    ) order by partner_code,user_id) filter(where row_number<=50),'[]'::jsonb)
  into v_partner_count,v_partners
  from numbered;

  if v_partner_id is not null then
    with page as (
      select o.id,o.partner_id,o.amount_ars,o.commission_ars,o.paid_at,o.created_at,
             pl.name as plan_name,pl.slug as plan_slug
      from public.orders o
      left join public.plans pl on pl.id=o.plan_id
      where o.partner_id=v_partner_id
        and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
        and o.paid_at is not null
        and o.mp_payment_id is not null
        and o.mp_provider_status='approved'
        and o.commission_ars>0
        and o.commission_rate_snapshot is not null
        and not exists (
          select 1 from public.partner_commission_settlement_items i
          where i.order_id=o.id
        )
      order by o.paid_at asc,o.id asc
      offset p_order_offset limit 51
    ), numbered as (
      select page.*,row_number() over(order by paid_at,id) as row_number
      from page
    )
    select count(*),
      coalesce(jsonb_agg(jsonb_build_object(
        'id',id,'partner_id',partner_id,'amount_ars',amount_ars,
        'commission_ars',commission_ars,'paid_at',paid_at,'created_at',created_at,
        'plans',case when plan_name is null and plan_slug is null then null
          else jsonb_build_object('name',plan_name,'slug',plan_slug) end
      ) order by paid_at,id) filter(where row_number<=50),'[]'::jsonb)
    into v_order_count,v_orders
    from numbered;
  end if;

  with page as (
    select s.id,s.partner_id,s.reference,s.total_ars,s.item_count,s.created_at,
           coalesce(nullif(btrim(pr.full_name),''),nullif(btrim(pr.email),''),'Aliado') as partner_name
    from public.partner_commission_settlements s
    left join public.profiles pr on pr.id=s.partner_id
    order by s.created_at desc,s.id desc
    offset p_settlement_offset limit 51
  ), numbered as (
    select page.*,row_number() over(order by created_at desc,id desc) as row_number
    from page
  )
  select count(*),
    coalesce(jsonb_agg(jsonb_build_object(
      'id',id,'partner_id',partner_id,'partner_name',partner_name,
      'reference',reference,'total_ars',total_ars,'item_count',item_count,'created_at',created_at
    ) order by created_at desc,id desc) filter(where row_number<=50),'[]'::jsonb)
  into v_settlement_count,v_settlements
  from numbered;

  return jsonb_build_object(
    'selectedPartnerId',v_partner_id,
    'partners',jsonb_build_object(
      'items',v_partners,'nextOffset',p_partner_offset+least(v_partner_count,50),
      'hasMore',v_partner_count>50
    ),
    'eligibleOrders',jsonb_build_object(
      'items',v_orders,'nextOffset',p_order_offset+least(v_order_count,50),
      'hasMore',v_order_count>50
    ),
    'settlements',jsonb_build_object(
      'items',v_settlements,'nextOffset',p_settlement_offset+least(v_settlement_count,50),
      'hasMore',v_settlement_count>50
    )
  );
end;
$$;

revoke all on function public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid)
  from public,anon,authenticated;
grant execute on function public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid)
  to service_role;
