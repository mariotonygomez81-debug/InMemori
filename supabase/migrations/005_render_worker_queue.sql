-- Claim atomico y recuperación de trabajos de render. Aplicar manualmente después de 004.
alter table public.render_jobs
  add column if not exists render_attempts integer not null default 0
    check (render_attempts >= 0);
create index if not exists render_jobs_render_queue_idx
  on public.render_jobs(created_at) where status in ('pending','processing');

create or replace function public.claim_next_render_job()
returns setof public.render_jobs
language plpgsql security definer set search_path = public
as $$
declare claimed public.render_jobs;
begin
  select * into claimed from public.render_jobs
  where status='pending'
     or (status='processing' and updated_at < now() - interval '20 minutes')
  order by created_at for update skip locked limit 1;
  if not found then return; end if;
  update public.render_jobs set status='processing', render_attempts=render_attempts+1,
    progress=1, current_step='Iniciando render', error_log=null, updated_at=now()
  where id=claimed.id returning * into claimed;
  return next claimed;
end;
$$;
revoke all on function public.claim_next_render_job() from public, anon, authenticated;
grant execute on function public.claim_next_render_job() to service_role;
