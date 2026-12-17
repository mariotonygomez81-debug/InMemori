import unittest

from workers.preview_cleanup import cleanup_expired_preview_drafts


class Response:
    def __init__(self, data=None):
        self.data = data or []


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters = []
        self.operation = "select"
        self.negated = False
        self.columns = ""

    def select(self, *args): self.columns = args[0] if args else ""; return self
    @property
    def not_(self): self.negated = True; return self
    def is_(self, *args): self.filters.append(("is", args)); return self
    def lt(self, *args): self.filters.append(("lt", args)); return self
    def limit(self, value): self.db.limit = value; return self
    def eq(self, *args): self.filters.append(("eq", args)); return self
    def delete(self): self.operation = "delete"; return self
    def execute(self):
        if self.table == "preview_drafts" and self.operation == "select":
            if self.negated:
                return Response([{"id": "draft-claimed", "preview_draft_photos": [{"storage_path": "draft-claimed/a.jpg"}, {"storage_path": "draft-claimed/b.png"}]}] if self.db.claimed_drafts else [])
            self.db.expiry_filters = self.filters
            return Response([{"id": "draft-expired"}])
        if self.table == "preview_draft_photos" and self.operation == "select":
            draft_id = next((args[1] for kind, args in self.filters if kind == "eq"), "draft-expired")
            return Response([{"storage_path": draft_id + "/a.jpg"}, {"storage_path": draft_id + "/b.png"}])
        if self.table == "preview_draft_photos" and self.operation == "delete":
            self.db.photo_rows_deleted.append(self.filters)
            self.db.events.append("photo_rows.delete")
            return Response()
        if self.table == "preview_drafts" and self.operation == "delete":
            self.db.deleted.append(self.filters)
            self.db.events.append("draft.delete")
            return Response([{"id": "draft-expired"}])
        return Response()


class Bucket:
    def __init__(self, db): self.db = db
    def remove(self, paths):
        self.db.removed.extend(paths)
        self.db.events.append("storage.remove")
        if self.db.storage_error: raise RuntimeError("storage unavailable")
        return Response(paths)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, name):
        self.db.bucket_name = name
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, claimed_drafts=False):
        self.storage_error = storage_error
        self.claimed_drafts = claimed_drafts
        self.removed, self.deleted, self.expiry_filters, self.photo_rows_deleted = [], [], [], []
        self.events = []
        self.bucket_name, self.limit = None, None
        self.storage = Storage(self)
    def table(self, name): return Query(self, name)


class PreviewCleanupTests(unittest.TestCase):
    def test_expired_unclaimed_draft_removes_private_objects_before_row(self):
        db = Database()
        self.assertEqual(cleanup_expired_preview_drafts(db, limit=25), 1)
        self.assertEqual(db.bucket_name, "memorial-preview-temp")
        self.assertEqual(db.removed, ["draft-expired/a.jpg", "draft-expired/b.png"])
        self.assertEqual(len(db.deleted), 1)
        self.assertLess(db.events.index("storage.remove"), db.events.index("draft.delete"))
        self.assertEqual(db.limit, 25)
        self.assertTrue(any(item[0] == "is" and item[1] == ("claimed_at", "null") for item in db.expiry_filters))

    def test_storage_failure_keeps_database_draft_for_safe_retry(self):
        db = Database(storage_error=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 0)
        self.assertEqual(db.deleted, [])

    def test_cleanup_uses_private_temp_bucket_only(self):
        db = Database()
        cleanup_expired_preview_drafts(db)
        self.assertEqual(db.bucket_name, "memorial-preview-temp")

    def test_claimed_draft_photo_remnants_are_cleaned_without_deleting_claim(self):
        db = Database(claimed_drafts=True)
        self.assertEqual(cleanup_expired_preview_drafts(db), 2)
        self.assertIn("draft-claimed/a.jpg", db.removed)
        self.assertTrue(db.photo_rows_deleted)
        self.assertEqual(len(db.deleted), 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
