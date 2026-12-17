-- Hito 028: encolado seguro, idempotente y ligado al plan de video.
-- Versionado para revisión; no aplicar a Supabase remoto desde esta tarea.

-- Un memorial pago solo puede tener un trabajo de render asociado. La cola y sus
-- reintentos reutilizan esta fila; nunca se crean trabajos paralelos por doble clic.
create unique index if not exists render_jobs_memorial_active_uidx
  on public.render_jobs(memorial_id)
  where status in ('pending','processing');

drop function if exists public.enqueue_memorial_render(uuid);

create or replace function public.enqueue_memorial_render(
  p_memorial_id uuid,
  p_user_id uuid
)
returns public.render_jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  memorial_row public.memorials;
  order_row public.orders;
  plan_row public.plans;
  job_row public.render_jobs;
  ready_photos integer;
begin
  if p_memorial_id is null or p_user_id is null then
    raise exception 'RENDER_REQUEST_INVALID';
  end if;

  select * into memorial_row
  from public.memorials
  where id = p_memorial_id
    and user_id = p_user_id
    and is_preview_draft = true
    and is_public = false
  for update;

  if not found then
    raise exception 'PRIVATE_MEMORIAL_NOT_FOUND';
  end if;

  if memorial_row.order_id is null
     or memorial_row.category not in ('person','pet')
     or memorial_row.full_name is null
     or char_length(btrim(memorial_row.full_name)) < 2
     or memorial_row.cemetery_name is null
     or char_length(btrim(memorial_row.cemetery_name)) < 2
     or memorial_row.grave_lat is null
     or memorial_row.grave_lng is null
     or memorial_row.grave_lat < -90 or memorial_row.grave_lat > 90
     or memorial_row.grave_lng < -180 or memorial_row.grave_lng > 180 then
    raise exception 'RENDER_MEMORIAL_CONTENT_INCOMPLETE';
  end if;

  select * into order_row
  from public.orders
  where id = memorial_row.order_id
    and user_id = p_user_id
  for update;

  if not found
     or order_row.status not in ('paid','queued_render','ready_to_print','printed','shipped')
     or order_row.paid_at is null
     or order_row.mp_payment_id is null
     or order_row.mp_provider_status is distinct from 'approved' then
    raise exception 'ORDER_PAYMENT_NOT_VERIFIED';
  end if;

  select * into plan_row
  from public.plans
  where id = order_row.plan_id;

  if not found
     or plan_row.slug not in ('homenaje','legado')
     or plan_row.includes_ai_video is distinct from true
     or (plan_row.slug = 'homenaje' and (plan_row.price_ars <> 50000 or plan_row.max_photos <> 30))
     or (plan_row.slug = 'legado' and (plan_row.price_ars <> 70000 or plan_row.max_photos <> 60))
     or order_row.amount_ars <> plan_row.price_ars then
    raise exception 'PAID_VIDEO_PLAN_REQUIRED';
  end if;

  select count(*) into ready_photos
  from public.media_items
  where memorial_id = p_memorial_id
    and owner_id = p_user_id
    and media_type = 'photo'
    and upload_status = 'ready';

  if ready_photos < 1 then
    raise exception 'MEMORIAL_PHOTO_REQUIRED';
  end if;

  select * into job_row
  from public.render_jobs
  where memorial_id = p_memorial_id
  order by case when status in ('pending','processing') then 0 else 1 end,
           created_at desc
  limit 1
  for update;

  if found then
    if job_row.status = 'failed' then
      update public.render_jobs
      set status = 'pending',
          render_attempts = 0,
          render_next_attempt_at = null,
          current_step = 'Reintento solicitado; esperando worker',
          error_log = null,
          youtube_upload_status = 'not_required',
          youtube_upload_error = null,
          updated_at = now()
      where id = job_row.id
      returning * into job_row;
    end if;
    if order_row.status = 'paid' then
      update public.orders set status = 'queued_render'
      where id = order_row.id and user_id = p_user_id and status = 'paid';
    end if;
    return job_row;
  end if;

  insert into public.render_jobs(
    memorial_id,status,progress,current_step,options,youtube_upload_status
  ) values (
    p_memorial_id,'pending',0,'En cola para render',
    jsonb_build_object('pipeline','memorial-v1','requested_by',p_user_id),
    'not_required'
  ) returning * into job_row;

  if order_row.status = 'paid' then
    update public.orders set status = 'queued_render'
    where id = order_row.id and user_id = p_user_id and status = 'paid';
  end if;

  return job_row;
end;
$$;

revoke all on function public.enqueue_memorial_render(uuid,uuid) from public, anon, authenticated;
grant execute on function public.enqueue_memorial_render(uuid,uuid) to service_role;
