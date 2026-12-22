-- Hito 092: edición global y auditada del precio de catálogo para compras futuras.
-- Las órdenes existentes conservan su amount_ars y snapshot comercial.
create or replace function public.admin_update_plan_price(
  p_actor_id uuid,
  p_plan_id uuid,
  p_price_ars integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row public.plans%rowtype;
begin
  if p_actor_id is null or not exists (
    select 1 from public.admin_access_grants
    where user_id = p_actor_id
      and access_level = 'admin'
      and scope = 'global'
      and revoked_at is null
  ) then
    raise exception 'ADMIN_PLAN_PRICE_FORBIDDEN';
  end if;

  if p_plan_id is null or p_price_ars is null
     or p_price_ars < 1 or p_price_ars > 100000000 then
    raise exception 'ADMIN_PLAN_PRICE_INVALID';
  end if;

  select * into plan_row
  from public.plans
  where id = p_plan_id
  for update;

  if not found then
    raise exception 'ADMIN_PLAN_NOT_FOUND';
  end if;

  if plan_row.price_ars = p_price_ars then
    return jsonb_build_object(
      'updated', false,
      'plan_id', plan_row.id,
      'slug', plan_row.slug,
      'price_ars', plan_row.price_ars
    );
  end if;

  update public.plans
  set price_ars = p_price_ars
  where id = plan_row.id;

  insert into public.admin_audit_events(actor_id, action, target_type, target_id, details)
  values (
    p_actor_id,
    'platform.plan_price.updated',
    'platform',
    null,
    jsonb_build_object(
      'plan_id', plan_row.id,
      'plan_slug', plan_row.slug,
      'previous_price_ars', plan_row.price_ars,
      'new_price_ars', p_price_ars,
      'effective_for', 'future_orders_only'
    )
  );

  return jsonb_build_object(
    'updated', true,
    'plan_id', plan_row.id,
    'slug', plan_row.slug,
    'previous_price_ars', plan_row.price_ars,
    'price_ars', p_price_ars
  );
end;
$$;

revoke all on function public.admin_update_plan_price(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.admin_update_plan_price(uuid, uuid, integer) to service_role;
