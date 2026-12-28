-- Hito 219: append-only B2B commission exception cases after a settled order is refunded/charged back.
begin;

create table public.partner_commission_exception_cases (
  id uuid primary key default gen_random_uuid(),
  payment_event_id uuid not null unique references public.payment_webhook_events(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  settlement_item_id uuid not null references public.partner_commission_settlement_items(id) on delete restrict,
  settlement_id uuid not null references public.partner_commission_settlements(id) on delete restrict,
  partner_id uuid not null references public.profiles(id) on delete restrict,
  settled_commission_ars bigint not null check (settled_commission_ars > 0),
  provider_status text not null check (provider_status in ('refunded','partially_refunded','charged_back')),
  created_at timestamptz not null default now()
);
create index partner_commission_exception_cases_created_idx
  on public.partner_commission_exception_cases(created_at desc, id desc);
create index partner_commission_exception_cases_order_idx
  on public.partner_commission_exception_cases(order_id, created_at desc);
create index partner_commission_exception_cases_partner_idx
  on public.partner_commission_exception_cases(partner_id, created_at desc);

create table public.partner_commission_exception_adjustments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.partner_commission_exception_cases(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  partner_id uuid not null references public.profiles(id) on delete restrict,
  settlement_id uuid not null references public.partner_commission_settlements(id) on delete restrict,
  adjustment_ars bigint not null check (adjustment_ars > 0),
  reason_code text not null check (reason_code in ('full_refund','partial_refund','chargeback','other')),
  reference text not null check (reference = btrim(reference) and char_length(reference) between 3 and 120),
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index partner_commission_exception_adjustments_order_idx
  on public.partner_commission_exception_adjustments(order_id, created_at desc);

create table public.partner_commission_exception_reviews (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.partner_commission_exception_cases(id) on delete restrict,
  decision text not null check (decision in ('adjustment_recorded','no_adjustment_required')),
  reason text not null check (reason = btrim(reason) and char_length(reason) between 3 and 500),
  adjustment_id uuid unique references public.partner_commission_exception_adjustments(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint partner_commission_exception_review_decision_adjustment_check
    check (
      (decision = 'adjustment_recorded' and adjustment_id is not null)
      or (decision = 'no_adjustment_required' and adjustment_id is null)
    )
);
create index partner_commission_exception_reviews_created_idx
  on public.partner_commission_exception_reviews(created_at desc);

alter table public.partner_commission_exception_cases enable row level security;
alter table public.partner_commission_exception_adjustments enable row level security;
alter table public.partner_commission_exception_reviews enable row level security;
revoke all on public.partner_commission_exception_cases,
  public.partner_commission_exception_adjustments,
  public.partner_commission_exception_reviews from public, anon, authenticated, service_role;

create or replace function public.reject_partner_commission_exception_mutation()
returns trigger language plpgsql set search_path=public as $$
begin
  raise exception 'PARTNER_COMMISSION_EXCEPTION_IMMUTABLE';
end;
$$;
create trigger partner_commission_exception_case_append_only
before update or delete on public.partner_commission_exception_cases
for each row execute function public.reject_partner_commission_exception_mutation();
create trigger partner_commission_exception_adjustment_append_only
before update or delete on public.partner_commission_exception_adjustments
for each row execute function public.reject_partner_commission_exception_mutation();
create trigger partner_commission_exception_review_append_only
before update or delete on public.partner_commission_exception_reviews
for each row execute function public.reject_partner_commission_exception_mutation();
revoke all on function public.reject_partner_commission_exception_mutation() from public, anon, authenticated, service_role;

create or replace function public.capture_partner_commission_exception_case()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  settlement_item public.partner_commission_settlement_items;
begin
  if new.processing_result not in ('refunded','partially_refunded','charged_back') then
    return new;
  end if;

  select * into settlement_item
  from public.partner_commission_settlement_items i
  where i.order_id = new.order_id;

  if not found then
    return new;
  end if;

  insert into public.partner_commission_exception_cases(
    payment_event_id,order_id,settlement_item_id,settlement_id,partner_id,
    settled_commission_ars,provider_status
  ) values (
    new.id,settlement_item.order_id,settlement_item.id,settlement_item.settlement_id,
    settlement_item.partner_id,settlement_item.commission_ars,new.provider_status
  )
  on conflict(payment_event_id) do nothing;

  return new;
end;
$$;
revoke all on function public.capture_partner_commission_exception_case() from public, anon, authenticated, service_role;
drop trigger if exists payment_webhook_capture_partner_commission_exception on public.payment_webhook_events;
create trigger payment_webhook_capture_partner_commission_exception
after insert on public.payment_webhook_events
for each row execute function public.capture_partner_commission_exception_case();

create or replace function public.admin_list_partner_commission_exception_cases(
  p_actor_id uuid,
  p_offset integer default 0,
  p_status text default 'pending'
)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  page_count integer := 0;
  page_items jsonb := '[]'::jsonb;
begin
  if p_actor_id is null
     or p_offset is null or p_offset < 0 or p_offset > 100000
     or p_status is null or p_status not in ('all','pending','reviewed') then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_LIST_INPUT_INVALID';
  end if;

  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_ACTOR_FORBIDDEN';
  end if;

  select count(*),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id',id,
          'payment_event_id',payment_event_id,
          'order_id',order_id,
          'partner_id',partner_id,
          'partner_code',partner_code,
          'settlement_id',settlement_id,
          'settlement_reference',settlement_reference,
          'plan_name',plan_name,
          'order_amount_ars',order_amount_ars,
          'provider_status',provider_status,
          'settled_commission_ars',settled_commission_ars,
          'case_status',case_status,
          'decision',decision,
          'review_reason',review_reason,
          'adjustment_ars',adjustment_ars,
          'adjustment_reason_code',adjustment_reason_code,
          'adjustment_reference',adjustment_reference,
          'total_adjustment_ars',total_adjustment_ars,
          'remaining_adjustable_ars',greatest(settled_commission_ars-total_adjustment_ars,0),
          'created_at',created_at,
          'reviewed_at',reviewed_at
        ) order by created_at desc,id desc
      ) filter (where row_number <= 50),
      '[]'::jsonb
    )
  into page_count,page_items
  from (
    select page.*,
      row_number() over(order by created_at desc,id desc) as row_number
    from (
      select
        c.id as id,c.payment_event_id,c.order_id,c.partner_id,
        coalesce(pa.partner_code,'Aliado') as partner_code,
        c.settlement_id,s.reference as settlement_reference,
        pl.name as plan_name,o.amount_ars as order_amount_ars,
        c.provider_status,c.settled_commission_ars,
        case when r.case_id is null then 'pending' else 'reviewed' end as case_status,
        r.decision,r.reason as review_reason,
        a.adjustment_ars,a.reason_code as adjustment_reason_code,
        a.reference as adjustment_reference,
        coalesce((
          select sum(a2.adjustment_ars)
          from public.partner_commission_exception_adjustments a2
          where a2.order_id=c.order_id
        ),0) as total_adjustment_ars,
        c.created_at,r.created_at as reviewed_at
      from public.partner_commission_exception_cases c
      join public.orders o on o.id=c.order_id
      join public.plans pl on pl.id=o.plan_id
      join public.partner_commission_settlements s on s.id=c.settlement_id
      left join public.partner_accounts pa on pa.user_id=c.partner_id
      left join public.partner_commission_exception_reviews r on r.case_id=c.id
      left join public.partner_commission_exception_adjustments a on a.case_id=c.id
      where p_status='all'
         or (p_status='pending' and r.case_id is null)
         or (p_status='reviewed' and r.case_id is not null)
      order by c.created_at desc,c.id desc
      offset p_offset limit 51
    ) page
  ) numbered;

  return jsonb_build_object(
    'items',page_items,
    'hasMore',page_count > 50,
    'nextOffset',p_offset + least(page_count,50),
    'pageSize',50
  );
