import unittest
from pathlib import Path

from workers.preview_cleanup import cleanup_expired_preview_drafts

ROOT = Path(__file__).resolve().parents[2]


_MISSING = object()


class Response:
    def __init__(self, data=_MISSING, error=None):
        self.data = [] if data is _MISSING else data
        self.error = error


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.operation = [], "select"
        self.negated = False

    def select(self, *args): return self
    @property
    def not_(self): self.negated = True; return self
    def is_(self, *args): self.filters.append(("is", args)); return self
    def eq(self, *args): self.filters.append(("eq", args)); return self
    def limit(self, value): return self
    def delete(self): self.operation = "delete"; return self
    def execute(self):
        if self.table == "preview_draft_photos" and self.operation == "select":
            if self.db.photo_metadata_none:
                return Response(data=None)
            if self.db.photo_metadata_malformed:
                return Response(data=[{"storage_path": None}])
            return Response([{"storage_path": "draft-1/a.jpg"}, {"storage_path": "draft-1/b.png"}])
        if self.table == "preview_drafts" and self.negated:
            return Response(data=None) if self.db.remnant_metadata_none else Response(self.db.remnant_rows, self.db.remnant_select_error)
        if self.table == "preview_draft_photos" and self.operation == "delete":
            self.db.events.append("claimed_photo_rows.delete")
            return Response(error=self.db.remnant_delete_error)
        return Response()


class RpcCall:
    def __init__(self, db, name, args): self.db, self.name, self.args = db, name, args
    def execute(self):
        self.db.calls.append((self.name, self.args))
        if self.name == "claim_expired_preview_drafts":
            return Response(self.db.claimed_rows, self.db.claim_error)
        if self.name == "complete_expired_preview_draft_cleanup":
            self.db.events.append("lease.complete")
            return Response(self.db.complete_result, self.db.complete_error)
        if self.name == "release_expired_preview_draft_cleanup":
            self.db.events.append("lease.release")
            return Response(True)
        raise AssertionError("Unexpected RPC: " + self.name)


class Bucket:
    def __init__(self, db): self.db = db
    def remove(self, paths):
        self.db.removed.extend(paths)
        self.db.events.append("storage.remove")
        return Response(None if self.db.storage_none else paths, RuntimeError("storage unavailable") if self.db.storage_error else None)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, name):
        self.db.bucket_name = name
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, complete_error=False, complete_result=True, claim_error=None,
                 claimed_rows=None, remnant_rows=None, remnant_select_error=None, remnant_delete_error=None,
                 photo_metadata_none=False, photo_metadata_malformed=False, remnant_metadata_none=False, storage_none=False):
        self.storage_error, self.complete_error = storage_error, complete_error
        self.complete_result, self.claim_error = complete_result, claim_error
        self.claimed_rows = [{"draft_id": "draft-1", "lease_token": "lease-1"}] if claimed_rows is None else claimed_rows
        self.remnant_rows = [] if remnant_rows is None else remnant_rows
        self.remnant_select_error, self.remnant_delete_error = remnant_select_error, remnant_delete_error
        self.photo_metadata_none = photo_metadata_none
        self.photo_metadata_malformed = photo_metadata_malformed
        self.remnant_metadata_none = remnant_metadata_none
        self.storage_none = storage_none
        self.removed, self.calls, self.events = [], [], []
        self.storage, self.bucket_name = Storage(self), None
    def table(self, name): return Query(self, name)
    def rpc(self, name, args): return RpcCall(self, name, args)


