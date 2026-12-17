-- Secure Mercado Pago checkout, idempotency and verified payment event journal.
-- Apply after 009. This migration is versioned only; do not apply to remote Supabase automatically.

alter table public.orders
  add column if not exists checkout_idempotency_key text,
  add column if not exists commission_rate_snapshot numeric(5,4),
  add column if not exists mp_init_point text,
  add column if not exists mp_provider_status text,
  add column if not exists paid_at timestamptz;

alter table public.orders
  add constraint orders_checkout_idempotency_key_length
  check (checkout_idempotency_key is null or char_length(checkout_idempotency_key) between 16 and 128);
alter table public.orders
  add constraint orders_commission_rate_snapshot_range
  check (commission_rate_snapshot is null or commission_rate_snapshot between 0 and 1);

create unique index if not exists orders_user_checkout_idempotency_uidx
  on public.orders(user_id, checkout_idempotency_key)
  where checkout_idempotency_key is not null;
create unique index if not exists orders_mp_preference_uidx
  on public.orders(mp_preference_id) where mp_preference_id is not null;
create unique index if not exists orders_mp_payment_uidx
  on public.orders(mp_payment_id) where mp_payment_id is not null;

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'mercadopago' check (provider = 'mercadopago'),
  provider_event_id text not null,
  provider_payment_id text not null,
  order_id uuid not null references public.orders(id) on delete restrict,
  provider_status text not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_result text not null default 'received'
    check (processing_result in ('received','ignored','paid','duplicate')),
  unique(provider, provider_event_id)
);
create index payment_webhook_events_order_idx
  on public.payment_webhook_events(order_id, received_at desc);

alter table public.payment_webhook_events enable row level security;
revoke all on public.payment_webhook_events from anon, authenticated;
grant select, insert, update, delete on public.payment_webhook_events to service_role;

create or replace function public.enforce_order_status_transition()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.status = old.status then return new; end if;
  if not (
    (old.status = 'draft' and new.status = 'pending_payment') or
    (old.status = 'pending_payment' and new.status = 'paid') or
    (old.status = 'paid' and new.status = 'queued_render') or
    (old.status = 'queued_render' and new.status = 'ready_to_print') or
    (old.status = 'ready_to_print' and new.status = 'printed') or
    (old.status = 'printed' and new.status = 'shipped')
  ) then
    raise exception 'INVALID_ORDER_STATUS_TRANSITION: % -> %', old.status, new.status;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_transition_guard on public.orders;
create trigger orders_status_transition_guard
before update of status on public.orders
for each row execute function public.enforce_order_status_transition();

create or replace function public.apply_verified_mercadopago_payment(
  p_provider_event_id text,
  p_provider_payment_id text,
  p_order_id uuid,
  p_provider_status text,
  p_amount_ars integer,
  p_currency text,
  p_payload_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  order_row public.orders;
  event_row public.payment_webhook_events;
  calculated_commission integer := 0;
begin
  if p_provider_event_id is null or char_length(p_provider_event_id) not between 1 and 200
     or p_provider_payment_id is null or char_length(p_provider_payment_id) not between 1 and 100
     or p_provider_status is null
     or p_provider_status not in ('approved','pending','in_process','authorized','rejected','cancelled','in_mediation','refunded','partially_refunded','charged_back')
     or p_amount_ars is null or p_amount_ars < 0
     or p_currency is distinct from 'ARS'
     or p_payload_sha256 is null or p_payload_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_VERIFIED_PAYMENT_INPUT';
  end if;

  select * into order_row from public.orders where id=p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  if order_row.amount_ars <> p_amount_ars then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
  if order_row.status not in ('pending_payment','paid') then
    raise exception 'ORDER_NOT_PAYABLE';
  end if;

  if order_row.status = 'paid' then
    if order_row.mp_payment_id = p_provider_payment_id then
      insert into public.payment_webhook_events(
        provider_event_id,provider_payment_id,order_id,provider_status,payload_sha256,processed_at,processing_result
      ) values (
        p_provider_event_id,p_provider_payment_id,p_order_id,p_provider_status,p_payload_sha256,now(),'duplicate'
      ) on conflict(provider,provider_event_id) do nothing;
      return jsonb_build_object('result','duplicate','order_id',p_order_id,'status','paid');
    end if;
    raise exception 'ORDER_ALREADY_PAID_WITH_DIFFERENT_PAYMENT';
  end if;

  insert into public.payment_webhook_events(
    provider_event_id,provider_payment_id,order_id,provider_status,payload_sha256,processed_at,processing_result
  ) values (
    p_provider_event_id,p_provider_payment_id,p_order_id,p_provider_status,p_payload_sha256,now(),
    case when p_provider_status='approved' then 'paid' else 'ignored' end
  ) on conflict(provider,provider_event_id) do nothing
  returning * into event_row;

  if not found then
    return jsonb_build_object('result','duplicate','order_id',p_order_id,'status',order_row.status);
  end if;

  if p_provider_status <> 'approved' then
    update public.orders set mp_provider_status=p_provider_status where id=p_order_id;
    return jsonb_build_object('result','ignored','order_id',p_order_id,'status',order_row.status);
  end if;

  if order_row.mp_payment_id is not null and order_row.mp_payment_id <> p_provider_payment_id then
    raise exception 'ORDER_ALREADY_HAS_DIFFERENT_PAYMENT';
  end if;

  calculated_commission := case
    when order_row.partner_id is not null
      then round(order_row.amount_ars * coalesce(order_row.commission_rate_snapshot,0))::integer
    else 0
  end;

  update public.orders
  set status='paid',
      mp_payment_id=p_provider_payment_id,
      mp_provider_status='approved',
      commission_ars=calculated_commission,
      paid_at=coalesce(paid_at,now())
  where id=p_order_id;

  return jsonb_build_object(
    'result','paid','order_id',p_order_id,'status','paid',
    'commission_ars',calculated_commission
  );
end;
$$;

revoke all on function public.apply_verified_mercadopago_payment(text,text,uuid,text,integer,text,text) from public, anon, authenticated;
grant execute on function public.apply_verified_mercadopago_payment(text,text,uuid,text,integer,text,text) to service_role;
