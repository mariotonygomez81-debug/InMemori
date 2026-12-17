-- Minimal PostgreSQL baseline for exercising the real 004/007/008 migrations in CI.
-- This is disposable test infrastructure, not a production schema or Supabase migration.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);

create table public.memorials (
  id uuid primary key,
  youtube_video_id text,
  youtube_video_url text,
  youtube_video_privacy text,
  youtube_uploaded_at timestamptz
);

create table public.render_jobs (
  id uuid primary key,
  memorial_id uuid references public.memorials(id) on delete cascade,
  status text not null default 'pending',
  progress integer not null default 0,
  current_step text not null default 'En cola',
  error_log text,
  render_attempts integer not null default 0,
  render_next_attempt_at timestamptz,
  generated_video_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
