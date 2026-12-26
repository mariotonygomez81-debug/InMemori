-- Hito 199: allow the authenticated owner to generate their own paid QR plate.
-- The server endpoint still authenticates the session and scopes the memorial to auth.uid().
-- The database trigger independently enforces owner/order binding, verified payment and plan entitlement.
-- Versioned for review and disposable CI only; do not apply to remote Supabase from this change.

create or replace function public.enforce_paid_qr_plate_authorization()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  memorial_owner uuid;
  memorial_order uuid;
  order_owner uuid;
  order_status text;
  order_amount integer;
  order_paid_at timestamptz;
  order_payment_id text;
  provider_status text;
  plan_price integer;
  plan_plaques integer;
begin
  select user_id,order_id into memorial_owner,memorial_order
  from public.memorials where id=new.memorial_id;
  if not found or memorial_order is distinct from new.order_id then
    raise exception 'QR_PLATE_MEMORIAL_ORDER_MISMATCH';
  end if;

  -- A non-owner actor must have a current administrative grant. Owners may
  -- generate only for their own memorial; payment and entitlement checks below
  -- apply equally to both paths.
  if new.generated_by is distinct from memorial_owner and not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=new.generated_by and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then
    raise exception 'QR_PLATE_ADMIN_ACCESS_REQUIRED';
  end if;

  select o.user_id,o.status,o.amount_ars,o.paid_at,o.mp_payment_id,o.mp_provider_status,
         p.price_ars,p.plaques_count
    into order_owner,order_status,order_amount,order_paid_at,order_payment_id,
         provider_status,plan_price,plan_plaques
  from public.orders o join public.plans p on p.id=o.plan_id
  where o.id=new.order_id;
  if not found or order_owner is distinct from memorial_owner then
    raise exception 'QR_PLATE_ORDER_OWNER_MISMATCH';
  end if;
  if order_status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or order_paid_at is null or order_payment_id is null
     or provider_status is distinct from 'approved' then
    raise exception 'QR_PLATE_PAYMENT_NOT_VERIFIED';
  end if;
  if order_amount is distinct from plan_price or plan_plaques is null or plan_plaques < 1 then
    raise exception 'QR_PLATE_PLAN_NOT_ENTITLED';
  end if;
  new.updated_at=now();
  return new;
end $$;
