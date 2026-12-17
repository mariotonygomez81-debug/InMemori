-- InMemori: permisos mínimos para crear borradores desde la sesión autenticada.
-- Aplicar después de 001_inmemori_elite_schema.sql en un proyecto Supabase de desarrollo.

drop policy if exists memorials_insert_owner on public.memorials;
create policy memorials_insert_owner_draft on public.memorials
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and is_preview_draft = true
    and is_public = false
  );

-- La API cliente solo puede leer memoriales permitidos por RLS e insertar
-- las columnas del borrador. No puede asignar order_id ni campos de publicación.
revoke insert, update, delete on public.memorials from anon;
revoke insert, update, delete on public.memorials from authenticated;
grant select on public.memorials to anon, authenticated;
grant insert (
  user_id,
  slug,
  category,
  full_name,
  birth_date,
  death_date,
  epitaph,
  biography_raw,
  is_public,
  is_preview_draft
) on public.memorials to authenticated;
