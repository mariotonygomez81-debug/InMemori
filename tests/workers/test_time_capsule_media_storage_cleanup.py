from __future__ import annotations

import unittest
from types import SimpleNamespace
from workers.time_capsule_media_storage_cleanup import (
    StorageRemovalFailure, _remove_and_confirm_absent,
    cleanup_time_capsule_media_storage,
)


class FakeBucket:
    def __init__(self, objects=None, remove_error=None, list_error=None):
        self.objects = set(objects or [])
        self.remove_error = remove_error
        self.list_error = list_error

    def remove(self, paths):
        if self.remove_error:
            if self.remove_error == "after":
                for path in paths:
                    self.objects.discard(path)
            raise RuntimeError("remove response lost")
        for path in paths:
            self.objects.discard(path)

    def list(self, folder, options):
        if self.list_error:
            raise RuntimeError("list unavailable")
        name = options["search"]
        matches = [{"name": name}] if f"{folder}/{name}" in self.objects else []
        return SimpleNamespace(data=matches, error=None)


class FakeStorage:
    def __init__(self, bucket):
        self.bucket = bucket

    def from_(self, _name):
        return self.bucket


class FakeRpcCall:
    def __init__(self, result):
        self.result = result

    def execute(self):
        return self.result


class FakeDb:
    def __init__(self, bucket, rows):
        self.storage = FakeStorage(bucket)
        self.rows = rows
        self.calls = []

    def rpc(self, name, args):
        self.calls.append((name, args))
        if name == "claim_time_capsule_media_storage_cleanup":
            return FakeRpcCall(SimpleNamespace(data=self.rows, error=None))
        if name == "complete_time_capsule_media_storage_cleanup":
            return FakeRpcCall(SimpleNamespace(data=True, error=None))
        if name == "release_time_capsule_media_storage_cleanup":
            return FakeRpcCall(SimpleNamespace(data=True, error=None))
        raise AssertionError(name)


class TimeCapsuleMediaCleanupTests(unittest.TestCase):
    def test_remove_timeout_after_success_is_reconciled_by_exact_listing(self):
        path = "10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/60000000-0000-4000-8000-000000000001"
        bucket = FakeBucket({path}, remove_error="after")
        _remove_and_confirm_absent(bucket, path)
        self.assertNotIn(path, bucket.objects)

    def test_list_failure_never_confirms_absence(self):
        path = "10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/60000000-0000-4000-8000-000000000001"
        with self.assertRaises(StorageRemovalFailure):
            _remove_and_confirm_absent(FakeBucket(list_error=True), path)

    def test_success_completes_only_with_current_lease_token(self):
        path = "10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/60000000-0000-4000-8000-000000000001"
        row = {"cleanup_id":"cleanup-1","storage_path":path,"lease_token":"lease-current"}
        db = FakeDb(FakeBucket(), [row])
        result = cleanup_time_capsule_media_storage(db)
        self.assertEqual(result["removed"], 1)
        name, args = db.calls[-1]
        self.assertEqual(name, "complete_time_capsule_media_storage_cleanup")
        self.assertEqual(args["p_lease_token"], "lease-current")

    def test_failed_storage_removal_releases_lease_for_retry(self):
        path = "10000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-000000000001/60000000-0000-4000-8000-000000000001"
        row = {"cleanup_id":"cleanup-1","storage_path":path,"lease_token":"lease-current"}
        db = FakeDb(FakeBucket({path}, list_error=True), [row])
        result = cleanup_time_capsule_media_storage(db)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_time_capsule_media_storage_cleanup")

    def test_invalid_path_is_rejected_before_storage_mutation(self):
        with self.assertRaises(StorageRemovalFailure):
            _remove_and_confirm_absent(FakeBucket(), "../private/object")


if __name__ == "__main__":
    unittest.main()
