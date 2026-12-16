-- InMemori v6: esquema inicial. Revisar en Supabase de desarrollo antes de aplicar.
-- No contiene secretos y no se ejecuta automáticamente.
create extension if not exists pgcrypto;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text, email text, phone text,
 role text not null default 'user' check (role in ('user','admin','partner')),
 partner_code text unique,
 commission_rate numeric(5,4) not null default 0.20 check (commission_rate between 0 and 1),
 created_at timestamptz not null default now()
);
create table public.plans (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (slug in ('esencial','homenaje','legado')),
 name text not null, price_ars integer not null check (price_ars >= 0),
 max_photos integer not null check (max_photos >= 0),
 includes_ai_video boolean not null default false,
 includes_voice_narration boolean not null default false,
 plaques_count integer not null default 1 check (plaques_count > 0),
 features jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
insert into public.plans(slug,name,price_ars,max_photos,includes_ai_video,includes_voice_narration,plaques_count,features) values
 ('esencial','Esencial',35000,15,false,false,1,'{"biography_ai":true}'),
 ('homenaje','Homenaje',50000,30,true,true,1,'{"grave_gps":true}'),
 ('legado','Legado Familiar',70000,60,true,true,2,'{"keychain":true,"family_tree":true,"time_capsule":true}')
on conflict(slug) do nothing;

create table public.orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete restrict,
 plan_id uuid not null references public.plans(id) on delete restrict,
 partner_id uuid references public.profiles(id) on delete set null,
 status text not null default 'draft' check (status in ('draft','pending_payment','paid','queued_render','ready_to_print','printed','shipped')),
 amount_ars integer not null check (amount_ars >= 0),
 commission_ars integer not null default 0 check (commission_ars >= 0),
 mp_preference_id text, mp_payment_id text, shipping_data jsonb, tracking_code text,
 created_at timestamptz not null default now()
);
create table public.memorials (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete restrict,
 order_id uuid references public.orders(id) on delete set null,
 slug text not null unique, category text not null check (category in ('person','pet','historical')),
 full_name text not null, birth_date date, death_date date, epitaph text,
 biography_raw text, biography_ai_enhanced text, cover_photo_url text,
 cemetery_name text, grave_lat double precision check (grave_lat between -90 and 90),
 grave_lng double precision check (grave_lng between -180 and 180), grave_sector_notes text,
 is_public boolean not null default true, is_preview_draft boolean not null default true,
 access_pin text, youtube_unlisted_url text, generated_video_url text,
 linked_family_slugs text[] not null default '{}', created_at timestamptz not null default now(),
 constraint memorial_dates_valid check (birth_date is null or death_date is null or birth_date <= death_date)
);
create table public.render_jobs (
 id uuid primary key default gen_random_uuid(),
 memorial_id uuid not null references public.memorials(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
 progress integer not null default 0 check (progress between 0 and 100),
 current_step text not null default 'En cola', error_log text,
 options jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.media_items (
 id uuid primary key default gen_random_uuid(),
 memorial_id uuid not null references public.memorials(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 media_type text not null check (media_type in ('photo','audio','video')),
 storage_path text not null, caption text, sort_order integer not null default 0,
 created_at timestamptz not null default now()
);
create table public.condolences (
 id uuid primary key default gen_random_uuid(),
 memorial_id uuid not null references public.memorials(id) on delete cascade,
 author_name text not null, message text not null check (char_length(message) between 1 and 2000),
 is_approved boolean not null default false, created_at timestamptz not null default now()
);
create table public.time_capsules (
 id uuid primary key default gen_random_uuid(),
 memorial_id uuid not null references public.memorials(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, message text not null, unlock_date timestamptz not null,
 created_at timestamptz not null default now(), check (unlock_date > created_at)
);

create index orders_user_id_idx on public.orders(user_id);
create index orders_partner_id_idx on public.orders(partner_id);
create index memorials_user_id_idx on public.memorials(user_id);
create index render_jobs_queue_idx on public.render_jobs(status,created_at) where status in ('pending','processing');
create index media_items_memorial_idx on public.media_items(memorial_id,sort_order);
create index condolences_approved_idx on public.condolences(memorial_id,created_at) where is_approved;
create index time_capsules_unlock_idx on public.time_capsules(unlock_date);

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public as $$
begin new.updated_at=now(); return new; end; $$;
create trigger render_jobs_set_updated_at before update on public.render_jobs for each row execute function public.set_updated_at();

-- El rol admin se asigna solo con configuración de base de datos controlada; nunca desde metadata del cliente.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public,auth as $$
declare admin_email text;
begin
 admin_email:=lower(coalesce(current_setting('app.settings.admin_email',true),''));
 insert into public.profiles(id,full_name,email,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.email,
 case when admin_email<>'' and lower(coalesce(new.email,''))=admin_email then 'admin' else 'user' end)
 on conflict(id) do nothing;
 return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin');
$$;

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.orders enable row level security;
alter table public.memorials enable row level security;
alter table public.render_jobs enable row level security;
alter table public.media_items enable row level security;
alter table public.condolences enable row level security;
alter table public.time_capsules enable row level security;

create policy profiles_read_self_admin on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy profiles_update_self_admin on public.profiles for update to authenticated using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());
revoke update on public.profiles from authenticated;
grant update(full_name,phone) on public.profiles to authenticated;

create policy plans_public_read on public.plans for select to anon,authenticated using(true);
create policy plans_admin_all on public.plans for all to authenticated using(public.is_admin()) with check(public.is_admin());

create policy orders_read_related on public.orders for select to authenticated using(user_id=auth.uid() or partner_id=auth.uid() or public.is_admin());
create policy orders_insert_draft on public.orders for insert to authenticated with check(user_id=auth.uid() and status='draft' and commission_ars=0);
create policy orders_admin_all on public.orders for all to authenticated using(public.is_admin()) with check(public.is_admin());

create policy memorials_read_public_owner on public.memorials for select to anon,authenticated using((is_public and not is_preview_draft) or user_id=auth.uid() or public.is_admin());
create policy memorials_insert_owner on public.memorials for insert to authenticated with check(user_id=auth.uid());
create policy memorials_update_owner_admin on public.memorials for update to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy memorials_delete_admin on public.memorials for delete to authenticated using(public.is_admin());

create policy render_jobs_read_owner on public.render_jobs for select to authenticated using(
 exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
);
-- No hay políticas cliente para insertar/actualizar render_jobs: solo backend confiable/service role.

create policy media_read_public_owner on public.media_items for select to anon,authenticated using(
 exists(select 1 from public.memorials m where m.id=memorial_id and ((m.is_public and not m.is_preview_draft) or m.user_id=auth.uid() or public.is_admin()))
);
create policy media_insert_owner on public.media_items for insert to authenticated with check(
 owner_id=auth.uid() and exists(select 1 from public.memorials m where m.id=memorial_id and m.user_id=auth.uid())
);
create policy media_update_owner on public.media_items for update to authenticated using(owner_id=auth.uid() or public.is_admin()) with check(owner_id=auth.uid() or public.is_admin());
create policy media_delete_owner on public.media_items for delete to authenticated using(owner_id=auth.uid() or public.is_admin());

create policy condolences_read_approved_or_owner on public.condolences for select to anon,authenticated using(
 is_approved or exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
);
create policy condolences_public_insert on public.condolences for insert to anon,authenticated with check(is_approved=false);
create policy condolences_owner_moderate on public.condolences for update to authenticated using(
 exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
) with check(
 exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
);
create policy condolences_owner_delete on public.condolences for delete to authenticated using(
 exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
);

create policy capsules_read_owner_or_released on public.time_capsules for select to anon,authenticated using(
 owner_id=auth.uid() or exists(select 1 from public.memorials m where m.id=memorial_id and (m.user_id=auth.uid() or public.is_admin()))
 or (unlock_date<=now() and exists(select 1 from public.memorials m where m.id=memorial_id and m.is_public and not m.is_preview_draft))
);
create policy capsules_insert_owner on public.time_capsules for insert to authenticated with check(
 owner_id=auth.uid() and exists(select 1 from public.memorials m where m.id=memorial_id and m.user_id=auth.uid())
);
create policy capsules_update_owner on public.time_capsules for update to authenticated using(owner_id=auth.uid() or public.is_admin()) with check(owner_id=auth.uid() or public.is_admin());
create policy capsules_delete_owner on public.time_capsules for delete to authenticated using(owner_id=auth.uid() or public.is_admin());

insert into storage.buckets(id,name,public) values
 ('memorial-uploads','memorial-uploads',false),('memorial-public','memorial-public',true)
on conflict(id) do nothing;
create policy memorial_uploads_owner_read on storage.objects for select to authenticated using(bucket_id='memorial-uploads' and (storage.foldername(name))[1]=auth.uid()::text);
create policy memorial_uploads_owner_insert on storage.objects for insert to authenticated with check(bucket_id='memorial-uploads' and (storage.foldername(name))[1]=auth.uid()::text);
create policy memorial_uploads_owner_update on storage.objects for update to authenticated using(bucket_id='memorial-uploads' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='memorial-uploads' and (storage.foldername(name))[1]=auth.uid()::text);
create policy memorial_uploads_owner_delete on storage.objects for delete to authenticated using(bucket_id='memorial-uploads' and (storage.foldername(name))[1]=auth.uid()::text);
create policy memorial_public_read on storage.objects for select to anon,authenticated using(bucket_id='memorial-public');
create policy memorial_public_admin_insert on storage.objects for insert to authenticated with check(bucket_id='memorial-public' and public.is_admin());

alter publication supabase_realtime add table public.render_jobs;
