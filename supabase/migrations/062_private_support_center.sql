-- Hito 155: conversaciones privadas de soporte; acceso solo mediante APIs server-side.
create table public.support_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete restrict,
 subject text not null check(subject=btrim(subject) and char_length(subject) between 4 and 120),
 category text not null check(category in ('account','stories','orders','payments','technical','other')),
 status text not null default 'open' check(status in ('open','in_progress','waiting_user','resolved','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_activity_at timestamptz not null default now()
);
create index support_tickets_owner_activity_idx on public.support_tickets(user_id,last_activity_at desc,id);
create index support_tickets_status_activity_idx on public.support_tickets(status,last_activity_at desc,id);
create table public.support_ticket_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.support_tickets(id) on delete restrict,
 sender_id uuid not null references public.profiles(id) on delete restrict,
 sender_role text not null check(sender_role in ('user','admin')),
 body text not null check(body=btrim(body) and char_length(body) between 1 and 5000), created_at timestamptz not null default now()
);
create index support_ticket_messages_ticket_created_idx on public.support_ticket_messages(ticket_id,created_at,id);
alter table public.support_tickets enable row level security; alter table public.support_ticket_messages enable row level security;
revoke all on public.support_tickets,public.support_ticket_messages from public,anon,authenticated;
grant select,insert,update on public.support_tickets to service_role; grant select,insert on public.support_ticket_messages to service_role;
create or replace function public.touch_support_ticket_activity() returns trigger language plpgsql set search_path=public as $$
begin update public.support_tickets set updated_at=now(),last_activity_at=new.created_at where id=new.ticket_id; return new; end $$;
revoke all on function public.touch_support_ticket_activity() from public,anon,authenticated,service_role;
create trigger support_ticket_message_activity after insert on public.support_ticket_messages for each row execute function public.touch_support_ticket_activity();
create or replace function public.prevent_support_message_mutation() returns trigger language plpgsql set search_path=public as $$
begin raise exception 'SUPPORT_MESSAGES_APPEND_ONLY'; end $$;
revoke all on function public.prevent_support_message_mutation() from public,anon,authenticated,service_role;
create trigger support_ticket_messages_append_only before update or delete on public.support_ticket_messages for each row execute function public.prevent_support_message_mutation();

create or replace function public.create_support_ticket(p_user_id uuid,p_subject text,p_category text,p_body text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_ticket_id uuid;
begin
 if p_user_id is null or p_subject is null or p_subject<>btrim(p_subject) or char_length(p_subject) not between 4 and 120
 or p_category not in ('account','stories','orders','payments','technical','other')
 or p_body is null or p_body<>btrim(p_body) or char_length(p_body) not between 1 and 5000 then raise exception 'SUPPORT_INPUT_INVALID'; end if;
 if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'SUPPORT_USER_NOT_FOUND'; end if;
 insert into public.support_tickets(user_id,subject,category) values(p_user_id,p_subject,p_category) returning id into v_ticket_id;
 insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body) values(v_ticket_id,p_user_id,'user',p_body);
 return v_ticket_id;
end $$;
revoke all on function public.create_support_ticket(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.create_support_ticket(uuid,text,text,text) to service_role;

create or replace function public.append_support_ticket_message(p_ticket_id uuid,p_actor_id uuid,p_body text,p_is_admin boolean,p_next_status text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_ticket public.support_tickets;
begin
 if p_ticket_id is null or p_actor_id is null or p_body is null or p_body<>btrim(p_body) or char_length(p_body) not between 1 and 5000 then raise exception 'SUPPORT_INPUT_INVALID'; end if;
 select * into v_ticket from public.support_tickets where id=p_ticket_id for update;
 if not found then raise exception 'SUPPORT_TICKET_NOT_FOUND'; end if;
 if p_is_admin then
  if not exists(select 1 from public.admin_access_grants g where g.user_id=p_actor_id and g.revoked_at is null and g.access_level='admin' and g.scope in ('operations','global')) then raise exception 'SUPPORT_ADMIN_REQUIRED'; end if;
  if p_next_status not in ('in_progress','waiting_user','resolved','closed') then raise exception 'SUPPORT_STATUS_INVALID'; end if;
  insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body) values(p_ticket_id,p_actor_id,'admin',p_body);
  update public.support_tickets set status=p_next_status where id=p_ticket_id;
 else
  if v_ticket.user_id<>p_actor_id then raise exception 'SUPPORT_TICKET_NOT_OWNED'; end if;
  if v_ticket.status in ('resolved','closed') then raise exception 'SUPPORT_TICKET_NOT_REPLYABLE'; end if;
  insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body) values(p_ticket_id,p_actor_id,'user',p_body);
  update public.support_tickets set status='open' where id=p_ticket_id;
 end if;
 return jsonb_build_object('ticket_id',p_ticket_id,'status',(select status from public.support_tickets where id=p_ticket_id));
end $$;
revoke all on function public.append_support_ticket_message(uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.append_support_ticket_message(uuid,uuid,text,boolean,text) to service_role;
comment on table public.support_tickets is 'Solicitudes privadas de ayuda; acceso exclusivamente desde APIs autenticadas del servidor.';
comment on table public.support_ticket_messages is 'Mensajes privados append-only de conversaciones de soporte.';
