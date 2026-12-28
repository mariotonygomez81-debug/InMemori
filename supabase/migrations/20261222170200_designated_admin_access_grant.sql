-- Hito 106: otorgar el permiso efectivo que consume middleware /admin.
-- La cuenta designada recibe tanto role=admin como un grant global explícito.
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
    case when lower(btrim(coalesce(new.email, ''))) = designated_admin_email then 'admin' else 'user' end
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case
          when lower(btrim(coalesce(excluded.email, ''))) = designated_admin_email then 'admin'
          else public.profiles.role
        end;

  if lower(btrim(coalesce(new.email, ''))) = designated_admin_email then
    insert into public.admin_access_grants (user_id, access_level, scope, granted_by, granted_at, revoked_at, reason_code)
    values (new.id, 'admin', 'global', null, now(), null, 'designated_owner_bootstrap')
    on conflict (user_id) do update
      set access_level = 'admin',
          scope = 'global',
          granted_by = null,
          granted_at = now(),
          revoked_at = null,
          reason_code = 'designated_owner_bootstrap';
  end if;

  return new;
end;
$function$;

insert into public.admin_access_grants (user_id, access_level, scope, granted_by, granted_at, revoked_at, reason_code)
select u.id, 'admin', 'global', null, now(), null, 'designated_owner_bootstrap'
from auth.users u
where lower(btrim(coalesce(u.email, ''))) = lower('mario.tony.gomez81@gmail.com')
on conflict (user_id) do update
  set access_level = 'admin',
      scope = 'global',
      granted_by = null,
      granted_at = now(),
      revoked_at = null,
      reason_code = 'designated_owner_bootstrap';