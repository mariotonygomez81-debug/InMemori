-- Hito 035: private, auditable and idempotent QR plate artifacts.
-- Versioned for review and disposable CI only; do not apply remotely from this change.
create table public.memorial_qr_plates (
  id uuid primary key default gen_random_uuid(),
  memorial_id uuid not null unique references public.memorials(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  generated_by uuid not null references auth.users(id) on delete restrict,
  storage_bucket text not null default 'memorial-plates' check (storage_bucket='memorial-plates'),
  stl_path text not null unique,
  svg_path text not null unique,
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  stl_sha256 text not null check (stl_sha256 ~ '^[a-f0-9]{64}$'),
  svg_sha256 text not null check (svg_sha256 ~ '^[a-f0-9]{64}$'),
  triangle_count integer not null check (triangle_count > 0),
  volume_mm3 numeric(14,3) not null check (volume_mm3 > 0),
  qr_matrix_modules integer not null check (qr_matrix_modules >= 21),
  geometry jsonb not null check (jsonb_typeof(geometry)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memorial_qr_plate_order_pair_unique unique (memorial_id,order_id)
);
create index memorial_qr_plates_order_idx on public.memorial_qr_plates(order_id);
alter table public.memorial_qr_plates enable row level security;
revoke all on public.memorial_qr_plates from public,anon,authenticated;
grant select,insert,update,delete on public.memorial_qr_plates to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('memorial-plates','memorial-plates',false,5242880,array['model/stl','image/svg+xml'])
on conflict(id) do update set public=false,file_size_limit=5242880,
  allowed_mime_types=array['model/stl','image/svg+xml'];

-- No authenticated storage policy is created: only the server service-role client can write
-- and issue short-lived signed URLs after checking the Hito 034 grant and paid order.

create or replace function public.audit_memorial_qr_plate_generated()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.admin_audit_events(actor_id,action,target_type,target_id,details)
  values(new.generated_by,'memorial.qr_plate.generated','order',new.order_id,
    jsonb_build_object('artifact_version',1,'triangle_count',new.triangle_count,
      'stl_sha256',new.stl_sha256,'svg_sha256',new.svg_sha256));
  return new;
end $$;
revoke all on function public.audit_memorial_qr_plate_generated() from public,anon,authenticated;
drop trigger if exists memorial_qr_plate_audit_insert on public.memorial_qr_plates;
create trigger memorial_qr_plate_audit_insert after insert on public.memorial_qr_plates
for each row execute function public.audit_memorial_qr_plate_generated();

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
  if not exists (
    select 1 from public.admin_access_grants g
    where g.user_id=new.generated_by and g.revoked_at is null
      and ((g.access_level='admin' and g.scope='operations') or
           (g.access_level='superadmin' and g.scope='global'))
  ) then
    raise exception 'QR_PLATE_ADMIN_ACCESS_REQUIRED';
  end if;

  select user_id,order_id into memorial_owner,memorial_order
  from public.memorials where id=new.memorial_id;
  if not found or memorial_order is distinct from new.order_id then
    raise exception 'QR_PLATE_MEMORIAL_ORDER_MISMATCH';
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
revoke all on function public.enforce_paid_qr_plate_authorization() from public,anon,authenticated;
drop trigger if exists memorial_qr_plate_paid_authorization on public.memorial_qr_plates;
create trigger memorial_qr_plate_paid_authorization
before insert or update on public.memorial_qr_plates
for each row execute function public.enforce_paid_qr_plate_authorization();
