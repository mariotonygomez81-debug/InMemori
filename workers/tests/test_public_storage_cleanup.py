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
        return Result(data=paths)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class RpcCall:
    def __init__(self, callback): self.callback = callback
    def execute(self): return self.callback()


class Database:
    def __init__(self, storage_error=False, complete_error=False, complete_false=False):
        self.storage_error, self.complete_error, self.complete_false = storage_error, complete_error, complete_false
        self.rows = [{
            "media_id": "row-1", "storage_path": "private/path-not-for-logs.jpg",
            "lease_token": "lease-1",
            "requested_at": (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat(),
        }]
        self.removed, self.calls = [], []
        self.storage = Storage(self)

    def rpc(self, name, args):
        self.calls.append((name, args))
        def execute():
            if name == "claim_pending_public_storage_cleanup":
                return Result(data=self.rows)
            if name == "release_public_storage_cleanup":
                return Result(data=True)
            if name == "complete_public_storage_cleanup":
                if self.complete_error: raise RuntimeError("database update failed")
                return Result(data=False if self.complete_false else True)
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
