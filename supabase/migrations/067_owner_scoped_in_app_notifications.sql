-- Hito 164: bandeja de notificaciones internas, privadas y derivadas de eventos persistidos.
begin;

create table public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  notification_type text not null check(notification_type in ('order_status','support_reply')),
  title text not null check(char_length(title) between 1 and 120),
  body text not null check(char_length(body) between 1 and 240),
  href text not null check(href in ('/dashboard#ordenes','/dashboard#soporte')),
  source_key text not null unique check(char_length(source_key) between 1 and 180),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index user_notifications_owner_feed_idx
  on public.user_notifications(user_id,created_at desc,id desc);
create index user_notifications_owner_unread_idx
  on public.user_notifications(user_id,created_at desc)
  where read_at is null;

alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from public,anon,authenticated;
grant select,insert,update,delete on public.user_notifications to service_role;

create or replace function public.protect_user_notification_content()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if TG_OP='DELETE' then
    if coalesce(auth.role(),'')='service_role' then return old; end if;
    raise exception 'USER_NOTIFICATION_IMMUTABLE';
  end if;
  if new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.notification_type is distinct from old.notification_type
    or new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.href is distinct from old.href
    or new.source_key is distinct from old.source_key
    or new.created_at is distinct from old.created_at then
    raise exception 'USER_NOTIFICATION_CONTENT_IMMUTABLE';
  end if;
  if old.read_at is not null and new.read_at is distinct from old.read_at then
    raise exception 'USER_NOTIFICATION_READ_STATE_MONOTONIC';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_user_notification_content() from public,anon,authenticated,service_role;
create trigger user_notifications_content_immutable
before update or delete on public.user_notifications
for each row execute function public.protect_user_notification_content();

create or replace function public.enqueue_order_status_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_title text; v_body text;
begin
  if new.event_type<>'status_changed' then return new; end if;
  if exists(select 1 from public.account_deletion_requests r
    where r.user_id=new.user_id and r.status in ('processing','verification_failed','completed')) then
    return new;
  end if;
  v_title := 'Tu pedido tiene una novedad';
  v_body := 'El estado de tu pedido cambió a: ' || case new.status
    when 'pending_payment' then 'pendiente de pago'
    when 'paid' then 'pago confirmado'
    when 'queued_render' then 'en preparación'
    when 'ready_to_print' then 'listo para imprimir'
    when 'printed' then 'impreso'
    when 'shipped' then 'despachado'
    when 'cancelled' then 'cancelado'
    when 'refunded' then 'reembolsado'
    else left(new.status,80)
  end || '.';
  insert into public.user_notifications(user_id,notification_type,title,body,href,source_key,created_at)
  values(new.user_id,'order_status',v_title,v_body,'/dashboard#ordenes',
    'order_status_event:'||new.id::text,new.occurred_at)
  on conflict(source_key) do nothing;
  return new;
end;
$$;
revoke all on function public.enqueue_order_status_notification() from public,anon,authenticated,service_role;
create trigger order_status_event_notify_owner
after insert on public.order_status_events
for each row execute function public.enqueue_order_status_notification();

create or replace function public.enqueue_support_reply_notification()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_user_id uuid; v_subject text;
begin
  if new.sender_role<>'admin' then return new; end if;
  select t.user_id,t.subject into v_user_id,v_subject
  from public.support_tickets t where t.id=new.ticket_id;
  if v_user_id is null then return new; end if;
  if exists(select 1 from public.account_deletion_requests r
    where r.user_id=v_user_id and r.status in ('processing','verification_failed','completed')) then
    return new;
  end if;
  insert into public.user_notifications(user_id,notification_type,title,body,href,source_key,created_at)
  values(v_user_id,'support_reply','Nueva respuesta de soporte',
    'Respondimos tu solicitud: '||left(v_subject,190),
    '/dashboard#soporte','support_message:'||new.id::text,new.created_at)
  on conflict(source_key) do nothing;
  return new;
end;
$$;
revoke all on function public.enqueue_support_reply_notification() from public,anon,authenticated,service_role;
create trigger support_admin_reply_notify_owner
after insert on public.support_ticket_messages
for each row execute function public.enqueue_support_reply_notification();

create or replace function public.remove_account_deletion_notifications(
  p_run_id uuid,p_lease_token uuid
) returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare
  r public.account_deletion_processing_runs;
  v_removed integer:=0;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'; end if;
  r := public.lock_account_deletion_run_for_processing(p_run_id,p_lease_token);
  if r.status<>'storage_cleaned' then raise exception 'ACCOUNT_DELETION_NOTIFICATION_STAGE_INVALID'; end if;
  if exists(
    select 1 from public.user_notifications n
    where n.user_id=r.user_id and not exists(
      select 1 from public.account_deletion_manifest_items i
      where i.run_id=p_run_id and i.item_kind='database'
        and i.resource_table='user_notifications' and i.resource_id=n.id::text
    )
  ) then raise exception 'ACCOUNT_DELETION_NOTIFICATION_MANIFEST_INCOMPLETE'; end if;
  delete from public.user_notifications where user_id=r.user_id;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;
revoke all on function public.remove_account_deletion_notifications(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.remove_account_deletion_notifications(uuid,uuid) to service_role;

comment on table public.user_notifications is
  'Bandeja privada de avisos internos; solo eventos persistidos generan avisos y el titular solo puede marcar lectura mediante API autenticada.';
commit;
