"""Static contract checks for preview claim lease generations and journal states.

These tests inspect versioned SQL and application source only. They never connect
to Supabase or inspect live lease rows.
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = (ROOT / "supabase/migrations/036_durable_preview_claim_transfer_journal.sql").read_text().lower()
ROUTE = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
MIGRATION_038 = (ROOT / "supabase/migrations/038_preserve_preview_claim_journal_after_user_deletion.sql").read_text().lower()
MIGRATION_039 = (ROOT / "supabase/migrations/039_preserve_preview_claim_journal_items.sql").read_text().lower()
MIGRATION_040 = (ROOT / "supabase/migrations/040_enforce_preview_claim_snapshot_immutability.sql").read_text().lower()
MIGRATION_049 = (ROOT / "supabase/migrations/049_resume_quarantined_preview_claim_transfers.sql").read_text().lower()


def function_body(name: str) -> str:
    marker = f"create or replace function public.{name}".lower()
    start = MIGRATION.index(marker)
    body_start = MIGRATION.index("as $$", start) + len("as $$")
    end = MIGRATION.index("$$;", body_start)
    return MIGRATION[body_start:end]


class PreviewClaimLeaseGenerationContractTests(unittest.TestCase):
    def test_generation_is_monotonic_nonnegative_bigint(self):
        self.assertRegex(MIGRATION, r"claim_lease_generation bigint not null default 0 check\s*\(claim_lease_generation >= 0\)")
        reserve = function_body("reserve_preview_draft_claim")
        self.assertEqual(reserve.count("claim_lease_generation=claim_lease_generation+1"), 1)
        self.assertIn("claim_lease_token=p_claim_token", reserve)
        self.assertIn("claim_lease_expires_at=clock_timestamp()+interval '15 minutes'", reserve)
        self.assertIn("d.claim_lease_expires_at>clock_timestamp()", reserve)

    def test_transfer_begin_uses_current_lease_generation_and_quarantines_older_preparing(self):
        begin = function_body("begin_preview_claim_transfer")
        self.assertIn("v_generation:=d.claim_lease_generation", begin)
        self.assertIn("d.claim_lease_token is distinct from p_claim_token", begin)
        self.assertIn("d.claim_lease_expires_at<=clock_timestamp()", begin)
        self.assertIn("generation<v_generation", begin)
        self.assertIn("set status='quarantined'", begin)
        self.assertIn("set status='ambiguous'", begin)
        self.assertLess(begin.index("set status='quarantined'"), begin.index("insert into public.preview_claim_transfers"))
        self.assertIn("values(p_draft_id,p_user_id,p_memorial_id,p_claim_token,v_generation,'preparing',v_count)", begin)

    def test_upload_start_and_ack_are_fenced_by_both_journal_and_draft_generation(self):
        for name in ("mark_preview_claim_item_uploading", "ack_preview_claim_item_upload"):
            body = function_body(name)
            self.assertIn("t.status='preparing'", body)
            self.assertIn("t.claim_token=p_claim_token", body)
            self.assertIn("t.generation=p_generation", body)
            self.assertIn("d.claim_lease_token=p_claim_token", body)
            self.assertIn("d.claim_lease_generation=p_generation", body)
            self.assertIn("d.claim_lease_expires_at>clock_timestamp()", body)

    def test_stale_quarantine_cannot_clear_a_newer_lease(self):
        quarantine = function_body("quarantine_preview_claim_transfer")
        self.assertIn("status in ('preparing','quarantined')", quarantine)
        self.assertIn("set status='quarantined'", quarantine)
        self.assertIn("where id=v_draft and claim_lease_token=p_claim_token and claim_lease_generation=p_generation", quarantine)
        self.assertNotIn("set claim_lease_token=null,claim_lease_expires_at=null where id=v_draft;", quarantine)

    def test_finalize_requires_active_generation_and_commits_journal_atomically(self):
        finalize = function_body("finalize_preview_claim_transfer")
        self.assertIn("t.status<>'preparing'", finalize)
        self.assertIn("t.claim_token is distinct from p_claim_token", finalize)
        self.assertIn("t.generation is distinct from p_generation", finalize)
        self.assertIn("d.claim_lease_token is distinct from p_claim_token", finalize)
        self.assertIn("d.claim_lease_generation is distinct from p_generation", finalize)
        self.assertIn("d.claim_lease_expires_at<=clock_timestamp()", finalize)
        self.assertIn("set status='committed',updated_at=clock_timestamp(),committed_at=clock_timestamp()", finalize)
        self.assertIn("d.claimed_user_id is distinct from auth.uid()", finalize)
        self.assertIn("d.claimed_memorial_id is distinct from t.memorial_id", finalize)

    def test_legacy_claim_rpc_is_revoked_and_route_uses_journal_generation(self):
        revoke = "revoke all on function public.claim_preview_draft(uuid,uuid,text,uuid) from public,anon,authenticated;"
        self.assertIn(revoke, MIGRATION)
        self.assertNotIn("grant execute on function public.claim_preview_draft(uuid,uuid,text,uuid) to authenticated", MIGRATION)
        self.assertNotIn('rpc("claim_preview_draft"', ROUTE)
        self.assertLess(ROUTE.index('rpc("begin_preview_claim_transfer"'), ROUTE.index('.storage.from("memorial-uploads").upload(destination, blob'))
        self.assertGreaterEqual(ROUTE.count("p_generation: transferGeneration"), 4)
        self.assertIn("Number.isSafeInteger(leaseGeneration)", ROUTE)
        self.assertIn("Number(transfer.generation) !== transferGeneration", ROUTE)
        self.assertIn("resume_preview_claim_transfer", ROUTE)


    def test_transfer_journal_survives_auth_user_deletion(self):
        # The transfer journal is evidence for late Storage writes. It must not
        # cascade away with auth.users; user_id remains an opaque historical UUID.
        normalized_migration = " ".join(MIGRATION_038.split())
        self.assertIn(
            "alter table public.preview_claim_transfers drop constraint if exists preview_claim_transfers_user_id_fkey;",
            normalized_migration,
        )
        self.assertNotIn("references auth.users", MIGRATION_038)
        self.assertNotIn("on delete cascade", MIGRATION_038)
        self.assertIn("historical actor identifier", MIGRATION_038)


    def test_transfer_and_item_journal_rows_cannot_be_deleted_or_cascaded(self):
        normalized = " ".join(MIGRATION_039.split())
        self.assertIn(
            "alter table public.preview_claim_transfer_items add constraint preview_claim_transfer_items_transfer_id_fkey foreign key (transfer_id) references public.preview_claim_transfers(id) on delete restrict;",
            normalized,
        )
        self.assertIn("before delete on public.preview_claim_transfers", normalized)
        self.assertIn("before delete on public.preview_claim_transfer_items", normalized)
        self.assertIn("raise exception 'preview_claim_journal_delete_forbidden'", normalized)

    def test_draft_and_source_photo_deletion_do_not_cascade_to_journal_snapshot(self):
        transfer_table = MIGRATION.split("create table if not exists public.preview_claim_transfers (", 1)[1].split("\n);", 1)[0]
        item_table = MIGRATION.split("create table if not exists public.preview_claim_transfer_items (", 1)[1].split("\n);", 1)[0]
        self.assertNotRegex(transfer_table, r"draft_id[^,]*references\s+public\.preview_drafts")
        self.assertNotRegex(item_table, r"photo_id[^,]*references\s+public\.preview_draft_photos")


    def test_transfer_snapshot_identity_and_terminal_states_are_immutable(self):
        normalized = " ".join(MIGRATION_040.split())
        self.assertIn("before update on public.preview_claim_transfers", normalized)
        self.assertIn("before update on public.preview_claim_transfer_items", normalized)
        self.assertIn("preview_claim_transfer_snapshot_guard", normalized)
        self.assertIn("preview_claim_transfer_item_snapshot_guard", normalized)
        for field in ("draft_id", "user_id", "memorial_id", "claim_token", "generation", "source_photo_count", "created_at"):
            self.assertIn(f"new.{field} is distinct from old.{field}", normalized)
        self.assertIn("old.status <> 'preparing'", normalized)
        self.assertIn("new.status not in ('committed', 'quarantined')", normalized)
        self.assertIn("new.updated_at := greatest(new.updated_at, new.committed_at)", normalized)
        self.assertIn("old.status <> 'preparing'", normalized)
        self.assertIn("new.status <> 'uploading'", normalized)
        self.assertIn("new.status not in ('uploaded', 'ambiguous')", normalized)
        self.assertIn("new.status not in ('uploaded', 'ambiguous')", normalized)

    def test_item_snapshot_identity_cannot_be_rewritten(self):
        normalized = " ".join(MIGRATION_040.split())
        for field in ("transfer_id", "photo_id", "source_storage_path", "destination_storage_path", "mime_type", "byte_size", "sort_order", "created_at"):
            self.assertIn(f"new.{field} is distinct from old.{field}", normalized)

    def test_quarantined_transfer_resume_preserves_identity_and_requires_exact_photo_snapshot(self):
        self.assertIn("old.status='quarantined'", MIGRATION_049)
        self.assertIn("new.status<>'preparing'", MIGRATION_049)
        self.assertIn("new.generation<=old.generation", MIGRATION_049)
        self.assertIn("p.storage_path<>i.source_storage_path", MIGRATION_049)
        self.assertIn("p.mime_type<>i.mime_type", MIGRATION_049)
        self.assertIn("p.byte_size<>i.byte_size", MIGRATION_049)
        self.assertIn("p.sort_order<>i.sort_order", MIGRATION_049)
        self.assertIn("status in ('reserved','ambiguous')", MIGRATION_049)
        self.assertIn("resume_preview_claim_transfer", ROUTE)
        self.assertIn("samePhotoBytes(storedBytes, submittedBytes)", ROUTE)
        self.assertIn('if (item.status === "uploaded") continue', ROUTE)
        self.assertIn("upsert: false", ROUTE)

    def test_journal_state_machine_is_limited_to_preparing_committed_quarantined(self):
        self.assertRegex(MIGRATION, r"status text not null check\(status in \('preparing','committed','quarantined'\)\)")
        self.assertRegex(MIGRATION, r"check\(\(status='committed' and committed_at is not null\) or \(status<>'committed' and committed_at is null\)\)")
        begin = function_body("begin_preview_claim_transfer")
        quarantine = function_body("quarantine_preview_claim_transfer")
        finalize = function_body("finalize_preview_claim_transfer")
        self.assertIn("status='quarantined'", begin)
        self.assertIn("status='quarantined'", quarantine)
        self.assertIn("status='committed'", finalize)


if __name__ == "__main__":
    unittest.main(verbosity=2)
