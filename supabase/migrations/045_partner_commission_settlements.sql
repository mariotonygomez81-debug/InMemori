-- Etapa 4: ledger auditable para liquidaciones B2B registradas por administración.
-- No transfiere fondos: registra una liquidación externa ya realizada y bloquea el doble pago.
create table public.partner_commission_settlements (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  reference text not null check (reference = btrim(reference) and char_length(reference) between 3 and 120),
  notes text check (notes is null or char_length(notes) <= 500),
  total_ars bigint not null check (total_ars > 0),
  item_count integer not null check (item_count between 1 and 200),
  created_at timestamptz not null default now(),
  constraint partner_commission_settlement_partner_reference_uidx unique(partner_id, reference),
  constraint partner_commission_settlement_id_partner_uidx unique(id, partner_id)
);
create index partner_commission_settlements_partner_created_idx
  on public.partner_commission_settlements(partner_id, created_at desc);

create table public.partner_commission_settlement_items (
  id uuid primary key default gen_random_uuid(),
  settlement_id uuid not null,
  partner_id uuid not null references public.profiles(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  order_amount_ars integer not null check (order_amount_ars > 0),
  commission_ars integer not null check (commission_ars > 0),
  commission_rate_snapshot numeric(5,4) not null check (commission_rate_snapshot between 0 and 1),
  provider_payment_id text not null,
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint partner_commission_settlement_item_batch_partner_fk
    foreign key(settlement_id, partner_id)
    references public.partner_commission_settlements(id, partner_id) on delete restrict,
  constraint partner_commission_settlement_order_uidx unique(order_id)
);
create index partner_commission_settlement_items_batch_idx
  on public.partner_commission_settlement_items(settlement_id);
create index partner_commission_settlement_items_partner_idx
  on public.partner_commission_settlement_items(partner_id, created_at desc);

alter table public.partner_commission_settlements enable row level security;
alter table public.partner_commission_settlement_items enable row level security;
revoke all on public.partner_commission_settlements, public.partner_commission_settlement_items from public, anon, authenticated;
grant select on public.partner_commission_settlements, public.partner_commission_settlement_items to service_role;

create or replace function public.reject_partner_commission_settlement_mutation()
returns trigger language plpgsql set search_path=public as $$
begin
  raise exception 'PARTNER_COMMISSION_SETTLEMENT_IMMUTABLE';
end;
$$;
create trigger partner_commission_settlement_append_only
before update or delete on public.partner_commission_settlements
for each row execute function public.reject_partner_commission_settlement_mutation();
create trigger partner_commission_settlement_item_append_only
before update or delete on public.partner_commission_settlement_items
for each row execute function public.reject_partner_commission_settlement_mutation();
revoke all on function public.reject_partner_commission_settlement_mutation() from public, anon, authenticated;

create or replace function public.admin_record_partner_commission_settlement(
  p_actor_id uuid,
  p_partner_id uuid,
  p_order_ids uuid[],
  p_reference text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  order_row public.orders;
  settlement_id uuid;
  order_count integer := 0;
  total_commission bigint := 0;
  normalized_reference text;
  normalized_notes text;
begin
  normalized_reference := btrim(coalesce(p_reference, ''));
  normalized_notes := nullif(btrim(coalesce(p_notes, '')), '');

  if p_actor_id is null or p_partner_id is null
     or normalized_reference !~ '^.{3,120}$'
     or (normalized_notes is not null and char_length(normalized_notes) > 500)
     or p_order_ids is null
     or cardinality(p_order_ids) < 1 or cardinality(p_order_ids) > 200
     or array_position(p_order_ids, null) is not null
     or (select count(distinct id) from unnest(p_order_ids) as ids(id)) <> cardinality(p_order_ids) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_INPUT_INVALID';
  end if;

  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level in ('admin','superadmin')
      and ((g.access_level='admin' and g.scope='operations')
        or (g.access_level='superadmin' and g.scope='global'))
  ) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_ACTOR_FORBIDDEN';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id=p_partner_id and p.role='partner'
      and p.partner_code is not null and btrim(p.partner_code)<>''
  ) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_PARTNER_INVALID';
  end if;

  -- Lock in deterministic order; all validation and recording occur in one transaction.
  for order_row in
    select o.* from public.orders o
    where o.id = any(p_order_ids)
    order by o.id
    for update of o
  loop
    order_count := order_count + 1;
    if order_row.partner_id is distinct from p_partner_id then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_PARTNER_MISMATCH';
    end if;
    if order_row.status not in ('paid','queued_render','ready_to_print','printed','shipped')
       or order_row.paid_at is null
       or order_row.mp_payment_id is null
       or order_row.mp_provider_status is distinct from 'approved' then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_PAYMENT_NOT_VERIFIED';
    end if;
    if order_row.commission_ars <= 0
       or order_row.commission_rate_snapshot is null
       or order_row.commission_rate_snapshot not between 0 and 1 then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_NO_COMMISSION';
    end if;
    if exists (
      select 1 from public.partner_commission_settlement_items i
      where i.order_id=order_row.id
    ) then
      raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_ALREADY_SETTLED';
    end if;
    total_commission := total_commission + order_row.commission_ars;
  end loop;

  if order_count <> cardinality(p_order_ids) then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_ORDER_NOT_FOUND';
  end if;
  if total_commission <= 0 then
    raise exception 'PARTNER_COMMISSION_SETTLEMENT_TOTAL_INVALID';
  end if;

  insert into public.partner_commission_settlements(
    partner_id,created_by,reference,notes,total_ars,item_count
  ) values (
    p_partner_id,p_actor_id,normalized_reference,normalized_notes,total_commission,order_count
  ) returning id into settlement_id;

  insert into public.partner_commission_settlement_items(
    settlement_id,partner_id,order_id,order_amount_ars,commission_ars,
    commission_rate_snapshot,provider_payment_id,paid_at
  )
  select settlement_id,o.partner_id,o.id,o.amount_ars,o.commission_ars,
         o.commission_rate_snapshot,o.mp_payment_id,o.paid_at
  from public.orders o
  where o.id=any(p_order_ids)
  order by o.id;

  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(
    p_actor_id,'partner.commission.settlement_recorded','platform',settlement_id,
    jsonb_build_object(
      'partner_id',p_partner_id,'item_count',order_count,
      'total_ars',total_commission,'reference',normalized_reference
    )
  );

  return jsonb_build_object(
    'settlement_id',settlement_id,'partner_id',p_partner_id,
    'item_count',order_count,'total_ars',total_commission,
    'reference',normalized_reference
  );
