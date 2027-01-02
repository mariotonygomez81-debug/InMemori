-- Disposable PostgreSQL fixture for legacy time-capsule multimedia integration.
-- Used only by the dedicated GitHub Actions PostgreSQL 16 service.
create extension if not exists pgcrypto;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create schema storage;
create table auth.users (
  id uuid primary key,
  email text not null unique
);
create function auth.role() returns text language sql stable as $$
  select coalesce(current_setting('request.jwt.claim.role', true), '');
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create table public.plans (
  id uuid primary key,
  slug text not null,
  price_ars bigint not null,
  features jsonb not null default '{}'::jsonb
);
create table public.orders (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  plan_id uuid not null references public.plans(id),
  status text not null,
  paid_at timestamptz,
  mp_payment_id text,
  mp_provider_status text,
  amount_ars bigint not null
);
create table public.memorials (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  order_id uuid references public.orders(id),
  slug text not null unique,
  is_public boolean not null default true,
  is_preview_draft boolean not null default false,
  published_at timestamptz
);
create table public.memorial_publications (
  id uuid primary key,
  memorial_id uuid not null references public.memorials(id),
  owner_id uuid not null references auth.users(id),
  revoked_at timestamptz
);
create table public.time_capsules (
  id uuid primary key default gen_random_uuid(),
  memorial_id uuid not null references public.memorials(id),
  owner_id uuid not null references auth.users(id),
  title text not null,
  message text not null default '',
  unlock_date timestamptz not null,
  created_at timestamptz not null default now()
);

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
