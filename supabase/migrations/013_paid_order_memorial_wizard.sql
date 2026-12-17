-- Hito 025: paid-order-backed memorial wizard.
-- Versioned only. Apply manually after review; never run against remote Supabase here.

create unique index if not exists memorials_order_id_uidx
  on public.memorials(order_id)
  where order_id is not null;

-- Permit owners to update only the cemetery/GPS fields of their private drafts.
grant update (cemetery_name, grave_lat, grave_lng, grave_sector_notes)
  on public.memorials to authenticated;

create or replace function public.create_paid_order_memorial(
  p_order_id uuid,
  p_user_id uuid,
  p_slug text,
  p_category text,
  p_full_name text,
  p_birth_date date,
  p_death_date date,
  p_epitaph text,
  p_cemetery_name text,
  p_grave_lat double precision,
  p_grave_lng double precision,
  p_grave_sector_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.orders;
  plan_row public.plans;
  memorial_id uuid;
begin
  if p_order_id is null or p_user_id is null
     or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or char_length(p_slug) not between 3 and 80
     or p_category is null or p_category not in ('person','pet')
     or p_full_name is null or char_length(btrim(p_full_name)) not between 2 and 120
     or (p_birth_date is not null and p_death_date is not null and p_birth_date > p_death_date)
     or (p_epitaph is not null and char_length(p_epitaph) > 180)
     or (p_cemetery_name is not null and char_length(p_cemetery_name) > 180)
     or (p_grave_sector_notes is not null and char_length(p_grave_sector_notes) > 1000)
     or (p_grave_lat is not null and (p_grave_lat < -90 or p_grave_lat > 90))
     or (p_grave_lng is not null and (p_grave_lng < -180 or p_grave_lng > 180))
     or ((p_grave_lat is null) <> (p_grave_lng is null)) then
    raise exception 'INVALID_MEMORIAL_WIZARD_INPUT';
  end if;

  select * into order_row
  from public.orders
  where id=p_order_id
  for update;

  if not found or order_row.user_id <> p_user_id then
    raise exception 'ORDER_NOT_OWNED';
  end if;

  if order_row.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or order_row.paid_at is null or order_row.mp_payment_id is null
     or order_row.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;

  select * into plan_row from public.plans where id=order_row.plan_id;
  if not found or plan_row.price_ars <> order_row.amount_ars then
    raise exception 'ORDER_PLAN_PRICE_MISMATCH';
  end if;

  select id into memorial_id
  from public.memorials
  where order_id=p_order_id and user_id=p_user_id
  for update;

  if memorial_id is not null then
    return memorial_id;
  end if;

  insert into public.memorials(
    user_id,order_id,slug,category,full_name,birth_date,death_date,epitaph,
    cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_public,is_preview_draft
  ) values (
    p_user_id,p_order_id,p_slug,p_category,btrim(p_full_name),p_birth_date,p_death_date,
    nullif(btrim(p_epitaph),''),nullif(btrim(p_cemetery_name),''),p_grave_lat,p_grave_lng,
    nullif(btrim(p_grave_sector_notes),''),false,true
  ) returning id into memorial_id;

  return memorial_id;
end;
$$;

revoke all on function public.create_paid_order_memorial(
  uuid,uuid,text,text,text,date,date,text,text,double precision,double precision,text
) from public,anon,authenticated;
grant execute on function public.create_paid_order_memorial(
  uuid,uuid,text,text,text,date,date,text,text,double precision,double precision,text
) to service_role;

create or replace function public.prevent_memorial_order_relink()
returns trigger language plpgsql set search_path=public as $$
begin
  if old.order_id is not null and new.order_id is distinct from old.order_id then
    raise exception 'MEMORIAL_ORDER_LINK_IMMUTABLE';
  end if;
  return new;
end;
$$;
drop trigger if exists memorial_order_link_immutable on public.memorials;
create trigger memorial_order_link_immutable
before update of order_id on public.memorials
for each row execute function public.prevent_memorial_order_relink();

alter table public.memorials
  add constraint memorials_paid_order_category_check
  check (order_id is null or category in ('person','pet'));
