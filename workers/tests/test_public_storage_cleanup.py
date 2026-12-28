import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
from datetime import datetime, timedelta, timezone

from workers.public_storage_cleanup import BUCKET, cleanup_pending_public_storage


class Result:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Bucket:
    def __init__(self, db): self.db = db
    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.storage_error: raise RuntimeError("storage failed")
        if not self.db.storage_partial and not self.db.storage_none:
            for path in paths:
                self.db.storage_objects.discard(path)
        if self.db.storage_lost_response:
            raise RuntimeError("response lost after delete")
        return Result(data=None if self.db.storage_none else paths)

    def list(self, folder, options):
        if self.db.storage_list_error:
            return Result(error=RuntimeError("storage list failed"))
        filename = options["search"]
        matches = [
            {"name": path.rsplit("/", 1)[-1]}
            for path in sorted(self.db.storage_objects)
            if path.rsplit("/", 1)[0] == folder and filename in path.rsplit("/", 1)[-1]
        ]
        return Result(data=matches)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class RpcCall:
    def __init__(self, callback): self.callback = callback
    def execute(self): return self.callback()


class Database:
    def __init__(self, storage_error=False, complete_error=False, complete_false=False, claim_error=False, complete_response_error=False, storage_none=False, storage_partial=False, storage_lost_response=False, storage_list_error=False):
        self.storage_error, self.complete_error, self.complete_false = storage_error, complete_error, complete_false
        self.claim_error, self.complete_response_error = claim_error, complete_response_error
        self.storage_none = storage_none
        self.storage_partial = storage_partial
        self.storage_lost_response = storage_lost_response
        self.storage_list_error = storage_list_error
        self.storage_objects = {"private/path-not-for-logs.jpg"}
        self.rows = [{
            "media_id": "row-1", "storage_path": "private/path-not-for-logs.jpg",
            "lease_token": "lease-1",
            "requested_at": (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat(),
        }]
        self.removed, self.calls = [], []
        self.reference_present = True
        self.storage = Storage(self)

    def rpc(self, name, args):
        self.calls.append((name, args))
        def execute():
            if name == "claim_pending_public_storage_cleanup":
                return Result(data=self.rows, error=RuntimeError("claim failed") if self.claim_error else None)
            if name == "release_public_storage_cleanup":
                return Result(data=True)
            if name == "complete_public_storage_cleanup":
                if self.complete_error: raise RuntimeError("database update failed")
                if self.complete_false or self.complete_response_error:
                    return Result(data=False if self.complete_false else True, error=RuntimeError("completion response lost") if self.complete_response_error else None)
                self.reference_present = False
                self.rows = []
                return Result(data=True)
            raise AssertionError("Unexpected RPC")
        return RpcCall(execute)


class PublicStorageCleanupTests(unittest.TestCase):
    def test_claims_then_removes_then_completes_with_lease_token(self):
        db = Database()
        metrics = cleanup_pending_public_storage(db, limit=25)
        self.assertEqual(db.bucket, BUCKET)
        self.assertEqual(db.removed, ["private/path-not-for-logs.jpg"])
        self.assertEqual([c[0] for c in db.calls], [
            "claim_pending_public_storage_cleanup", "complete_public_storage_cleanup",
        ])
        self.assertEqual(db.calls[1][1]["p_lease_token"], "lease-1")
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(metrics["failed"], 0)
        self.assertGreaterEqual(metrics["oldest_pending_hours"], 29)

    def test_storage_failure_releases_lease_for_backoff_retry(self):
        db = Database(storage_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_public_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_lease_token"], "lease-1")

    def test_database_completion_failure_keeps_reference_for_expired_lease_reconciliation(self):
        db = Database(complete_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.removed, ["private/path-not-for-logs.jpg"])
        self.assertEqual(db.calls[-1][0], "complete_public_storage_cleanup")

    def test_stale_or_unconfirmed_lease_is_not_reported_as_removed(self):
        db = Database(complete_false=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)


    def test_null_claim_response_fails_closed_without_storage_delete(self):
        db = Database()
        original_rpc = db.rpc
        def null_claim(name, args):
            if name == "claim_pending_public_storage_cleanup": return RpcCall(lambda: Result(data=None))
            return original_rpc(name, args)
        db.rpc = null_claim
        with self.assertRaisesRegex(RuntimeError, "PUBLIC_STORAGE_CLEANUP_CLAIM_INVALID"):
            cleanup_pending_public_storage(db)
        self.assertEqual(db.removed, [])

    def test_partial_storage_removal_keeps_reference_and_releases_lease(self):
        db = Database(storage_partial=True)
        first = cleanup_pending_public_storage(db)
        self.assertEqual(first["removed"], 0)
        self.assertEqual(first["failed"], 1)
        self.assertTrue(db.reference_present)
        self.assertIn("private/path-not-for-logs.jpg", db.storage_objects)
        self.assertEqual(db.calls[-1][0], "release_public_storage_cleanup")

    def test_partial_removal_can_be_retried_idempotently(self):
        db = Database(storage_partial=True)
        self.assertEqual(cleanup_pending_public_storage(db)["removed"], 0)
        db.storage_partial = False
        second = cleanup_pending_public_storage(db)
        self.assertEqual(second["removed"], 1)
        self.assertFalse(db.reference_present)
        self.assertEqual(db.storage_objects, set())

    def test_lost_storage_remove_response_is_reconciled_by_exact_listing(self):
        db = Database(storage_lost_response=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(metrics["failed"], 0)
        self.assertFalse(db.reference_present)
        self.assertEqual(db.storage_objects, set())
        self.assertEqual(db.calls[-1][0], "complete_public_storage_cleanup")

    def test_storage_listing_failure_keeps_reference_and_releases_lease(self):
        db = Database(storage_list_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertTrue(db.reference_present)
        self.assertEqual(db.calls[-1][0], "release_public_storage_cleanup")

    def test_exact_name_check_ignores_similarly_named_sibling_objects(self):
        db = Database()
        db.storage_objects.add("private/path-not-for-logs.jpg.backup")
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 1)
        self.assertFalse(db.reference_present)
        self.assertEqual(db.storage_objects, {"private/path-not-for-logs.jpg.backup"})

    def test_null_storage_remove_response_releases_lease_and_keeps_reference(self):
        db = Database(storage_none=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertTrue(db.reference_present)
        self.assertEqual(db.calls[-1][0], "release_public_storage_cleanup")

    def test_worker_confirms_exact_object_absence_before_token_fenced_completion(self):
        source = (ROOT / "workers/public_storage_cleanup.py").read_text()
        self.assertIn("_remove_and_confirm_absent", source)
        self.assertIn('bucket.list(folder, {"limit": 1000, "search": filename})', source)
        self.assertIn('if item["name"] == filename:', source)
        self.assertLess(source.index("_remove_and_confirm_absent(db.storage.from_(BUCKET), path)"),
                        source.index('"complete_public_storage_cleanup"'))

    def test_metrics_never_include_private_storage_paths_or_identifiers(self):
        metrics = cleanup_pending_public_storage(Database())
        self.assertNotIn("private/path-not-for-logs.jpg", repr(metrics))
        self.assertNotIn("row-1", repr(metrics))
        self.assertNotIn("lease-1", repr(metrics))

    def test_batch_limit_is_bounded(self):
        for invalid in (0, -1, 501):
            with self.subTest(limit=invalid), self.assertRaises(ValueError):
                cleanup_pending_public_storage(Database(), limit=invalid)

    def test_claim_rpc_failure_fails_closed_without_storage_delete(self):
        class MissingRpcDatabase(Database):
            def rpc(self, name, args):
                raise RuntimeError("function unavailable")
        db = MissingRpcDatabase()
        with self.assertRaises(RuntimeError):
            cleanup_pending_public_storage(db)
        self.assertEqual(db.removed, [])

    def test_expired_lease_can_be_reclaimed_but_old_token_cannot_complete(self):
        migration = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text()
        self.assertIn("public_storage_cleanup_lease_expires_at <= now()", migration)
        self.assertIn("public_storage_cleanup_lease_token = p_lease_token", migration)
        self.assertIn("for update skip locked", migration)
        self.assertIn("public_storage_cleanup_lease_token = gen_random_uuid()", migration)

    def test_cleanup_lease_cannot_be_bypassed_by_replacing_the_object_path(self):
        migration = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text()
        self.assertIn("old.public_storage_cleanup_lease_token is not null", migration)
        self.assertIn("new.public_storage_path is distinct from old.public_storage_path", migration)
        self.assertIn("raise exception 'PUBLIC_STORAGE_CLEANUP_IN_PROGRESS'", migration)
        self.assertIn("current_setting('inmemori.public_storage_cleanup_completion', true)", migration)
        self.assertIn("set_config('inmemori.public_storage_cleanup_completion', 'on', true)", migration)

    def test_publication_paths_are_unique_per_attempt_and_sql_accepts_the_nonce(self):
        helper = (ROOT / "src/lib/memorial-publication.ts").read_text()
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        migration = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text()
        self.assertIn("publicationAttemptId: string", helper)
        self.assertIn("randomUUID()", route)
        self.assertIn("/[0-9a-f]{8}-[0-9a-f]{4}", migration)
        self.assertIn("upsert: false", route)
        self.assertNotIn("upsert: true", route)

    def test_publication_reservation_is_transactional_and_precedes_all_storage_access(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        self.assertIn("memorial_id uuid primary key", migration)
        self.assertIn("for update", migration.lower())
        self.assertIn("PUBLICATION_ALREADY_IN_PROGRESS", migration)
        self.assertIn("PUBLICATION_CLEANUP_PENDING", migration)
        self.assertIn("stage_memorial_publication_media_path", migration)
        self.assertIn("reservation.expires_at <= clock_timestamp()", migration)
        self.assertIn("expires_at", migration)
        self.assertIn("p_lease_seconds not between 60 and 900", migration)
        post_route = route[route.index("export async function POST"):route.index("export async function DELETE")]
        reserve_at = post_route.index('admin.rpc("reserve_memorial_publication"')
        first_storage_at = min(
            pos for pos in (post_route.find(".storage.from(PRIVATE_BUCKET)"), post_route.find(".storage.from(PUBLIC_BUCKET)"))
            if pos >= 0
        )
        self.assertLess(reserve_at, first_storage_at)
        self.assertIn('admin.rpc("stage_memorial_publication_media_path"', route)
        self.assertNotIn('from("media_items").update({', route)
        self.assertIn('admin.rpc("publish_memorial_secure_reserved"', route)
        self.assertIn('admin.rpc("release_memorial_publication_reservation"', route)

    def test_reserved_publish_fences_attempt_and_consumes_reservation_atomically(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        normalized = " ".join(migration.lower().split())
        self.assertIn("where memorial_id = p_memorial_id and owner_id = p_owner_id and attempt_id = p_attempt_id", normalized)
        self.assertIn("reservation.expires_at <= clock_timestamp()", normalized)
        self.assertIn("public.publish_memorial_secure(", migration)
        self.assertIn("delete from public.memorial_publication_reservations", migration)
        self.assertIn("PUBLICATION_RESERVATION_EXPIRED", migration)
        self.assertIn("grant execute on function public.publish_memorial_secure_reserved", migration)
        self.assertIn("revoke all on function public.publish_memorial_secure(", migration)
        self.assertIn("from public, anon, authenticated, service_role", migration)
        self.assertNotIn("grant select, insert, update, delete on public.memorial_publication_reservations", migration)

    def test_abandoned_attempt_keeps_hidden_paths_for_worker_recovery(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        normalized = " ".join(migration.lower().split())
        self.assertIn("public_visible = false and public_storage_path is not null", normalized)
        self.assertIn("expires_at = least(expires_at, clock_timestamp())", normalized)
        self.assertIn("expiry is the recovery path", route)
        self.assertIn("Any staged paths remain hidden", route)
        self.assertNotIn("storage.from(PUBLIC_BUCKET).remove", route)

    def test_reserved_publication_wrapper_rolls_back_reservation_on_publish_failure(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        wrapper = migration.split("create or replace function public.publish_memorial_secure_reserved(", 1)[1]
        wrapper = wrapper.split("revoke all on function public.reserve_memorial_publication", 1)[0]
        publish_at = wrapper.index("result := public.publish_memorial_secure(")
        consume_at = wrapper.index("delete from public.memorial_publication_reservations")
        self.assertLess(publish_at, consume_at)
        normalized_wrapper = " ".join(wrapper.lower().split())
        self.assertIn("if coalesce((result ->> 'published')::boolean, false) is not true then", normalized_wrapper)
        self.assertIn("raise exception 'PUBLICATION_NOT_CONFIRMED'", wrapper)
        self.assertNotIn("exception when", wrapper.lower())
        # PL/pgSQL statement failure aborts the wrapper transaction, so the
        # reservation deletion and all publication writes roll back together.

    def test_reservation_migration_is_complete_and_has_no_duplicate_fragments(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        self.assertEqual(migration.count("create table if not exists public.memorial_publication_reservations"), 1)
        for function_name in (
            "reserve_memorial_publication",
            "stage_memorial_publication_media_path",
            "release_memorial_publication_reservation",
            "publish_memorial_secure_reserved",
        ):
            self.assertEqual(migration.count(f"create or replace function public.{function_name}("), 1)
        self.assertEqual(migration.count("as $$"), migration.count("$$;"))
        self.assertNotIn("\n$;\n", "\n" + migration)
        self.assertIn("public_storage_cleanup_lease_token is null", migration)
        self.assertIn("left(p_storage_path, length(expected_prefix)) <> expected_prefix", migration)
        self.assertIn("p_storage_path !~ '[.](jpg|png|webp)$'", migration)

    def test_reservation_rpc_keeps_migration_024_publish_signature_compatible(self):
        migration = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        legacy = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text()
        legacy_signature = "create or replace function public.publish_memorial_secure("
        self.assertIn(legacy_signature, legacy)
        self.assertIn("revoke all on function public.publish_memorial_secure(", migration)
        self.assertIn("result := public.publish_memorial_secure(", migration)
        self.assertIn("grant execute on function public.publish_memorial_secure_reserved", migration)

    def test_claim_rpc_error_response_fails_closed_without_storage_delete(self):
        db = Database(claim_error=True)
        with self.assertRaisesRegex(RuntimeError, "PUBLIC_STORAGE_CLEANUP_CLAIM_FAILED"):
            cleanup_pending_public_storage(db)
        self.assertEqual(db.removed, [])

    def test_completion_rpc_error_response_is_not_counted_as_removed(self):
        db = Database(complete_response_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)

    def test_unpublish_cancels_active_reservation_under_memorial_lock(self):
        migration = (ROOT / "supabase/migrations/029_revoke_inflight_memorial_publication.sql").read_text()
        normalized = " ".join(migration.lower().split())
        unpublish = normalized.split("create or replace function public.unpublish_memorial_secure", 1)[1]
        memorial_lock = unpublish.index("for update")
        reservation_cancel = unpublish.index("delete from public.memorial_publication_reservations")
        media_mutation = unpublish.index("update public.media_items")
        self.assertLess(memorial_lock, reservation_cancel)
        self.assertLess(reservation_cancel, media_mutation)
        self.assertIn("grant execute on function public.unpublish_memorial_secure(uuid, uuid) to service_role", normalized)
        wrapper = " ".join((ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text().lower().split())
        self.assertIn("where memorial_id = p_memorial_id and owner_id = p_owner_id and attempt_id = p_attempt_id", wrapper)
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        self.assertIn('rpc("unpublish_memorial_secure"', route)
        self.assertNotIn("storage.from(PUBLIC_BUCKET).remove", route)

    def test_publication_upload_is_bounded_below_reservation_and_cleanup_grace(self):
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        reservation = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        cleanup = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text()
        self.assertIn("export const maxDuration = 300;", route)
        self.assertIn("p_lease_seconds: 900", route)
        self.assertIn("p_lease_seconds not between 60 and 900", reservation)
        self.assertIn("interval '15 minutes'", cleanup)
        post = route[route.index("export async function POST"):route.index("export async function DELETE")]
        stage_at = post.index('admin.rpc("stage_memorial_publication_media_path"')
        upload_at = post.index(".storage.from(PUBLIC_BUCKET).upload")
        self.assertLess(stage_at, upload_at)
        self.assertIn("upsert: false", post)

    def test_staged_path_and_reservation_are_attempt_scoped(self):
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        helper = (ROOT / "src/lib/memorial-publication.ts").read_text()
        reservation = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        normalized = " ".join(reservation.lower().split())
        self.assertIn("memorial_id uuid primary key", normalized)
        self.assertIn("attempt_id uuid not null unique", normalized)
        self.assertIn("p_attempt_id", helper + route)
        self.assertIn("${memorialId}/${mediaId}/${publicationAttemptId}.${extension}", helper)
        self.assertIn("public_storage_path = p_storage_path", reservation)
        self.assertIn("public_storage_path is null", reservation)

    def test_public_cleanup_waits_until_after_reservation_expiry(self):
        migration = (ROOT / "supabase/migrations/033_publication_upload_recovery_grace.sql").read_text()
        normalized = " ".join(migration.lower().split())
        stage = normalized.split("create or replace function public.stage_memorial_publication_media_path(", 1)[1].split("create or replace function public.claim_pending_public_storage_cleanup(", 1)[0]
        claim = normalized.split("create or replace function public.claim_pending_public_storage_cleanup(", 1)[1]
        self.assertIn("reservation.expires_at+interval '15 minutes'", stage)
        self.assertIn("greatest(", stage)
        self.assertIn("and not exists(select 1 from public.memorial_publication_reservations r", claim)
        self.assertIn("r.expires_at > clock_timestamp()", claim)
        self.assertIn("for update of mi skip locked", claim)
        self.assertIn("p_limit is null or p_limit not between 1 and 500", claim)
        self.assertIn("grant execute on function public.claim_pending_public_storage_cleanup(integer) to service_role", normalized)

    def test_post_reservation_grace_is_distinct_from_initial_staging_grace(self):
        reservation = (ROOT / "supabase/migrations/025_transactional_memorial_publication_reservations.sql").read_text()
        recovery = (ROOT / "supabase/migrations/033_publication_upload_recovery_grace.sql").read_text()
        self.assertIn("p_lease_seconds not between 60 and 900", reservation)
        self.assertIn("reservation.expires_at+interval '15 minutes'", recovery)
        self.assertIn("public.memorial_publication_reservations r", recovery)

    def test_legacy_storage_error_preserves_reference_and_releases_lease(self):
        db = Database(storage_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertTrue(db.reference_present)
        self.assertIn("private/path-not-for-logs.jpg", db.storage_objects)
        self.assertEqual(db.calls[-1][0], "release_public_storage_cleanup")

    def test_lost_completion_response_never_reports_success_or_drops_retry_evidence(self):
        db = Database(complete_response_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertTrue(db.reference_present)
        self.assertEqual(db.calls[-1][0], "complete_public_storage_cleanup")

    def test_unpublish_revocation_and_staged_cleanup_use_compatible_lock_and_visibility_order(self):
        revoke = (ROOT / "supabase/migrations/029_revoke_inflight_memorial_publication.sql").read_text().lower()
        recovery = (ROOT / "supabase/migrations/033_publication_upload_recovery_grace.sql").read_text().lower()
        normalized_revoke = " ".join(revoke.split())
        normalized_recovery = " ".join(recovery.split())
        self.assertLess(normalized_revoke.index("for update"), normalized_revoke.index("delete from public.memorial_publication_reservations"))
        self.assertLess(normalized_revoke.index("delete from public.memorial_publication_reservations"), normalized_revoke.index("update public.media_items"))
        self.assertIn("reservation.expires_at+interval '15 minutes'", normalized_recovery)
        self.assertIn("not exists(select 1 from public.memorial_publication_reservations r", normalized_recovery)
        self.assertIn("r.expires_at > clock_timestamp()", normalized_recovery)
        self.assertNotIn("storage.from", revoke)

if __name__ == "__main__":
    unittest.main(verbosity=2)
