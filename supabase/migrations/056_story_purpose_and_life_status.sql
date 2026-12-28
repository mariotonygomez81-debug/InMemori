-- Hito 094: explicitar propósito de la historia y estado vital sin inferencias automáticas.
alter table public.memorials
  add column if not exists story_purpose text not null default 'memorial'
    check (story_purpose in ('memorial','personal_story','pet_profile','family_album','celebration','legacy')),
  add column if not exists life_status text not null default 'not_specified'
    check (life_status in ('alive','deceased','not_specified'));
create index if not exists memorials_owner_purpose_idx on public.memorials(user_id,story_purpose,life_status,created_at desc);
comment on column public.memorials.story_purpose is 'Purpose selected explicitly by the owner; never inferred from dates or AI.';
comment on column public.memorials.life_status is 'Sensitive optional lifecycle state selected explicitly by the owner; never inferred or changed automatically.';
