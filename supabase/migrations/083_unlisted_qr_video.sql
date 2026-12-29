-- Hito 203: a valid YouTube lease is not sufficient if the order payment
-- changed after the last lease renewal. Recheck payment under the order row lock
-- in the same transaction that records the private upload as complete.
begin;

-- Existing private videos remain private. New uploads record the confirmed
-- visibility before completion, allowing QR links to open unlisted videos.
alter table public.memorials drop constraint if exists memorials_youtube_video_privacy_check;
alter table public.memorials add constraint memorials_youtube_video_privacy_check
  check (youtube_video_privacy is null or youtube_video_privacy in ('private','unlisted'));
alter table public.render_jobs add column if not exists youtube_confirmed_privacy text not null
  default 'private' check (youtube_confirmed_privacy in ('private','unlisted'));

create or replace function public.complete_youtube_upload(
  p_job_id uuid,
  p_video_id text,
  p_claim_token uuid
)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  memorial_uuid uuid;
  uploaded_url text;
  video_privacy text;
begin
  if p_video_id is null or length(trim(p_video_id))=0 or p_claim_token is null then
    raise exception 'YOUTUBE_VIDEO_ID_REQUIRED';
  end if;

  uploaded_url:='https://www.youtube.com/watch?v='||p_video_id;

  select memorial_id,youtube_confirmed_privacy into memorial_uuid,video_privacy
  from public.render_jobs
  where id=p_job_id
    and youtube_upload_status='processing'
    and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now()
  for update;
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;

  -- Locks the linked order and serializes completion against payment
  -- reconciliation. A refund/chargeback observed first blocks this write.
  if not public.render_job_has_verified_payment(p_job_id) then
    raise exception 'YOUTUBE_UPLOAD_PAYMENT_NOT_VERIFIED';
  end if;

  perform set_config('inmemori.youtube_claim_operation','write',true);
  perform set_config('inmemori.youtube_claim_token',p_claim_token::text,true);
  update public.render_jobs
  set youtube_upload_status='uploaded',
      youtube_video_id=p_video_id,
      youtube_video_url=uploaded_url,
      youtube_uploaded_at=now(),
      youtube_upload_error=null,
      youtube_next_attempt_at=null,
      youtube_upload_lease_expires_at=null,
      updated_at=now()
  where id=p_job_id
    and youtube_upload_status='processing'
    and youtube_upload_claim_token=p_claim_token
    and youtube_upload_lease_expires_at>now();
  if not found then raise exception 'YOUTUBE_UPLOAD_CLAIM_STALE'; end if;

  update public.memorials
  set youtube_video_id=p_video_id,
      youtube_video_url=uploaded_url,
      youtube_video_privacy=video_privacy,
      youtube_uploaded_at=now()
  where id=memorial_uuid;
end;
$$;

commit;
