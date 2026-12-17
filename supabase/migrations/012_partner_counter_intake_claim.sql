-- Hito 024: token de reclamación de un solo uso y conversión atómica a orden.
-- Solo se aplica en entornos PostgreSQL efímeros durante CI; no ejecutar en Supabase remoto.
alter table public.partner_counter_intakes
  add column commission_rate_snapshot numeric(5,4),
  add column claim_token_hash text,
  add column claim_token_created_at timestamptz,
  add column claim_token_expires_at timestamptz,
  add column claimed_by uuid references public.profiles(id) on delete restrict,
  add column claimed_at timestamptz;

update public.partner_counter_intakes i
set commission_rate_snapshot = p.commission_rate
from public.profiles p
where p.id = i.partner_id and i.commission_rate_snapshot is null;

alter table public.partner_counter_intakes
  alter column commission_rate_snapshot set not null,
  add constraint partner_intake_commission_rate_range
    check (commission_rate_snapshot between 0 and 1),
  add constraint partner_intake_claim_hash_format
    check (claim_token_hash is null or claim_token_hash ~ '^[0-9a-f]{64}$'),
  add constraint partner_intake_claim_expiry_pair
    check ((claim_token_hash is null and claim_token_expires_at is null)
        or (claim_token_hash is not null and claim_token_expires_at is not null)),
  add constraint partner_intake_claim_pair
    check ((claimed_by is null and claimed_at is null)
        or (claimed_by is not null and claimed_at is not null));

create unique index partner_counter_intakes_claim_token_uidx
  on public.partner_counter_intakes(claim_token_hash)
  where claim_token_hash is not null;

-- Un partner no puede consultar órdenes ajenas directamente: la policy inicial también
-- habilitaba lectura de columnas sensibles del comprador. El portal usa consultas server-side
-- con proyección mínima y filtro partner_id después de validar el perfil.
drop policy if exists orders_read_related on public.orders;
create policy orders_read_related on public.orders
  for select to authenticated
  using (user_id=auth.uid() or public.is_admin());

-- Los clientes aliados no reciben privilegio SELECT sobre hash/fechas/identidad de reclamación.
revoke select on public.partner_counter_intakes from authenticated;
grant select (
  id, partner_id, plan_id, amount_ars, customer_name, customer_note,
  contact_consent, status, idempotency_key, created_at, converted_order_id
) on public.partner_counter_intakes to authenticated;

create or replace function public.guard_partner_counter_intake_financial_fields()
returns trigger language plpgsql set search_path=public as $$
begin
  if new.partner_id is distinct from old.partner_id
    or new.plan_id is distinct from old.plan_id
    or new.amount_ars is distinct from old.amount_ars
    or new.commission_rate_snapshot is distinct from old.commission_rate_snapshot
    or new.idempotency_key is distinct from old.idempotency_key then
    raise exception 'COUNTER_INTAKE_IMMUTABLE_FIELDS';
  end if;
  if (new.status is distinct from old.status
    or new.converted_order_id is distinct from old.converted_order_id
    or new.claimed_by is distinct from old.claimed_by
    or new.claimed_at is distinct from old.claimed_at)
    and current_setting('app.partner_intake_claim', true) is distinct from 'on' then
    raise exception 'COUNTER_INTAKE_CONVERSION_REQUIRES_RPC';
  end if;
  return new;
end;
$$;

