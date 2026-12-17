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
