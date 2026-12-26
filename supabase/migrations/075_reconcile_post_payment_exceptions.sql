-- Hito 201: reconcile post-approval refunds and chargebacks without rewriting fulfillment or settled ledgers.
begin;

alter table public.payment_webhook_events
  drop constraint if exists payment_webhook_events_processing_result_check;

alter table public.payment_webhook_events
  add constraint payment_webhook_events_processing_result_check
  check (processing_result in (
    'received','ignored','paid','duplicate',
    'refunded','partially_refunded','charged_back'
  ));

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
  exception_result text;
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

  if order_row.status in ('paid','queued_render','ready_to_print','printed','shipped') then
    if order_row.mp_payment_id is distinct from p_provider_payment_id then
      raise exception 'ORDER_ALREADY_PAID_WITH_DIFFERENT_PAYMENT';
    end if;

    exception_result := case p_provider_status
      when 'refunded' then 'refunded'
      when 'partially_refunded' then 'partially_refunded'
      when 'charged_back' then 'charged_back'
      else 'duplicate'
    end;

    insert into public.payment_webhook_events(
      provider_event_id,provider_payment_id,order_id,provider_status,payload_sha256,processed_at,processing_result
    ) values (
      p_provider_event_id,p_provider_payment_id,p_order_id,p_provider_status,p_payload_sha256,now(),exception_result
    ) on conflict(provider,provider_event_id) do nothing
    returning * into event_row;

    if not found then
      return jsonb_build_object('result','duplicate','order_id',p_order_id,'status',order_row.status);
    end if;

    if exception_result in ('refunded','partially_refunded','charged_back') then
      update public.orders
      set mp_provider_status=p_provider_status
      where id=p_order_id
        and case mp_provider_status
          when 'partially_refunded' then 1
          when 'refunded' then 2
          when 'charged_back' then 3
          else 0
        end <= case p_provider_status
          when 'partially_refunded' then 1
          when 'refunded' then 2
          when 'charged_back' then 3
          else 0
        end;
      select * into order_row from public.orders where id=p_order_id;
      return jsonb_build_object(
        'result','payment_exception','order_id',p_order_id,
        'status',order_row.status,'provider_status',order_row.mp_provider_status,
        'requires_manual_review',true
      );
    end if;

    return jsonb_build_object('result','duplicate','order_id',p_order_id,'status',order_row.status);
  end if;

  if order_row.status <> 'pending_payment' then
    raise exception 'ORDER_NOT_PAYABLE';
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

comment on function public.apply_verified_mercadopago_payment(text,text,uuid,text,integer,text,text) is
  'Applies provider-verified payment states. Post-approval refunds/chargebacks are journaled and flagged for manual review; fulfillment and historical commission snapshots are never reversed automatically.';

commit;