create or replace function public.issue_partner_counter_intake_claim(
  p_intake_id uuid,
  p_partner_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare intake_row public.partner_counter_intakes;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expires_at is null
     or p_expires_at <= now()
     or p_expires_at > now() + interval '48 hours' then
    raise exception 'INVALID_CLAIM_TOKEN_INPUT';
  end if;

  select * into intake_row
  from public.partner_counter_intakes
  where id=p_intake_id
  for update;

  if not found or intake_row.partner_id <> p_partner_id then
    raise exception 'COUNTER_INTAKE_NOT_FOUND';
  end if;
  if intake_row.status <> 'awaiting_customer_checkout' then
    raise exception 'COUNTER_INTAKE_NOT_CLAIMABLE';
  end if;
  if not exists (
    select 1 from public.profiles
    where id=p_partner_id and role='partner'
  ) then
    raise exception 'PARTNER_NOT_ACTIVE';
  end if;

  update public.partner_counter_intakes
  set claim_token_hash=p_token_hash,
      claim_token_created_at=now(),
      claim_token_expires_at=p_expires_at
  where id=p_intake_id;

  return jsonb_build_object('intake_id',intake_row.id,'expires_at',p_expires_at);
end;
$$;

create or replace function public.claim_partner_counter_intake(
  p_token_hash text,
  p_user_id uuid,
  p_checkout_idempotency_key uuid,
  p_expected_plan_slug text,
  p_expected_amount_ars integer
)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  intake_row public.partner_counter_intakes;
  plan_row public.plans;
  partner_row public.profiles;
  order_id uuid;
  order_row public.orders;
  prior_setting text;
  claimed_plan_slug text;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_user_id is null or p_checkout_idempotency_key is null
     or p_expected_plan_slug is null
     or p_expected_plan_slug not in ('esencial','homenaje','legado')
     or p_expected_amount_ars is null or p_expected_amount_ars <= 0 then
    raise exception 'INVALID_COUNTER_INTAKE_CLAIM_INPUT';
  end if;
  if not exists (select 1 from public.profiles where id=p_user_id) then
    raise exception 'AUTHENTICATED_PROFILE_NOT_FOUND';
  end if;

  select * into intake_row
  from public.partner_counter_intakes
  where claim_token_hash=p_token_hash
  for update;

  if not found then raise exception 'CLAIM_TOKEN_INVALID'; end if;

  -- Reintento idempotente: solo la misma cuenta puede recuperar su propia conversión.
  if intake_row.status='converted' then
    if intake_row.claimed_by is distinct from p_user_id
       or intake_row.converted_order_id is null then
      raise exception 'CLAIM_TOKEN_ALREADY_USED';
    end if;
    select * into order_row from public.orders
    where id=intake_row.converted_order_id and user_id=p_user_id;
    if not found then raise exception 'CLAIMED_ORDER_NOT_FOUND'; end if;
    select slug into claimed_plan_slug from public.plans where id=order_row.plan_id;
    return jsonb_build_object(
      'result','already_claimed','intake_id',intake_row.id,
      'order_id',order_row.id,'plan_slug',claimed_plan_slug,
      'checkout_idempotency_key',order_row.checkout_idempotency_key,
      'amount_ars',order_row.amount_ars
    );
  end if;

  if intake_row.status <> 'awaiting_customer_checkout' then
    raise exception 'COUNTER_INTAKE_NOT_CLAIMABLE';
  end if;
  if intake_row.claim_token_expires_at is null or intake_row.claim_token_expires_at <= now() then
    raise exception 'CLAIM_TOKEN_EXPIRED';
  end if;

  select * into plan_row from public.plans where id=intake_row.plan_id;
  if not found or plan_row.slug <> p_expected_plan_slug
     or plan_row.price_ars <> p_expected_amount_ars
     or intake_row.amount_ars <> plan_row.price_ars then
    raise exception 'COUNTER_INTAKE_PRICE_OR_PLAN_MISMATCH';
  end if;

  select * into partner_row from public.profiles
  where id=intake_row.partner_id and role='partner';
  if not found or partner_row.commission_rate is null
     or partner_row.commission_rate not between 0 and 1 then
    raise exception 'PARTNER_NOT_ACTIVE';
  end if;

  insert into public.orders(
    user_id,plan_id,partner_id,commission_rate_snapshot,checkout_idempotency_key,
    status,amount_ars,commission_ars
  ) values (
    p_user_id,intake_row.plan_id,intake_row.partner_id,intake_row.commission_rate_snapshot,
    p_checkout_idempotency_key::text,'draft',plan_row.price_ars,0
  )
  on conflict (user_id,checkout_idempotency_key)
    where checkout_idempotency_key is not null
  do nothing
  returning id into order_id;

  if order_id is null then
    select * into order_row from public.orders
    where user_id=p_user_id
      and checkout_idempotency_key=p_checkout_idempotency_key::text
    for update;
    if not found or order_row.plan_id <> intake_row.plan_id
       or order_row.partner_id is distinct from intake_row.partner_id
       or order_row.amount_ars <> intake_row.amount_ars
       or order_row.commission_rate_snapshot is distinct from intake_row.commission_rate_snapshot then
      raise exception 'CHECKOUT_IDEMPOTENCY_CONFLICT';
    end if;
    order_id := order_row.id;
  end if;

  prior_setting := current_setting('app.partner_intake_claim',true);
  perform set_config('app.partner_intake_claim','on',true);
  update public.partner_counter_intakes
  set status='converted',
      converted_order_id=order_id,
      claimed_by=p_user_id,
      claimed_at=now()
  where id=intake_row.id;
  perform set_config('app.partner_intake_claim',coalesce(prior_setting,''),true);

  select * into order_row from public.orders where id=order_id;
  return jsonb_build_object(
    'result','claimed','intake_id',intake_row.id,
    'order_id',order_row.id,'plan_slug',plan_row.slug,
    'checkout_idempotency_key',order_row.checkout_idempotency_key,
    'amount_ars',order_row.amount_ars
  );
end;
$$;

revoke all on function public.issue_partner_counter_intake_claim(uuid,uuid,text,timestamptz) from public,anon,authenticated;
revoke all on function public.claim_partner_counter_intake(text,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.issue_partner_counter_intake_claim(uuid,uuid,text,timestamptz) to service_role;
grant execute on function public.claim_partner_counter_intake(text,uuid,uuid,text,integer) to service_role;
