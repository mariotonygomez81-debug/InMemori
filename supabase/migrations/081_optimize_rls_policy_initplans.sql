-- Hito 223: evaluate auth.uid() once per statement in owner-scoped RLS policies.
-- The authorization predicates remain equivalent; only the initplan evaluation is optimized.
-- Two permissive duplicates are removed where another policy already subsumes them exactly.

begin;

alter policy media_delete_owner_only on public.media_items
  using (owner_id = (select auth.uid()));

alter policy media_insert_draft_photo_owner on public.media_items
  with check (
    owner_id = (select auth.uid())
    and media_type = 'photo'
    and exists (
      select 1
      from public.memorials m
      where m.id = media_items.memorial_id
        and m.user_id = (select auth.uid())
        and m.is_preview_draft is true
        and m.is_public is false
    )
  );

alter policy media_read_public_owner_only on public.media_items
  using (
    exists (
      select 1
      from public.memorials m
      where m.id = media_items.memorial_id
        and (
          (m.is_public and not m.is_preview_draft and m.published_at is not null)
          or m.user_id = (select auth.uid())
        )
    )
  );

alter policy media_update_owner_only on public.media_items
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

alter policy memorials_insert_owner_draft on public.memorials
  with check (
    user_id = (select auth.uid())
    and is_preview_draft is true
    and is_public is false
  );

alter policy memorials_read_public_owner_only on public.memorials
  using (
    (is_public and not is_preview_draft and published_at is not null)
    or user_id = (select auth.uid())
  );

alter policy memorials_update_owner_only on public.memorials
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- This is a strict subset of memorials_update_owner_only. PostgreSQL combines
-- permissive policies with OR, so removing the subset does not change access.
drop policy memorials_update_draft_owner on public.memorials;

alter policy order_status_events_owner_read on public.order_status_events
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_status_events.order_id
        and o.user_id = (select auth.uid())
        and o.user_id = order_status_events.user_id
    )
  );

alter policy orders_insert_draft on public.orders
  with check (
    user_id = (select auth.uid())
    and status = 'draft'
    and commission_ars = 0
  );

alter policy orders_read_owner_only on public.orders
  using (user_id = (select auth.uid()));

alter policy partner_accounts_read_self on public.partner_accounts
  using (user_id = (select auth.uid()));

alter policy partner_counter_intakes_read_own on public.partner_counter_intakes
  using (
    partner_id = (select auth.uid())
    and exists (
      select 1
      from public.partner_accounts pa
      where pa.user_id = (select auth.uid())
        and pa.active
    )
  );

alter policy profiles_read_self on public.profiles
  using (id = (select auth.uid()));

alter policy profiles_update_self on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

alter policy render_jobs_read_owner_only on public.render_jobs
  using (
    exists (
      select 1
      from public.memorials m
      where m.id = render_jobs.memorial_id
        and m.user_id = (select auth.uid())
    )
  );

-- The second plans SELECT policy has the same role set and USING (true).
-- Removing the duplicate preserves the public catalog's effective access.
drop policy plans_service_managed on public.plans;

commit;
