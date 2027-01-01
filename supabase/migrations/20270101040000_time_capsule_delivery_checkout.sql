-- Hito 348: independent paid checkout and verified payment application.
-- Review/version only. This migration is not applied to remote Supabase.
begin;

create or replace function public.reserve_time_capsule_delivery_purchase(
  p_capsule_id uuid, p_owner_id uuid, p_idempotency_key uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_catalog public.time_capsule_delivery_catalog%rowtype;
  v_capsule public.time_capsules%rowtype;
  v_memorial public.memorials%rowtype;
  v_purchase public.time_capsule_delivery_purchases%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_capsule_id is null or p_owner_id is null or p_idempotency_key is null then raise exception 'TIME_CAPSULE_CHECKOUT_INPUT_INVALID'; end if;
  select * into v_catalog from public.time_capsule_delivery_catalog where id=true and enabled=true for share;
  if not found then raise exception 'TIME_CAPSULE_DELIVERY_NOT_AVAILABLE'; end if;
  select * into v_capsule from public.time_capsules where id=p_capsule_id and owner_id=p_owner_id for update;
  if not found then raise exception 'TIME_CAPSULE_NOT_OWNED'; end if;
  select * into v_memorial from public.memorials where id=v_capsule.memorial_id and user_id=p_owner_id for share;
  if not found then raise exception 'TIME_CAPSULE_MEMORIAL_NOT_OWNED'; end if;

  select * into v_purchase from public.time_capsule_delivery_purchases
    where owner_id=p_owner_id and checkout_idempotency_key=p_idempotency_key for update;
  if found then
    if v_purchase.capsule_id <> p_capsule_id or v_purchase.memorial_id <> v_memorial.id then
      raise exception 'TIME_CAPSULE_IDEMPOTENCY_CONFLICT';
    end if;
    return to_jsonb(v_purchase);
  end if;

  insert into public.time_capsule_delivery_purchases(
    capsule_id,memorial_id,owner_id,amount_ars,retention_days,checkout_idempotency_key
  ) values (
    p_capsule_id,v_memorial.id,p_owner_id,v_catalog.price_ars,v_catalog.retention_days,p_idempotency_key
  ) returning * into v_purchase;
  return to_jsonb(v_purchase);
exception
  when unique_violation then
    select * into v_purchase from public.time_capsule_delivery_purchases
      where owner_id=p_owner_id and checkout_idempotency_key=p_idempotency_key;
    if found and v_purchase.capsule_id=p_capsule_id and v_purchase.memorial_id=v_memorial.id then
      return to_jsonb(v_purchase);
    end if;
    raise exception 'TIME_CAPSULE_IDEMPOTENCY_CONFLICT';
end;
$$;

create or replace function public.apply_verified_time_capsule_delivery_payment(
  p_purchase_id uuid,p_provider_payment_id text,p_provider_status text,
  p_amount_ars integer,p_currency text,p_payload_sha256 text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_purchase public.time_capsule_delivery_purchases%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  if p_provider_payment_id !~ '^[0-9]+$' or p_payload_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'TIME_CAPSULE_PAYMENT_INPUT_INVALID';
  end if;
  if p_currency <> 'ARS' then raise exception 'TIME_CAPSULE_PAYMENT_CURRENCY_MISMATCH'; end if;
  if p_provider_status not in ('approved','pending','in_process','authorized','rejected','cancelled','in_mediation','refunded','partially_refunded','charged_back') then
    raise exception 'TIME_CAPSULE_PAYMENT_STATUS_INVALID';
  end if;
  select * into v_purchase from public.time_capsule_delivery_purchases
    where id=p_purchase_id for update;
  if not found then raise exception 'TIME_CAPSULE_PURCHASE_NOT_FOUND'; end if;
  if p_amount_ars <> v_purchase.amount_ars then raise exception 'TIME_CAPSULE_PAYMENT_AMOUNT_MISMATCH'; end if;
  if v_purchase.status='paid' then
    if v_purchase.mp_payment_id=p_provider_payment_id then
      if p_provider_status in ('refunded','charged_back','partially_refunded') then
        update public.time_capsule_delivery_purchases set
          status='refunded',mp_provider_status=p_provider_status,
          retention_expires_at=pg_catalog.now(),updated_at=pg_catalog.now()
        where id=p_purchase_id returning * into v_purchase;
        update public.time_capsule_delivery_jobs set
          status='cancelled',lease_token=null,lease_until=null,updated_at=pg_catalog.now()
        where purchase_id=p_purchase_id and status in ('pending','processing','failed');
      end if;
      return to_jsonb(v_purchase);
    end if;
    raise exception 'TIME_CAPSULE_PURCHASE_ALREADY_PAID';
  end if;
  if v_purchase.status <> 'pending_payment' then raise exception 'TIME_CAPSULE_PURCHASE_NOT_PAYABLE'; end if;

  update public.time_capsule_delivery_purchases set
    status=case when p_provider_status='approved' then 'paid' else 'pending_payment' end,
    mp_payment_id=p_provider_payment_id,mp_provider_status=p_provider_status,
    paid_at=case when p_provider_status='approved' then pg_catalog.now() else null end,
    retention_expires_at=case when p_provider_status='approved'
      then pg_catalog.now()+retention_days*interval '1 day' else null end,
    updated_at=pg_catalog.now()
  where id=p_purchase_id returning * into v_purchase;
  return to_jsonb(v_purchase);
end;
$$;

revoke all on function public.reserve_time_capsule_delivery_purchase(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.apply_verified_time_capsule_delivery_payment(uuid,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.reserve_time_capsule_delivery_purchase(uuid,uuid,uuid) to service_role;
grant execute on function public.apply_verified_time_capsule_delivery_payment(uuid,text,text,integer,text,text) to service_role;

commit;
