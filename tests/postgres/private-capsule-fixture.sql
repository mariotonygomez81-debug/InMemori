-- Disposable PostgreSQL fixture for private time-capsule migration integration.
-- Only used by the GitHub Actions postgres service; never run against Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create schema storage;
create table auth.users (id uuid primary key);
create function auth.role() returns text language sql stable as $$
  select coalesce(current_setting('request.jwt.claim.role', true), '');
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create table public.memorials (
  id uuid primary key,
  user_id uuid not null references auth.users(id)
);
create table public.time_capsules (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  memorial_id uuid not null references public.memorials(id)
);

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);