class PreviewCleanupTests(unittest.TestCase):
    def test_claims_before_storage_and_completes_with_fencing_token(self):
        db = Database()
        self.assertEqual(cleanup_expired_preview_drafts(db, limit=25), 1)
        self.assertEqual(db.bucket_name, "memorial-preview-temp")
        self.assertEqual(db.removed, ["draft-1/a.jpg", "draft-1/b.png"])
        self.assertEqual([name for name, _ in db.calls], [
            "claim_expired_preview_drafts", "complete_expired_preview_draft_cleanup"
        ])
        self.assertEqual(db.calls[0][1], {"p_limit": 25})
        self.assertEqual(db.calls[1][1], {"p_draft_id": "draft-1", "p_lease_token": "lease-1"})
        self.assertLess(db.events.index("storage.remove"), db.events.index("lease.complete"))

    def test_storage_failure_releases_only_current_lease(self):
        db = Database(storage_error=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.calls[-1][0], "release_expired_preview_draft_cleanup")
        self.assertEqual(db.calls[-1][1]["p_lease_token"], "lease-1")
        self.assertNotIn("lease.complete", db.events)

    def test_completion_failure_keeps_reference_for_expiry_reconciliation(self):
        db = Database(complete_error=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, ["draft-1/a.jpg", "draft-1/b.png"])
        self.assertNotIn("lease.release", db.events)

    def test_stale_or_unconfirmed_lease_is_not_reported_as_removed(self):
        db = Database(complete_result=False)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)

    def test_claim_rpc_failure_fails_closed_without_storage_delete(self):
        db = Database(claim_error=RuntimeError("RPC unavailable"))
        with self.assertRaises(RuntimeError):
            cleanup_expired_preview_drafts(db)
        self.assertEqual(db.removed, [])

    def test_batch_limit_is_bounded(self):
        for invalid in (0, -1, 501):
            with self.subTest(limit=invalid), self.assertRaises(ValueError):
                cleanup_expired_preview_drafts(Database(), limit=invalid)

    def test_cleanup_migration_serializes_claim_upload_and_stale_completion(self):
        migration = (ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text()
        normalized = " ".join(migration.lower().split())
        for marker in (
            "for update skip locked",
            "cleanup_lease_token = gen_random_uuid()",
            "cleanup_lease_token = p_lease_token",
            "cleanup_lease_token is null",
            "claim_lease_token is null",
            "p_claim_token is null",
            "preview_draft_cleanup_in_progress",
            "interval '15 minutes'",
            "revoke all on function public.claim_expired_preview_drafts",
            "grant execute on function public.claim_expired_preview_drafts",
        ):
            self.assertIn(marker, normalized)

    def test_claim_and_upload_helpers_fail_closed_when_cleanup_lease_exists(self):
        helper = (ROOT / "src/lib/preview-drafts.ts").read_text()
        migration = (ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text()
        self.assertIn("data.cleanup_lease_token", helper)
        self.assertIn("data.claim_lease_token", helper)
        claim_route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        self.assertIn("reserve_preview_draft_claim", claim_route)
        self.assertIn("p_claim_token: claimToken", claim_route)
        self.assertLess(claim_route.index("reserve_preview_draft_claim"), claim_route.index(".download(photo.storage_path)"))
        self.assertIn("export const maxDuration = 300", claim_route)
        self.assertIn("cleanup_lease_token is null", migration)
        self.assertIn("PREVIEW_DRAFT_CLEANUP_IN_PROGRESS", migration)

    def test_claimed_remnant_metadata_read_error_fails_closed_before_storage(self):
        db = Database(claimed_rows=[], remnant_select_error=RuntimeError("metadata read failed"))
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIMED_PHOTO_METADATA_READ_FAILED"):
            cleanup_expired_preview_drafts(db)
        self.assertEqual(db.removed, [])

    def test_claimed_remnant_metadata_delete_error_is_not_reported_as_removed(self):
        db = Database(
            claimed_rows=[],
            remnant_rows=[{"id": "claimed-1", "preview_draft_photos": [{"storage_path": "draft-claimed/a.jpg"}]}],
            remnant_delete_error=RuntimeError("metadata delete failed"),
        )
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, ["draft-claimed/a.jpg"])
        self.assertIn("claimed_photo_rows.delete", db.events)

    def test_ambiguous_preview_upload_keeps_storage_reference_until_expiry_cleanup(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text()
        migration = " ".join((ROOT / "supabase/migrations/031_preview_photo_upload_fencing.sql").read_text().lower().split())
        catch = route.split("} catch {", 1)[1]
        self.assertIn('rpc("finalize_preview_photo_upload"', route)
        self.assertIn('rpc("release_preview_photo"', catch)
        self.assertNotIn(".storage.from(PREVIEW_BUCKET).remove", catch)
        self.assertIn("upload_status='deleting'", migration)
        self.assertIn("from public.preview_draft_photos where draft_id=p_draft_id and upload_status <> 'ready'", migration)
        self.assertIn("upload_status='ready'", migration)
        self.assertIn("upload_status='pending'", migration)
        self.assertIn("expired-draft cleanup owns the eventual remove", migration)


    def test_preview_claim_tracks_destination_before_ambiguous_storage_upload(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        upload = route.index('.storage.from("memorial-uploads").upload(destination, blob')
        track = route.index("destinations.push(destination)")
        self.assertLess(track, upload)
        catch = route.split("} catch (error) {", 1)[1]
        self.assertIn('admin.storage.from("memorial-uploads").remove(destinations)', catch)
        self.assertIn("safeToCompensate && !claimCommitted", catch)
        self.assertIn('const memorialId = crypto.randomUUID()', route)
        self.assertIn('`${user.id}/${memorialId}/${photo.id}.${extension}`', route)

    def test_preview_claim_and_upload_finalization_share_draft_lock(self):
        migration = (ROOT / "supabase/migrations/031_preview_photo_upload_fencing.sql").read_text().lower()
        finalize = migration.split("create or replace function public.finalize_preview_photo_upload", 1)[1].split("create or replace function public.release_preview_photo", 1)[0]
        claim = migration.split("create or replace function public.claim_preview_draft", 1)[1].split("revoke all on function", 1)[0]
        self.assertIn("for update of d", finalize)
        self.assertIn("cleanup_lease_token is not null", finalize)
        self.assertIn("claim_lease_token is not null", finalize)
        self.assertIn("from public.preview_drafts where id=p_draft_id for update", claim)
        self.assertLess(claim.index("upload_status <> 'ready'"), claim.index("insert into public.memorials"))
        self.assertIn("where draft_id=p_draft_id and upload_status='ready'", claim)



    def test_null_storage_remove_response_does_not_complete_and_releases_lease(self):
        db = Database(storage_none=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, ["draft-1/a.jpg", "draft-1/b.png"])
        self.assertNotIn("lease.complete", db.events)
        self.assertIn("lease.release", db.events)

    def test_missing_claimed_remnant_photo_metadata_is_not_treated_as_empty(self):
        db = Database(claimed_rows=[], remnant_rows=[{"id": "claimed-1"}])
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, [])

    def test_null_photo_metadata_does_not_complete_or_delete_draft(self):
        db = Database(photo_metadata_none=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, [])
        self.assertNotIn("lease.complete", db.events)
        self.assertNotIn("lease.release", db.events)

    def test_malformed_photo_metadata_does_not_complete_or_delete_draft(self):
        db = Database(photo_metadata_malformed=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, [])
        self.assertNotIn("lease.complete", db.events)

    def test_null_claimed_remnant_metadata_fails_closed(self):
        db = Database(claimed_rows=[], remnant_metadata_none=True)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIMED_PHOTO_METADATA_INVALID"):
            cleanup_expired_preview_drafts(db)
        self.assertEqual(db.removed, [])


    def test_ambiguous_claim_rpc_outcome_preserves_destination_objects_until_reconciliation(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        normalized = " ".join(route.split())
        rpc_start = normalized.index('userClient.rpc("claim_preview_draft"')
        guard = normalized.rfind("safeToCompensate = false", 0, rpc_start)
        reconcile = normalized.index('admin.from("preview_drafts") .select("claimed_user_id,claimed_memorial_id")', rpc_start)
        reconcile_error = normalized.index("if (reconcileError)", reconcile)
        compensate = normalized.index('admin.storage.from("memorial-uploads").remove(destinations)', reconcile_error)
        self.assertGreaterEqual(guard, 0)
        self.assertLess(guard, rpc_start)
        self.assertLess(reconcile, reconcile_error)
        self.assertLess(reconcile_error, compensate)
        self.assertIn("Tus archivos privados se conservaron", normalized[reconcile_error:compensate])

    def test_preview_claim_has_no_durable_transfer_journal_before_storage_copy(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        migration = (ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text().lower()
        upload = route.index('.storage.from("memorial-uploads").upload(destination, blob')
        claim_rpc = route.index('userClient.rpc("claim_preview_draft"')
        self.assertLess(upload, claim_rpc)
        self.assertNotIn("preview_claim_transfers", migration)
        self.assertIn("destinations.push(destination)", route)
        # Explicit known limitation: attempted paths are process-memory state until
        # claim_preview_draft commits media_items; this test prevents claiming a
        # durable transfer journal exists in the current schema.


    def test_durable_preview_claim_journal_is_blocked_until_route_workflow_can_run(self):
        migration_paths = sorted((ROOT / "supabase/migrations").glob("035*preview*claim*"))
        self.assertEqual(migration_paths, [], "Do not add an inert journal migration without route integration")
        claim_route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        self.assertNotIn('rpc("reserve_preview_claim_transfer"', claim_route)
        self.assertNotIn('rpc("register_preview_claim_destination"', claim_route)
        self.assertNotIn('rpc("finalize_preview_claim_transfer"', claim_route)

        preview_workflow = (ROOT / ".github/workflows/preview-tests.yml").read_text()
        self.assertIn('"src/app/api/preview-drafts/**"', preview_workflow)
        static_workflow = (ROOT / ".github/workflows/docker-runtime-contract.yml").read_text()
        self.assertIn('"workers/tests/test_preview_cleanup.py"', static_workflow)

    def test_existing_claim_transaction_only_creates_media_references_after_storage_copy(self):
        migration = (ROOT / "supabase/migrations/031_preview_photo_upload_fencing.sql").read_text().lower()
        claim = migration.split("create or replace function public.claim_preview_draft", 1)[1]
        media_insert = claim.index("insert into public.media_items")
        draft_update = claim.index("update public.preview_drafts")
        self.assertLess(media_insert, draft_update)
        self.assertIn("from public.preview_draft_photos where draft_id=p_draft_id and upload_status='ready'", claim)
        self.assertNotIn("preview_claim_transfer", migration)


    def test_claim_lease_is_a_single_expiring_token_without_durable_attempt_generation(self):
        migration = " ".join((ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text().lower().split())
        self.assertIn("claim_lease_token uuid", migration)
        self.assertIn("claim_lease_expires_at timestamptz", migration)
        self.assertIn("claim_lease_expires_at = clock_timestamp() + interval '15 minutes'", migration)
        self.assertIn("claim_lease_token = p_claim_token", migration)
        self.assertNotIn("claim_lease_generation", migration)
        self.assertNotIn("preview_claim_transfers", migration)

    def test_expired_claim_attempt_has_no_durable_destination_inventory_or_storage_fence(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        migration = (ROOT / "supabase/migrations/031_preview_photo_upload_fencing.sql").read_text().lower()
        normalized = " ".join(route.split())
        self.assertIn("const destinations: string[] = []", route)
        self.assertIn("destinations.push(destination)", route)
        self.assertIn("const memorialId = crypto.randomUUID()", route)
        self.assertIn("safeToCompensate && !claimCommitted", route)
        self.assertNotIn("preview_claim_transfer_items", migration)
        self.assertNotIn("register_preview_claim_destination", normalized)
        self.assertNotIn("finalize_preview_claim_transfer", normalized)

    def test_claim_transfer_cannot_be_safely_fixed_by_migration_without_route_protocol(self):
        workflow = (ROOT / ".github/workflows/preview-tests.yml").read_text()
        self.assertIn('"src/app/api/preview-drafts/**"', workflow)
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        self.assertIn('userClient.rpc("reserve_preview_draft_claim"', route)
        self.assertIn('userClient.rpc("claim_preview_draft"', route)
        self.assertNotIn('userClient.rpc("reserve_preview_claim_transfer"', route)

if __name__ == "__main__":
    unittest.main(verbosity=2)
