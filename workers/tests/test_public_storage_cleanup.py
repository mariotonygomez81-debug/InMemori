import unittest
from datetime import datetime, timedelta, timezone

from workers.public_storage_cleanup import BUCKET, cleanup_pending_public_storage


class Result:
    def __init__(self, data=None, error=None):
        self.data = data or []
        self.error = error


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters = []
        self.operation = "select"
        self.payload = None

    def select(self, value): self.columns = value; return self
    @property
    def not_(self): self.negated = True; return self
    def is_(self, *args): self.filters.append(("is", args)); return self
    def eq(self, *args): self.filters.append(("eq", args)); return self
    def limit(self, value): self.db.limit = value; return self
    def update(self, payload): self.operation = "update"; self.payload = payload; return self
    def execute(self):
        if self.operation == "select":
            self.db.select_filters = self.filters
            return Result(self.db.rows)
        self.db.updates.append((self.payload, self.filters))
        return Result(error=RuntimeError("db update failed") if self.db.update_error else None)


class Bucket:
    def __init__(self, db): self.db = db
    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.storage_error:
            raise RuntimeError("storage failed")
        return Result(paths)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, update_error=False):
        self.storage_error = storage_error
        self.update_error = update_error
        self.rows = [{
            "id": "row-1", "public_storage_path": "private/path-not-for-logs.jpg",
            "created_at": (datetime.now(timezone.utc) - timedelta(hours=30)).isoformat(),
        }]
        self.removed, self.updates = [], []
        self.storage = Storage(self)

    def table(self, name): return Query(self, name)


class PublicStorageCleanupTests(unittest.TestCase):
    def test_removes_only_hidden_pending_public_objects_then_clears_reference(self):
        db = Database()
        metrics = cleanup_pending_public_storage(db, limit=25)
        self.assertEqual(db.bucket, BUCKET)
        self.assertEqual(db.removed, ["private/path-not-for-logs.jpg"])
        self.assertEqual(metrics["checked"], 1)
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(metrics["failed"], 0)
        self.assertGreaterEqual(metrics["oldest_pending_hours"], 29)
        self.assertEqual(db.updates[0][0], {"public_storage_path": None})
        self.assertIn(("eq", ("public_visible", False)), db.select_filters)
        self.assertIn(("is", ("public_storage_path", "null")), db.select_filters)

    def test_storage_failure_preserves_reference_for_retry(self):
        db = Database(storage_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.updates, [])

    def test_database_failure_after_storage_removal_keeps_reference_for_reconciliation(self):
        db = Database(update_error=True)
        metrics = cleanup_pending_public_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(len(db.updates), 1)

    def test_metrics_never_include_private_storage_paths_or_identifiers(self):
        metrics = cleanup_pending_public_storage(Database())
        self.assertNotIn("private/path-not-for-logs.jpg", repr(metrics))
        self.assertNotIn("row-1", repr(metrics))

    def test_batch_limit_is_bounded(self):
        with self.assertRaises(ValueError):
            cleanup_pending_public_storage(Database(), limit=501)


if __name__ == "__main__":
    unittest.main(verbosity=2)
