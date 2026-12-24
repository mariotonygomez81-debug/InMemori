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


-- Serialize checkout association with reversible draft archiving. Both paths lock
-- the same memorial row: whichever transaction wins determines the valid state.
create or replace function public.guard_order_memorial_private_draft()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_memorial public.memorials%rowtype;
begin
  if new.memorial_id is null then return new; end if;

  select * into v_memorial
  from public.memorials
  where id=new.memorial_id
    and user_id=new.user_id
  for update;

  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if v_memorial.is_preview_draft is distinct from true
     or v_memorial.is_public is distinct from false
     or v_memorial.archived_at is not null then
    raise exception 'MEMORIAL_NOT_PRIVATE_DRAFT';
  end if;
  if v_memorial.order_id is not null and v_memorial.order_id is distinct from new.id then
    raise exception 'MEMORIAL_ALREADY_LINKED';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_order_memorial_private_draft() from public,anon,authenticated;
drop trigger if exists orders_guard_memorial_private_draft on public.orders;
create trigger orders_guard_memorial_private_draft
before insert or update of memorial_id, user_id on public.orders
for each row execute function public.guard_order_memorial_private_draft();

-- The archive RPC locks the same memorial row before checking orders. This
-- closes the check-then-act race between checkout and archive requests.
create or replace function public.archive_free_memorial_draft(p_memorial_id uuid, p_owner_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  m public.memorials;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;

  select * into m
  from public.memorials
  where id=p_memorial_id and user_id=p_owner_id
  for update;

  if not found then raise exception 'MEMORIAL_NOT_OWNED'; end if;
  if m.is_preview_draft is distinct from true
     or m.is_public is distinct from false
     or m.order_id is not null then
    raise exception 'DRAFT_NOT_ARCHIVABLE';
  end if;
  if m.archived_at is not null then
    return jsonb_build_object('archived',true,'alreadyArchived',true);
  end if;
  if exists (
    select 1 from public.orders
    where memorial_id=p_memorial_id and user_id=p_owner_id
  ) then
    raise exception 'DRAFT_CHECKOUT_IN_PROGRESS';
  end if;

  update public.memorials
  set archived_at=now()
  where id=p_memorial_id and user_id=p_owner_id;

  return jsonb_build_object('archived',true,'alreadyArchived',false);
end;
$$;

revoke all on function public.archive_free_memorial_draft(uuid,uuid) from public,anon,authenticated;
grant execute on function public.archive_free_memorial_draft(uuid,uuid) to service_role;

commit;
