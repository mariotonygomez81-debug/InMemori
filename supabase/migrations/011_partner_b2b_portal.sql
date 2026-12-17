-- Hito 023: pedidos de mostrador sin identidades Auth ficticias.
-- Las órdenes financieras siguen requiriendo un comprador autenticado (migración 001).
create table public.partner_counter_intakes (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete restrict,
  plan_id uuid not null references public.plans(id) on delete restrict,
  amount_ars integer not null check (amount_ars > 0),
  customer_name text,
  customer_contact text,
  customer_note text,
  contact_consent boolean not null default false,
  status text not null default 'awaiting_customer_checkout'
    check (status in ('awaiting_customer_checkout','converted','cancelled')),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  converted_order_id uuid references public.orders(id) on delete set null,
  constraint counter_intake_customer_reference check (
    (customer_name is not null and char_length(trim(customer_name)) between 2 and 100)
    or (customer_contact is not null and char_length(trim(customer_contact)) between 5 and 160 and contact_consent)
  ),
  constraint counter_intake_contact_length check (
    customer_contact is null or char_length(customer_contact) between 5 and 160
  ),
  constraint counter_intake_name_length check (
    customer_name is null or char_length(customer_name) between 2 and 100
  ),
  unique(partner_id,idempotency_key)
);
create index partner_counter_intakes_partner_created_idx
  on public.partner_counter_intakes(partner_id,created_at desc);
create index partner_counter_intakes_status_idx
  on public.partner_counter_intakes(partner_id,status,created_at desc);

alter table public.partner_counter_intakes enable row level security;
revoke all on public.partner_counter_intakes from anon, authenticated;
grant select on public.partner_counter_intakes to authenticated;
grant select,insert,update,delete on public.partner_counter_intakes to service_role;

create policy partner_counter_intakes_read_own on public.partner_counter_intakes
  for select to authenticated
  using (partner_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id=auth.uid() and p.role='partner'
  ));

-- Nunca permitir que un aliado edite importes, plan, partner, estado ni conversión.
create or replace function public.guard_partner_counter_intake_financial_fields()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.partner_id is distinct from old.partner_id
    or new.plan_id is distinct from old.plan_id
    or new.amount_ars is distinct from old.amount_ars
    or new.status is distinct from old.status
    or new.converted_order_id is distinct from old.converted_order_id
    or new.idempotency_key is distinct from old.idempotency_key then
    raise exception 'COUNTER_INTAKE_FINANCIAL_FIELDS_IMMUTABLE';
  end if;
  return new;
end;
$$;
create trigger partner_counter_intakes_financial_guard
before update on public.partner_counter_intakes
for each row execute function public.guard_partner_counter_intake_financial_fields();
