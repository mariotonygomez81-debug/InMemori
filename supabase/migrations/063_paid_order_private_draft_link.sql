-- Hito 158: preserve the private draft across checkout and link it only after verified payment.
begin;

alter table public.orders
  add column memorial_id uuid references public.memorials(id) on delete set null;

create unique index orders_memorial_id_unique
  on public.orders(memorial_id)
  where memorial_id is not null;

create or replace function public.link_paid_order_memorial(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path=public
as $$
declare
  v_order public.orders%rowtype;
  v_memorial public.memorials%rowtype;
begin
  if p_order_id is null then raise exception 'ORDER_ID_REQUIRED'; end if;

  select * into v_order
  from public.orders
  where id=p_order_id
  for update;

  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.memorial_id is null then return true; end if;
  if v_order.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or v_order.paid_at is null
     or v_order.mp_payment_id is null
     or v_order.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;

  select * into v_memorial
  from public.memorials
  where id=v_order.memorial_id
    and user_id=v_order.user_id
  for update;

  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if v_memorial.is_preview_draft is distinct from true
     or v_memorial.is_public is distinct from false
     or v_memorial.archived_at is not null then
    raise exception 'MEMORIAL_NOT_PRIVATE_DRAFT';
  end if;
  if v_memorial.order_id is not null and v_memorial.order_id <> v_order.id then
    raise exception 'MEMORIAL_ALREADY_LINKED';
  end if;

  update public.memorials
  set order_id=v_order.id
  where id=v_memorial.id
    and user_id=v_order.user_id
    and (order_id is null or order_id=v_order.id)
    and is_preview_draft=true
    and is_public=false
    and archived_at is null;

  if not found then raise exception 'MEMORIAL_LINK_CONFLICT'; end if;
  return true;
end;
$$;

revoke all on function public.link_paid_order_memorial(uuid) from public,anon,authenticated;
grant execute on function public.link_paid_order_memorial(uuid) to service_role;

comment on column public.orders.memorial_id is
  'Optional private draft selected by the owner during checkout; linked to memorial.order_id only after provider-verified payment.';
comment on function public.link_paid_order_memorial(uuid) is
  'Links the checkout draft to its order only after verified Mercado Pago approval; service-role webhook only.';

commit;