end;
$$;
revoke all on function public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text) from public, anon, authenticated;
grant execute on function public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text) to service_role;


create or replace function public.get_partner_commission_summary(p_partner_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  accrued bigint;
  settled bigint;
  paid_sales bigint;
  paid_orders bigint;
begin
  if p_partner_id is null or not exists (
    select 1 from public.profiles p
    where p.id=p_partner_id and p.role='partner'
  ) then
    raise exception 'PARTNER_COMMISSION_SUMMARY_PARTNER_INVALID';
  end if;

  select count(*),coalesce(sum(o.amount_ars),0),coalesce(sum(o.commission_ars),0)
    into paid_orders,paid_sales,accrued
  from public.orders o
  where o.partner_id=p_partner_id
    and o.status in ('paid','queued_render','ready_to_print','printed','shipped')
    and o.paid_at is not null and o.mp_payment_id is not null
    and o.mp_provider_status='approved';

  select coalesce(sum(s.total_ars),0) into settled
  from public.partner_commission_settlements s
  where s.partner_id=p_partner_id;

  return jsonb_build_object(
    'paid_order_count',paid_orders,
    'paid_sales_ars',paid_sales,
    'accrued_commission_ars',accrued,
    'settled_commission_ars',settled,
    'pending_commission_ars',greatest(accrued-settled,0)
  );
end;
$$;
revoke all on function public.get_partner_commission_summary(uuid) from public, anon, authenticated;
grant execute on function public.get_partner_commission_summary(uuid) to service_role;
