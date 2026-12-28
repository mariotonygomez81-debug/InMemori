-- Los perfiles se crean exclusivamente mediante el trigger SECURITY DEFINER de auth.users.
-- Evita que un cliente inserte una fila propia con role='admin'.
revoke insert on public.profiles from anon, authenticated;
revoke update (id, email, role, created_at) on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;