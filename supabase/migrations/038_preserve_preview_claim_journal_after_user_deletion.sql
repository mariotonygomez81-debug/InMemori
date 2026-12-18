-- Hito 036: retain durable transfer evidence if an auth account is deleted.
-- Versioned only. Review/apply manually; never applied by this task.
-- The journal is required to reconcile late or ambiguous Storage writes even
-- after the initiating account no longer exists. Keep user_id as an opaque
-- historical actor identifier; it is not a live auth.users relationship.

alter table public.preview_claim_transfers
  drop constraint if exists preview_claim_transfers_user_id_fkey;

comment on column public.preview_claim_transfers.user_id is
  'Opaque historical actor UUID. Deliberately not an auth.users foreign key so account deletion cannot cascade-delete transfer evidence.';
