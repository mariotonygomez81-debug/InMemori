from __future__ import annotations

import unittest

from workers.time_capsule_delivery_cleanup import BUCKET, cleanup_expired_time_capsule_attachments

OWNER = "11111111-1111-4111-8111-111111111111"
PURCHASE = "22222222-2222-4222-8222-222222222222"
ATTACHMENT = "33333333-3333-4333-8333-333333333333"
PATH = f"{OWNER}/{PURCHASE}/{ATTACHMENT}"


class Result:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Rpc:
    def __init__(self, db, name, args):
        self.db, self.name, self.args = db, name, args

    def execute(self):
        self.db.calls.append((self.name, self.args))
        if self.name == "claim_expired_time_capsule_attachment_cleanup":
            return Result(self.db.rows, self.db.claim_error)
        if self.name == "release_expired_time_capsule_attachment_cleanup":
            return Result(True)
        if self.name == "complete_expired_time_capsule_attachment_cleanup":
            if self.db.complete_error:
                raise RuntimeError("completion unavailable")
            return Result(self.db.complete_result)
        raise AssertionError("Unexpected RPC " + self.name)


class Bucket:
    def __init__(self, db):
        self.db = db

    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.storage_error:
            raise RuntimeError("storage unavailable")
        for path in paths:
            self.db.objects.discard(path)
        if self.db.storage_lost_response:
            raise RuntimeError("response lost after delete")
        return Result(paths)

    def list(self, folder, options):
        if self.db.list_error:
            return Result(error=RuntimeError("list unavailable"))
        filename = options["search"]
        matches = [{"name": path.rsplit("/", 1)[-1]} for path in self.db.objects
                   if path.rsplit("/", 1)[0] == folder and filename in path.rsplit("/", 1)[-1]]
        return Result(matches)


class Storage:
    def __init__(self, db):
        self.db = db

    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class Database:
    def __init__(self, **options):
        self.claim_error = options.get("claim_error")
        self.complete_error = options.get("complete_error", False)
        self.complete_result = options.get("complete_result", True)
        self.storage_error = options.get("storage_error", False)
        self.storage_lost_response = options.get("storage_lost_response", False)
        self.list_error = options.get("list_error", False)
        self.rows = options.get("rows", [{
            "cleanup_id": "44444444-4444-4444-8444-444444444444",
            "purchase_id": PURCHASE, "storage_path": PATH,
            "lease_token": "55555555-5555-4555-8555-555555555555",
            "requested_at": "2027-01-01T00:00:00+00:00",
        }])
        self.calls, self.removed = [], []
        self.objects = {PATH}
        self.storage = Storage(self)

    def rpc(self, name, args):
        return Rpc(self, name, args)


class TimeCapsuleDeliveryCleanupTests(unittest.TestCase):
    def test_claim_remove_confirm_and_complete_are_token_fenced(self):
        db = Database()
        metrics = cleanup_expired_time_capsule_attachments(db, limit=25)
        self.assertEqual(db.bucket, BUCKET)
        self.assertEqual(db.removed, [PATH])
        self.assertEqual([name for name, _ in db.calls], [
            "claim_expired_time_capsule_attachment_cleanup",
            "complete_expired_time_capsule_attachment_cleanup",
        ])
        self.assertEqual(db.calls[1][1]["p_storage_path"], PATH)
        self.assertEqual(db.calls[1][1]["p_lease_token"], db.rows[0]["lease_token"])
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(metrics["failed"], 0)

    def test_storage_failure_releases_lease_without_acknowledging_deletion(self):
        db = Database(storage_error=True)
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_expired_time_capsule_attachment_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")
        self.assertIn(PATH, db.objects)

    def test_lost_delete_response_is_reconciled_by_exact_object_listing(self):
        db = Database(storage_lost_response=True)
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(db.objects, set())

    def test_storage_listing_failure_preserves_retry_tombstone(self):
        db = Database(list_error=True)
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_expired_time_capsule_attachment_cleanup")

    def test_completion_failure_keeps_tombstone_for_lease_retry(self):
        db = Database(complete_error=True)
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_expired_time_capsule_attachment_cleanup")

    def test_stale_lease_is_not_reported_as_removed(self):
        db = Database(complete_result=False)
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)

    def test_invalid_storage_path_is_rejected_before_storage_access(self):
        row = dict(Database().rows[0], storage_path="../outside")
        db = Database(rows=[row])
        metrics = cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.removed, [])
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_PATH_INVALID")

    def test_claim_failure_fails_closed_before_storage_access(self):
        db = Database(claim_error=RuntimeError("RPC unavailable"))
        with self.assertRaisesRegex(RuntimeError, "TIME_CAPSULE_CLEANUP_CLAIM_FAILED"):
            cleanup_expired_time_capsule_attachments(db)
        self.assertEqual(db.removed, [])

    def test_batch_limit_is_bounded(self):
        for limit in (0, -1, 501):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                cleanup_expired_time_capsule_attachments(Database(), limit=limit)


if __name__ == "__main__":
    unittest.main(verbosity=2)
