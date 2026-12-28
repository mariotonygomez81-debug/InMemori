-- Hito 154: historial verificable de estados y seguimiento de pedidos para el titular.
-- La tabla es append-only; las transiciones se registran desde PostgreSQL, no desde el cliente.

begin;

create table public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  event_type text not null check (event_type in ('created','status_changed','snapshot')),
  previous_status text,
  status text not null,
  occurred_at timestamptz not null default now(),
  constraint order_status_events_event_shape check (
    (event_type='created' and previous_status is null)
    or (event_type='status_changed' and previous_status is not null)
    or event_type='snapshot'
  )
);

create index order_status_events_owner_timeline_idx
  on public.order_status_events(user_id,order_id,occurred_at,id);

alter table public.order_status_events enable row level security;
revoke all on public.order_status_events from public,anon,authenticated;
grant select on public.order_status_events to authenticated,service_role;

create policy order_status_events_owner_read
  on public.order_status_events for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=order_status_events.order_id
      and o.user_id=auth.uid()
      and o.user_id=order_status_events.user_id
  ));

create or replace function public.reject_order_status_event_mutation()
returns trigger language plpgsql set search_path=public as $$
begin
  raise exception 'ORDER_STATUS_EVENT_IMMUTABLE';
end;
$$;
revoke all on function public.reject_order_status_event_mutation() from public,anon,authenticated;
create trigger order_status_events_append_only
before update or delete on public.order_status_events
for each row execute function public.reject_order_status_event_mutation();

create or replace function public.record_order_status_event()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if TG_OP='INSERT' then
    insert into public.order_status_events(order_id,user_id,event_type,previous_status,status,occurred_at)
    values(NEW.id,NEW.user_id,'created',null,NEW.status,coalesce(NEW.created_at,now()));
  elsif NEW.status is distinct from OLD.status then
    insert into public.order_status_events(order_id,user_id,event_type,previous_status,status,occurred_at)
    values(NEW.id,NEW.user_id,'status_changed',OLD.status,NEW.status,now());
  end if;
  return NEW;
end;
$$;
revoke all on function public.record_order_status_event() from public,anon,authenticated;
create trigger orders_record_status_event
after insert or update of status on public.orders
for each row execute function public.record_order_status_event();

-- Para órdenes previas a esta migración se registra una fotografía explícita,
-- sin inventar fechas históricas de pago, impresión o despacho.
insert into public.order_status_events(order_id,user_id,event_type,previous_status,status,occurred_at)
select o.id,o.user_id,'snapshot',null,o.status,now()
from public.orders o
where not exists (
  select 1 from public.order_status_events e where e.order_id=o.id
);

commit;
