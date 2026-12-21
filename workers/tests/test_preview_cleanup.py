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
        if self.table == "preview_claim_transfers" and self.operation == "select":
            self.db.events.append("claim_journal.select")
            draft_filter = next((args[1] for op, args in self.filters if op == "eq" and args[0] == "draft_id"), None)
            return Response([row for row in self.db.transfer_rows if row.get("draft_id") == draft_filter])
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
        if self.db.storage_none:
            return Response(None)
        for index, path in enumerate(paths):
            if self.db.storage_error or (self.db.storage_partial and index == len(paths) - 1):
                continue
            self.db.storage_objects.discard(path)
        if self.db.storage_lost_response:
            raise RuntimeError("response lost after delete")
        return Response(paths, RuntimeError("storage unavailable") if self.db.storage_error else None)
    def list(self, folder, options):
        self.db.events.append("storage.list")
        if self.db.storage_list_error:
            return Response(error=RuntimeError("list unavailable"))
        filename = options["search"]
        matches = [
            {"name": path.rsplit("/", 1)[-1]}
            for path in sorted(self.db.storage_objects)
            if path.rsplit("/", 1)[0] == folder and filename in path.rsplit("/", 1)[-1]
        ]
        return Response(matches)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, name):
        self.db.bucket_name = name
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, complete_error=False, complete_result=True, claim_error=None,
                 claimed_rows=None, remnant_rows=None, remnant_select_error=None, remnant_delete_error=None,
                 photo_metadata_none=False, photo_metadata_malformed=False, remnant_metadata_none=False, storage_none=False,
                 transfer_rows=None, storage_partial=False, storage_lost_response=False, storage_list_error=False):
        self.storage_error, self.complete_error = storage_error, complete_error
        self.complete_result, self.claim_error = complete_result, claim_error
        self.claimed_rows = [{"draft_id": "draft-1", "lease_token": "lease-1"}] if claimed_rows is None else claimed_rows
        self.remnant_rows = [] if remnant_rows is None else remnant_rows
        self.remnant_select_error, self.remnant_delete_error = remnant_select_error, remnant_delete_error
        self.photo_metadata_none = photo_metadata_none
        self.photo_metadata_malformed = photo_metadata_malformed
        self.remnant_metadata_none = remnant_metadata_none
        self.storage_none = storage_none
        self.storage_partial = storage_partial
        self.storage_lost_response = storage_lost_response
        self.storage_list_error = storage_list_error
        self.storage_objects = {"draft-1/a.jpg", "draft-1/b.png"}
        self.transfer_rows = [] if transfer_rows is None else transfer_rows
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

    def test_partial_storage_removal_keeps_durable_draft_and_releases_lease(self):
        db = Database(storage_partial=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertNotIn("lease.complete", db.events)
        self.assertIn("lease.release", db.events)
        self.assertEqual(db.storage_objects, {"draft-1/b.png"})

    def test_partial_removal_can_be_retried_without_losing_metadata(self):
        db = Database(storage_partial=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        db.storage_partial = False
        self.assertEqual(cleanup_expired_preview_drafts(db), 1)
        self.assertEqual(db.storage_objects, set())
        self.assertEqual([name for name, _ in db.calls].count("complete_expired_preview_draft_cleanup"), 1)

    def test_lost_remove_response_is_reconciled_by_exact_storage_listing(self):
        db = Database(storage_lost_response=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 1)
        self.assertEqual(db.storage_objects, set())
        self.assertIn("lease.complete", db.events)

    def test_storage_listing_failure_keeps_durable_draft(self):
        db = Database(storage_list_error=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertNotIn("lease.complete", db.events)
        self.assertIn("lease.release", db.events)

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
        self.assertIn("isPreviewClaimLeaseActive", helper)
        self.assertIn("data?.claim_lease_token", helper)
        self.assertIn("claim_lease_expires_at", helper)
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

    def test_claimed_remnant_rows_are_deleted_only_after_exact_storage_absence(self):
        db = Database(
            claimed_rows=[],
            remnant_rows=[{"id": "claimed-1", "preview_draft_photos": [{"storage_path": "draft-claimed/a.jpg"}]}],
            storage_partial=True,
        )
        db.storage_objects.add("draft-claimed/a.jpg")
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertNotIn("claimed_photo_rows.delete", db.events)

    def test_claimed_remnant_metadata_delete_error_is_not_reported_as_removed(self):
        db = Database(
            claimed_rows=[],
            remnant_rows=[{"id": "claimed-1", "preview_draft_photos": [{"storage_path": "draft-claimed/a.jpg"}]}],
            remnant_delete_error=RuntimeError("metadata delete failed"),
        )
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, ["draft-claimed/a.jpg"])
        self.assertIn("claimed_photo_rows.delete", db.events)

    def test_preview_photo_reservation_is_released_only_before_storage_upload_starts(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text()
        catch = route.split("} catch {", 1)[1]
        upload_start = route.index("storageUploadStarted = true;")
        upload_call = route.index(".upload(activeStoragePath, file")
        release_guard = "if (admin && reservedId && !storageUploadStarted && !reusedPendingReservation)"
        self.assertLess(upload_start, upload_call)
        self.assertIn(release_guard, catch)
        self.assertIn('rpc("release_preview_photo"', catch)
        self.assertNotIn(".storage.from(PREVIEW_BUCKET).remove", catch)

    def test_ambiguous_preview_upload_keeps_durable_reference_for_expiry_cleanup(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text()
        migration = " ".join((ROOT / "supabase/migrations/031_preview_photo_upload_fencing.sql").read_text().lower().split())
        worker = (ROOT / "workers/preview_cleanup.py").read_text()
        catch = route.split("} catch {", 1)[1]
        self.assertIn("storageUploadStarted = true;", route)
        self.assertIn("provider timeout/error is ambiguous", catch)
        self.assertIn("durable storage_path", catch)
        self.assertIn("upload_status='pending'", migration)
        self.assertIn("upload_status='deleting'", migration)
        self.assertIn("expired-draft cleanup owns the eventual remove", migration)
        self.assertIn('.select("storage_path")', worker)
        self.assertIn("_remove_and_confirm_absent(db.storage.from_(BUCKET), paths)", worker)
        self.assertIn("complete_expired_preview_draft_cleanup", worker)
        self.assertIn("_remove_and_confirm_absent", worker)
        self.assertIn('bucket.list(folder, {"limit": 1000, "search": filename})', worker)

    def test_preview_draft_get_signs_only_finalized_photos_and_reports_pending_count(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/route.ts").read_text()
        self.assertIn('upload_status").eq("draft_id", params.id)', route)
        self.assertIn('photo.upload_status !== "ready"', route)
        self.assertIn('photo.upload_status !== "ready"', route)
        self.assertIn("pending_photo_count: pendingPhotoCount", route)
        self.assertIn("readyPhotos.map(async photo", route)
        self.assertNotIn("photoRows.map(async photo", route)

    def test_pending_preview_photo_retry_reuses_path_and_verifies_exact_storage_bytes(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text()
        self.assertIn('.select("id,storage_path,mime_type,byte_size,sort_order,upload_status")', route)
        self.assertIn('.eq("draft_id", params.id).order("sort_order")', route)
        self.assertIn("const pending = nonReadyRows[0]", route)
        self.assertIn("reusedPendingReservation = true", route)
        self.assertIn(".download(pendingStoragePath)", route)
        self.assertIn(".download(activeStoragePath)", route)
        self.assertIn("samePhotoBytes(storedBytes, submittedBytes)", route)
        self.assertIn("upsert: false", route)
        self.assertIn("!storageUploadStarted && !reusedPendingReservation", route)
        self.assertIn('rpc("finalize_preview_photo_upload"', route)



    def test_preview_claim_registers_durable_destinations_before_storage_upload(self):
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        migration = (ROOT / "supabase/migrations/036_durable_preview_claim_transfer_journal.sql").read_text().lower()
        upload = route.index('.storage.from("memorial-uploads").upload(destination, blob')
        resume = route.index('rpc("resume_preview_claim_transfer"')
        register = route.index('rpc("begin_preview_claim_transfer"')
        mark = route.index('rpc("mark_preview_claim_item_uploading"')
        self.assertLess(resume, register)
        self.assertLess(register, mark)
        self.assertLess(mark, upload)
        self.assertIn("preview_claim_transfers", migration)
        self.assertIn("preview_claim_transfer_items", migration)
        self.assertIn("destination_storage_path", migration)
        self.assertIn("status='quarantined'", migration)
        self.assertIn('rpc("quarantine_preview_claim_transfer"', route)
        self.assertNotIn('.storage.from("memorial-uploads").remove', route)
        self.assertIn('memorialId = crypto.randomUUID()', route)
        self.assertIn("samePhotoBytes(storedBytes, submittedBytes)", route)
        self.assertIn('if (item.status === "uploaded") continue', route)
        self.assertIn("upsert: false", route)
        resume_migration = (ROOT / "supabase/migrations/049_resume_quarantined_preview_claim_transfers.sql").read_text().lower()
        self.assertIn("new.status<>'preparing'", resume_migration)
        self.assertIn("new.generation<=old.generation", resume_migration)
        self.assertIn("p.storage_path<>i.source_storage_path", resume_migration)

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


    def test_preview_claim_transfer_journal_is_integrated_and_fail_closed(self):
        migration = (ROOT / "supabase/migrations/036_durable_preview_claim_transfer_journal.sql").read_text().lower()
        route = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text()
        for marker in ("claim_lease_generation", "preview_claim_transfers", "preview_claim_transfer_items",
                       "begin_preview_claim_transfer", "mark_preview_claim_item_uploading",
                       "ack_preview_claim_item_upload", "quarantine_preview_claim_transfer",
                       "finalize_preview_claim_transfer", "for update", "status='quarantined'"):
            self.assertIn(marker, migration)
        self.assertIn('rpc("begin_preview_claim_transfer"', route)
        self.assertIn('rpc("mark_preview_claim_item_uploading"', route)
        self.assertIn('rpc("ack_preview_claim_item_upload"', route)
        self.assertIn('rpc("finalize_preview_claim_transfer"', route)
        self.assertIn('rpc("quarantine_preview_claim_transfer"', route)
        self.assertNotIn('rpc("claim_preview_draft"', route)
        self.assertNotIn('.storage.from("memorial-uploads").remove', route)
        self.assertLess(route.index('rpc("begin_preview_claim_transfer"'), route.index('.storage.from("memorial-uploads").upload'))

    def test_durable_claim_finalization_atomically_commits_media_and_transfer_journal(self):
        migration = (ROOT / "supabase/migrations/036_durable_preview_claim_transfer_journal.sql").read_text().lower()
        claim = migration.split("create or replace function public.finalize_preview_claim_transfer", 1)[1]
        media_insert = claim.index("insert into public.media_items")
        draft_update = claim.index("update public.preview_drafts")
        transfer_commit = claim.index("update public.preview_claim_transfers set status='committed'")
        self.assertLess(media_insert, draft_update)
        self.assertLess(draft_update, transfer_commit)
        self.assertIn("where i.transfer_id=p_transfer_id and i.status='uploaded'", claim)
        self.assertIn("revoke all on function public.claim_preview_draft", migration)
        self.assertIn("d.claimed_user_id is distinct from auth.uid()", claim)
        self.assertIn("t.claim_token is distinct from p_claim_token", claim)

    def test_durable_claim_journal_preserves_source_photos_and_releases_cleanup_lease(self):
        for status in ("preparing", "quarantined", "committed"):
            with self.subTest(status=status):
                db = Database(transfer_rows=[{"id": "transfer-1", "draft_id": "draft-1", "status": status}])
                self.assertEqual(cleanup_expired_preview_drafts(db), 0)
                self.assertEqual(db.removed, [])
                self.assertNotIn("storage.remove", db.events)
                self.assertIn("claim_journal.select", db.events)
                self.assertEqual(db.calls[-1][0], "release_expired_preview_draft_cleanup")
                self.assertNotIn("lease.complete", db.events)

    def test_claim_journal_read_error_fails_closed_before_source_metadata_or_storage(self):
        db = Database(transfer_rows=None)
        original_table = db.table
        class BrokenJournalQuery:
            def select(self, *args): return self
            def eq(self, *args): return self
            def execute(self): return Response(data=None, error=RuntimeError("read failed"))
        db.table = lambda name: BrokenJournalQuery() if name == "preview_claim_transfers" else original_table(name)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.removed, [])
        self.assertNotIn("storage.remove", db.events)
        self.assertNotIn("lease.complete", db.events)

    def test_cleanup_v037_guards_both_claim_and_completion_against_any_journal(self):
        migration = " ".join((ROOT / "supabase/migrations/037_guard_preview_cleanup_against_claim_journal.sql").read_text().lower().split())
        self.assertGreaterEqual(migration.count("not exists ( select 1 from public.preview_claim_transfers"), 2)
        self.assertIn("where t.draft_id = d.id", migration)
        self.assertIn("where t.draft_id = p_draft_id", migration)
        self.assertIn("revoke all on function public.claim_expired_preview_drafts", migration)
        self.assertIn("grant execute on function public.claim_expired_preview_drafts", migration)


if __name__ == "__main__":
    unittest.main(verbosity=2)
