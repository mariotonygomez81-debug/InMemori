-- Hito 161: shipment tracking data is recorded atomically with the verified fulfillment transition.
begin;

alter table public.orders
  add column tracking_carrier text,
  add column tracking_url text;

alter table public.orders
  add constraint orders_tracking_carrier_shape
    check (tracking_carrier is null or char_length(btrim(tracking_carrier)) between 2 and 80),
  add constraint orders_tracking_url_https
    check (tracking_url is null or (
      char_length(tracking_url) between 12 and 500
      and tracking_url ~* '^https://[^[:space:]]+$'
    )),
  add constraint orders_tracking_details_complete
    check (
      (tracking_carrier is null and tracking_url is null)
      or (tracking_carrier is not null and tracking_url is not null and tracking_code is not null)
    );

drop function public.admin_advance_order_fulfillment(uuid,uuid,text,text);

create function public.admin_advance_order_fulfillment(
  p_actor_id uuid,
  p_order_id uuid,
  p_next_status text,
  p_tracking_code text default null,
  p_tracking_carrier text default null,
  p_tracking_url text default null
) returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  order_row public.orders;
  tracking_host text;
begin
  if p_actor_id is null or p_order_id is null or p_next_status not in ('printed','shipped') then
    raise exception 'ADMIN_ORDER_ACTION_INVALID';
  end if;
  if not exists(
    select 1 from public.admin_access_grants
    where user_id=p_actor_id and revoked_at is null
      and access_level in ('admin','superadmin')
  ) then
    raise exception 'ADMIN_ACCESS_REQUIRED';
  end if;

  if p_next_status='shipped' and (
    p_tracking_code is null or char_length(btrim(p_tracking_code)) not between 3 and 80
    or p_tracking_carrier is null or char_length(btrim(p_tracking_carrier)) not between 2 and 80
    or p_tracking_url is null or char_length(p_tracking_url) not between 12 and 500
    or p_tracking_url !~* '^https://[^[:space:]]+$'
  ) then
    raise exception 'ADMIN_TRACKING_DETAILS_REQUIRED';
  end if;
  if p_next_status='printed' and (
    p_tracking_code is not null or p_tracking_carrier is not null or p_tracking_url is not null
  ) then
    raise exception 'ADMIN_TRACKING_NOT_ALLOWED';
  end if;

  select * into order_row from public.orders where id=p_order_id for update;
  if not found then raise exception 'ADMIN_ORDER_NOT_FOUND'; end if;
  if order_row.paid_at is null or order_row.mp_payment_id is null
    or order_row.mp_provider_status is distinct from 'approved' then
    raise exception 'ADMIN_ORDER_PAYMENT_NOT_VERIFIED';
  end if;
  if not (
    (order_row.status='ready_to_print' and p_next_status='printed')
    or (order_row.status='printed' and p_next_status='shipped')
  ) then
    raise exception 'ADMIN_ORDER_TRANSITION_INVALID';
  end if;

  tracking_host := case when p_tracking_url is null then null
    else substring(p_tracking_url from '^https://([^/?#]+)') end;

  update public.orders set
    status=p_next_status,
    tracking_code=case when p_next_status='shipped' then btrim(p_tracking_code) else tracking_code end,
    tracking_carrier=case when p_next_status='shipped' then btrim(p_tracking_carrier) else tracking_carrier end,
    tracking_url=case when p_next_status='shipped' then p_tracking_url else tracking_url end
  where id=p_order_id;

  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(p_actor_id,'order.fulfillment.'||p_next_status,'order',p_order_id,
    jsonb_build_object(
      'previous_status',order_row.status,
      'next_status',p_next_status,
      'tracking_suffix',case when p_tracking_code is null then null else right(btrim(p_tracking_code),4) end,
      'tracking_carrier',case when p_tracking_carrier is null then null else btrim(p_tracking_carrier) end,
      'tracking_host',tracking_host
    ));

  return jsonb_build_object('order_id',p_order_id,'status',p_next_status);
end;
$$;

revoke all on function public.admin_advance_order_fulfillment(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.admin_advance_order_fulfillment(uuid,uuid,text,text,text,text) to service_role;

comment on column public.orders.tracking_carrier is
  'Carrier or postal operator entered by platform administration when the verified order is dispatched.';
comment on column public.orders.tracking_url is
  'HTTPS tracking page entered by platform administration; displayed only to the order owner.';

commit;
