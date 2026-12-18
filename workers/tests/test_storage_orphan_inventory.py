import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from workers.storage_orphan_inventory import inventory_storage_orphans

ROOT = Path(__file__).resolve().parents[2]


class Response:
    def __init__(self, data=None, error=None): self.data, self.error = data or [], error


class Query:
    def __init__(self, db, table): self.db, self.table = db, table
    def select(self, column): self.column = column; return self
    def range(self, start, end): self.start, self.end = start, end; return self
    def execute(self):
        if self.db.metadata_error: return Response(error=RuntimeError("metadata unavailable"))
        rows = self.db.references.get(self.table, [])
        return Response([{self.column: row.get(self.column)} for row in rows[self.start:self.end + 1]])


class Bucket:
    def __init__(self, db, name): self.db, self.name = db, name
    def list(self, prefix, options):
        if self.db.storage_error: return Response(error=RuntimeError("storage unavailable"))
        rows = self.db.objects.get(self.name, [])
        rows = [r for r in rows if (r["path"].rsplit("/", 1)[0] == prefix if prefix else "/" not in r["path"])]
        result = []
        for row in rows[options["offset"]:options["offset"] + options["limit"]]:
            result.append({"name": row["path"].rsplit("/", 1)[-1], "id": row.get("id", "object-id"), "created_at": row.get("created_at")})
        return Response(result)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, name): return Bucket(self.db, name)


class Database:
    def __init__(self, objects=None, references=None, metadata_error=False, storage_error=False):
        self.objects, self.references = objects or {}, references or {}
        self.metadata_error, self.storage_error = metadata_error, storage_error
        self.storage = Storage(self)
    def table(self, name): return Query(self, name)


class StorageOrphanInventoryTests(unittest.TestCase):
    def test_bucket_specific_references_and_age_threshold_are_read_only(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        old, recent = (now - timedelta(days=3)).isoformat(), (now - timedelta(hours=2)).isoformat()
        db = Database(
            objects={
                "memorial-uploads": [
                    {"path": "owner/memorial/old.jpg", "created_at": old},
                    {"path": "owner/memorial/recent.jpg", "created_at": recent},
                    {"path": "owner/memorial/known.jpg", "created_at": old}],
                "memorial-public": [{"path": "memorial/old.webp", "created_at": old}],
                "memorial-preview-temp": [{"path": "draft/old.png", "created_at": old}]},
            references={"media_items": [{"storage_path": "owner/memorial/known.jpg"}],
                        "preview_draft_photos": []})
        report = inventory_storage_orphans(db, now=now)
        self.assertEqual(report["buckets"]["memorial-uploads"]["review_candidates"][0]["path"], "owner/memorial/old.jpg")
        self.assertEqual(report["buckets"]["memorial-uploads"]["young_unreferenced"], 1)
        self.assertEqual(report["buckets"]["memorial-public"]["candidate_count"], 1)
        self.assertEqual(report["buckets"]["memorial-preview-temp"]["candidate_count"], 1)
        self.assertFalse(report["deletion_performed"])

    def test_unknown_age_is_never_a_candidate(self):
        db = Database(objects={"memorial-uploads": [{"path": "x.jpg", "created_at": None}]})
        report = inventory_storage_orphans(db, now=datetime(2026, 12, 17, tzinfo=timezone.utc))
        self.assertEqual(report["buckets"]["memorial-uploads"]["candidate_count"], 0)
        self.assertEqual(report["buckets"]["memorial-uploads"]["unknown_age_unreferenced"], 1)

    def test_metadata_or_storage_listing_error_fails_closed(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        with self.assertRaisesRegex(RuntimeError, "METADATA_READ"):
            inventory_storage_orphans(Database(metadata_error=True), now=now)
        with self.assertRaisesRegex(RuntimeError, "STORAGE_INVENTORY_LIST_FAILED"):
            inventory_storage_orphans(Database(storage_error=True), now=now)

    def test_minimum_age_cannot_be_reduced_below_24_hours(self):
        with self.assertRaises(ValueError):
            inventory_storage_orphans(Database(), min_age=timedelta(minutes=1))

    def test_inventory_is_explicitly_non_destructive(self):
        source = (ROOT / "workers/storage_orphan_inventory.py").read_text().lower()
        self.assertIn('"deletion_performed": false', source)
        self.assertNotIn(".remove(", source)
        self.assertNotIn(".upload(", source)
        self.assertNotIn(".delete(", source)
        self.assertIn('"memorial-uploads": (("media_items", "storage_path"),)', source)
        self.assertIn('"memorial-public": (("media_items", "public_storage_path"),)', source)
        self.assertIn('"memorial-preview-temp": (("preview_draft_photos", "storage_path"),)', source)

    def test_worker_lease_recovery_is_token_fenced_and_bounded(self):
        private = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        public = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text().lower()
        preview = (ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text().lower()
        self.assertIn("lease_expires_at <= clock_timestamp()", private)
        self.assertIn("lease_token=gen_random_uuid()", private)
        self.assertIn("where media_id=p_media_id and storage_path=p_storage_path and lease_token=p_lease_token", private)
        self.assertIn("public_storage_cleanup_lease_expires_at <= now()", public)
        self.assertIn("public_storage_cleanup_lease_token = gen_random_uuid()", public)
        self.assertIn("public_storage_cleanup_lease_token = p_lease_token", public)
        self.assertIn("cleanup_lease_expires_at <= clock_timestamp()", preview)
        self.assertIn("cleanup_lease_token = p_lease_token", preview)


if __name__ == "__main__":
    unittest.main(verbosity=2)
