-- Hito 106: bootstrap seguro del administrador de la plataforma.
-- La identidad se contrasta contra auth.users.email, nunca contra metadata editable del cliente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $function$
declare
  designated_admin_email constant text := lower('mario.tony.gomez81@gmail.com');
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email,
    case
      when lower(btrim(coalesce(new.email, ''))) = designated_admin_email then 'admin'
      else 'user'
    end
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case
          when lower(btrim(coalesce(excluded.email, ''))) = designated_admin_email then 'admin'
          else public.profiles.role
        end;

  return new;
end;
$function$;

-- Si la cuenta ya existiera sin perfil, crea su perfil de administrador.
insert into public.profiles (id, full_name, email, role)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'full_name', ''),
  u.email,
  'admin'
from auth.users u
where lower(btrim(coalesce(u.email, ''))) = lower('mario.tony.gomez81@gmail.com')
on conflict (id) do update
  set email = excluded.email,
      role = 'admin';

-- El rol no es editable desde el cliente autenticado.
revoke update (id, email, role, created_at) on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