end;
$$;
revoke all on function public.admin_list_partner_commission_exception_cases(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.admin_list_partner_commission_exception_cases(uuid,integer,text) to service_role;

create or replace function public.admin_review_partner_commission_exception_case(
  p_actor_id uuid,
  p_case_id uuid,
  p_decision text,
  p_adjustment_ars bigint default null,
  p_reason_code text default null,
  p_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  case_row public.partner_commission_exception_cases;
  order_row public.orders;
  adjustment_id uuid;
  existing_adjustments bigint := 0;
  normalized_reference text := nullif(btrim(coalesce(p_reference,'')),'');
  normalized_notes text := nullif(btrim(coalesce(p_notes,'')),'');
  review_reason text;
begin
  if p_actor_id is null or p_case_id is null
     or p_decision not in ('adjustment_recorded','no_adjustment_required')
     or (normalized_notes is not null and char_length(normalized_notes)>500) then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_REVIEW_INPUT_INVALID';
  end if;

  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=p_actor_id and g.revoked_at is null
      and g.access_level='admin' and g.scope in ('operations','global')
  ) then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_ACTOR_FORBIDDEN';
  end if;

  select * into case_row
  from public.partner_commission_exception_cases
  where id=p_case_id
  for update;
  if not found then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_CASE_NOT_FOUND';
  end if;

  select * into order_row
  from public.orders
  where id=case_row.order_id
  for update;
  if not found then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_ORDER_NOT_FOUND';
  end if;

  if exists (
    select 1 from public.partner_commission_exception_reviews r
    where r.case_id=p_case_id
  ) then
    raise exception 'PARTNER_COMMISSION_EXCEPTION_ALREADY_REVIEWED';
  end if;

  if p_decision='adjustment_recorded' then
    if p_adjustment_ars is null or p_adjustment_ars <= 0
       or p_reason_code not in ('full_refund','partial_refund','chargeback','other')
       or normalized_reference is null or char_length(normalized_reference) not between 3 and 120 then
      raise exception 'PARTNER_COMMISSION_EXCEPTION_ADJUSTMENT_INPUT_INVALID';
    end if;

    select coalesce(sum(a.adjustment_ars),0)
    into existing_adjustments
    from public.partner_commission_exception_adjustments a
    where a.order_id=case_row.order_id;

    if existing_adjustments + p_adjustment_ars > case_row.settled_commission_ars then
      raise exception 'PARTNER_COMMISSION_EXCEPTION_ADJUSTMENT_CAP_EXCEEDED';
    end if;

    insert into public.partner_commission_exception_adjustments(
      case_id,order_id,partner_id,settlement_id,adjustment_ars,
      reason_code,reference,notes,created_by
    ) values (
      case_row.id,case_row.order_id,case_row.partner_id,case_row.settlement_id,
      p_adjustment_ars,p_reason_code,normalized_reference,normalized_notes,p_actor_id
    ) returning id into adjustment_id;

    review_reason := coalesce(normalized_notes,p_reason_code);
  else
    if p_adjustment_ars is not null or p_reason_code is not null or normalized_reference is not null
       or normalized_notes is null or char_length(normalized_notes) not between 3 and 500 then
      raise exception 'PARTNER_COMMISSION_EXCEPTION_NO_ADJUSTMENT_REASON_REQUIRED';
    end if;
    review_reason := normalized_notes;
  end if;

  insert into public.partner_commission_exception_reviews(
    case_id,decision,reason,adjustment_id,actor_id
  ) values (
    case_row.id,p_decision,review_reason,adjustment_id,p_actor_id
  );

  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(
    p_actor_id,
    case when p_decision='adjustment_recorded'
      then 'partner.commission.exception.adjustment_recorded'
      else 'partner.commission.exception.reviewed_no_adjustment' end,
    'platform',case_row.id,
    jsonb_build_object(
      'order_id',case_row.order_id,
      'partner_id',case_row.partner_id,
      'settlement_id',case_row.settlement_id,
      'decision',p_decision,
      'adjustment_ars',p_adjustment_ars,
      'reason_code',p_reason_code,
      'reference',normalized_reference
    )
  );

  return jsonb_build_object(
    'case_id',case_row.id,
    'decision',p_decision,
    'adjustment_id',adjustment_id,
    'adjustment_ars',p_adjustment_ars,
    'total_adjustment_ars',existing_adjustments + coalesce(p_adjustment_ars,0),
    'remaining_adjustable_ars',greatest(case_row.settled_commission_ars-existing_adjustments-coalesce(p_adjustment_ars,0),0)
  );
end;
$$;
revoke all on function public.admin_review_partner_commission_exception_case(uuid,uuid,text,bigint,text,text,text) from public, anon, authenticated;
grant execute on function public.admin_review_partner_commission_exception_case(uuid,uuid,text,bigint,text,text,text) to service_role;

comment on table public.partner_commission_exception_cases is
  'Immutable case snapshots linking post-settlement payment exceptions to the original B2B commission settlement.';
comment on table public.partner_commission_exception_adjustments is
  'Append-only internal documented commission adjustments. Does not transfer, recover or automatically offset money.';
comment on table public.partner_commission_exception_reviews is
  'Append-only administrator review decisions for post-settlement B2B commission exception cases.';

commit;
