import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from workers.storage_orphan_inventory import inventory_storage_orphans

ROOT = Path(__file__).resolve().parents[2]


_MISSING = object()


class Response:
    def __init__(self, data=_MISSING, error=None):
        self.data = [] if data is _MISSING else data
        self.error = error


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table

    def select(self, column):
        self.column = column
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def execute(self):
        if self.db.metadata_error:
            return Response(error=RuntimeError("metadata unavailable"))
        if self.db.metadata_none:
            return Response(data=None)
        rows = self.db.references.get(self.table, [])
        return Response([{self.column: row.get(self.column)} for row in rows[self.start:self.end + 1]])


class Bucket:
    def __init__(self, db, name):
        self.db, self.name = db, name

    def list(self, prefix, options):
        if self.db.storage_error:
            return Response(error=RuntimeError("storage unavailable"))
        if self.db.storage_none:
            return Response(data=None)
        objects = self.db.objects.get(self.name, [])
        entries = {}
        base = prefix + "/" if prefix else ""
        for obj in objects:
            path = obj["path"]
            if not path.startswith(base):
                continue
            remainder = path[len(base):]
            if not remainder:
                continue
            name, separator, _tail = remainder.partition("/")
            folder = bool(separator)
            entries[(name, folder)] = {
                "name": name, "id": None if folder else obj.get("id", "object-id"),
                "created_at": None if folder else obj.get("created_at"),
                "updated_at": None if folder else obj.get("updated_at"),
            }
        rows = [entries[key] for key in sorted(entries)]
        start = options["offset"]
        return Response(rows[start:start + options["limit"]])


class Storage:
    def __init__(self, db):
        self.db = db

    def from_(self, name):
        return Bucket(self.db, name)


class Database:
    def __init__(self, objects=None, references=None, metadata_error=False, storage_error=False,
                 metadata_none=False, storage_none=False):
        self.objects, self.references = objects or {}, references or {}
        self.metadata_error, self.storage_error = metadata_error, storage_error
        self.metadata_none, self.storage_none = metadata_none, storage_none
        self.storage = Storage(self)

    def table(self, name):
        return Query(self, name)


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
                "memorial-public": [
                    {"path": "memorial/old.webp", "created_at": old},
                    {"path": "owner/memorial/known.jpg", "created_at": old},
                    {"path": "memorial/known-public.webp", "created_at": old}],
                "memorial-preview-temp": [{"path": "draft/old.png", "created_at": old}]},
            references={
                "media_items": [{
                    "storage_path": "owner/memorial/known.jpg",
                    "public_storage_path": "memorial/known-public.webp"}],
                "preview_draft_photos": []})
        report = inventory_storage_orphans(db, now=now)
        uploads, public = report["buckets"]["memorial-uploads"], report["buckets"]["memorial-public"]
        self.assertEqual(uploads["review_candidates"][0]["path"], "owner/memorial/old.jpg")
        self.assertEqual(uploads["young_unreferenced"], 1)
        self.assertEqual(uploads["referenced"], 1)
        self.assertEqual(public["referenced"], 1)
        self.assertEqual(public["candidate_count"], 2)
        self.assertIn("owner/memorial/known.jpg", {item["path"] for item in public["review_candidates"]})
        self.assertEqual(report["buckets"]["memorial-preview-temp"]["candidate_count"], 1)
        self.assertFalse(report["deletion_performed"])
        self.assertFalse(report["quarantine_performed"])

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

    def test_invalid_non_null_metadata_reference_fails_closed(self):
        db = Database(references={"media_items": [{"storage_path": 42}]})
        with self.assertRaisesRegex(RuntimeError, "METADATA_INVALID"):
            inventory_storage_orphans(db, now=datetime(2026, 12, 17, tzinfo=timezone.utc))

    def test_minimum_age_cannot_be_reduced_below_24_hours(self):
        with self.assertRaises(ValueError):
            inventory_storage_orphans(Database(), min_age=timedelta(minutes=1))

    def test_nested_folders_and_storage_pagination_are_walked(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        old = (now - timedelta(days=2)).isoformat()
        objects = [{"path": f"nested/deep/object-{i:03}.jpg", "created_at": old} for i in range(501)]
        report = inventory_storage_orphans(Database(objects={"memorial-uploads": objects}), now=now)
        bucket = report["buckets"]["memorial-uploads"]
        self.assertEqual(bucket["objects_scanned"], 501)
        self.assertEqual(bucket["candidate_count"], 501)

    def test_inventory_is_explicitly_non_destructive_and_quarantine_free(self):
        source = (ROOT / "workers/storage_orphan_inventory.py").read_text().lower()
        self.assertIn('"deletion_performed": false', source)
        self.assertIn('"quarantine_performed": false', source)
        self.assertNotIn(".remove(", source)
        self.assertNotIn(".upload(", source)
        self.assertNotIn(".delete(", source)
        self.assertIn('"memorial-uploads": (("media_items", "storage_path"),)', source)
        self.assertIn('"memorial-public": (("media_items", "public_storage_path"),)', source)
        self.assertIn('"memorial-preview-temp": (("preview_draft_photos", "storage_path"),)', source)

    def test_legacy_workers_keep_reference_until_token_fenced_completion(self):
        public = (ROOT / "workers/public_storage_cleanup.py").read_text().lower()
        preview = (ROOT / "workers/preview_cleanup.py").read_text().lower()
        paid = (ROOT / "workers/paid_photo_cleanup.py").read_text().lower()
        for source, completion in (
            (public, "complete_public_storage_cleanup"),
            (preview, "complete_expired_preview_draft_cleanup"),
            (paid, "complete_paid_photo_storage_cleanup"),
        ):
            self.assertIn(completion, source)
            self.assertIn("lease_token", source)
            self.assertIn("is not true", source)
        self.assertIn("preview_photo_metadata_read_failed", preview)
        self.assertIn("claimed_photo_metadata_delete_failed", preview)
        self.assertIn("paid_photo_cleanup_lease_not_confirmed", paid)
        self.assertIn("storage_cleanup_lease_not_confirmed", public)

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

    def test_staged_publication_path_is_not_reported_orphan_while_db_reference_exists(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        old = (now - timedelta(days=3)).isoformat()
        path = "memorial-id/media-id/attempt-id.jpg"
        referenced = Database(
            objects={"memorial-public": [{"path": path, "created_at": old}]},
            references={"media_items": [{"public_storage_path": path}]})
        report = inventory_storage_orphans(referenced, now=now)
        bucket = report["buckets"]["memorial-public"]
        self.assertEqual(bucket["referenced"], 1)
        self.assertEqual(bucket["candidate_count"], 0)

        # After token-fenced cleanup confirms removal, metadata may be cleared;
        # a late object reappearing under the immutable attempt path is visible
        # to the historical inventory rather than silently forgotten.
        unreferenced = Database(
            objects={"memorial-public": [{"path": path, "created_at": old}]},
            references={"media_items": [{"public_storage_path": None}]})
        reconciled = inventory_storage_orphans(unreferenced, now=now)
        self.assertEqual(reconciled["buckets"]["memorial-public"]["candidate_count"], 1)
        self.assertEqual(reconciled["buckets"]["memorial-public"]["review_candidates"][0]["path"], path)



    def test_late_objects_after_reference_completion_remain_manual_review_only(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        recent = (now - timedelta(hours=1)).isoformat()
        objects = {
            "memorial-uploads": [{"path": "owner/memorial/late-upload.jpg", "created_at": recent}],
            "memorial-public": [{"path": "memorial/media/attempt-late.jpg", "created_at": recent}],
            "memorial-preview-temp": [{"path": "draft/photo-late.png", "created_at": recent}],
        }
        db = Database(objects=objects, references={
            "media_items": [{"storage_path": None, "public_storage_path": None}],
            "preview_draft_photos": [],
        })
        report = inventory_storage_orphans(db, now=now)
        for bucket in objects:
            with self.subTest(bucket=bucket):
                self.assertEqual(report["buckets"][bucket]["young_unreferenced"], 1)
                self.assertEqual(report["buckets"][bucket]["candidate_count"], 0)
        self.assertFalse(report["deletion_performed"])
        self.assertEqual(report["consistency"], "best_effort_non_snapshot_review_only")
        source = (ROOT / "workers/storage_orphan_inventory.py").read_text().lower()
        self.assertNotIn("storage.from_(bucket).remove", source)

    def test_reappearing_object_uses_latest_provider_timestamp(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        created = (now - timedelta(days=5)).isoformat()
        updated = (now - timedelta(hours=1)).isoformat()
        db = Database(objects={
            "memorial-public": [{
                "path": "memorial/media/attempt-reappeared.jpg",
                "created_at": created,
                "updated_at": updated,
            }]})
        report = inventory_storage_orphans(db, now=now)
        bucket = report["buckets"]["memorial-public"]
        self.assertEqual(bucket["young_unreferenced"], 1)
        self.assertEqual(bucket["candidate_count"], 0)

    def test_missing_metadata_or_storage_page_fails_closed(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        with self.assertRaisesRegex(RuntimeError, "METADATA_INVALID"):
            inventory_storage_orphans(Database(metadata_none=True), now=now)
        with self.assertRaisesRegex(RuntimeError, "LIST_INVALID"):
            inventory_storage_orphans(Database(storage_none=True), now=now)

    def test_report_discloses_non_snapshot_pagination_consistency(self):
        report = inventory_storage_orphans(
            Database(), now=datetime(2026, 12, 17, tzinfo=timezone.utc))
        self.assertFalse(report["snapshot_consistent"])
        self.assertEqual(report["consistency"], "best_effort_non_snapshot_review_only")

    def test_expired_leases_rotate_tokens_and_old_tokens_cannot_complete(self):
        preview = (ROOT / "supabase/migrations/026_leased_preview_draft_cleanup.sql").read_text().lower()
        paid = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        public = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text().lower()

        preview_claim = preview.split("create or replace function public.claim_expired_preview_drafts", 1)[1].split("create or replace function public.complete_expired_preview_draft_cleanup", 1)[0]
        preview_complete = preview.split("create or replace function public.complete_expired_preview_draft_cleanup", 1)[1].split("create or replace function public.release_expired_preview_draft_cleanup", 1)[0]
        self.assertIn("cleanup_lease_expires_at <= clock_timestamp()", preview_claim)
        self.assertIn("cleanup_lease_token = gen_random_uuid()", preview_claim)
        self.assertIn("cleanup_lease_token = p_lease_token", preview_complete)

        paid_claim = paid.split("create or replace function public.claim_paid_photo_storage_cleanup", 1)[1].split("create or replace function public.complete_paid_photo_storage_cleanup", 1)[0]
        paid_complete = paid.split("create or replace function public.complete_paid_photo_storage_cleanup", 1)[1].split("create or replace function public.release_paid_photo_storage_cleanup", 1)[0]
        self.assertIn("lease_expires_at <= clock_timestamp()", paid_claim)
        self.assertIn("lease_token=gen_random_uuid()", paid_claim)
        self.assertIn("lease_token=p_lease_token", paid_complete)

        self.assertIn("public_storage_cleanup_lease_expires_at <= now()", public)
        self.assertIn("public_storage_cleanup_lease_token = gen_random_uuid()", public)
        self.assertIn("public_storage_cleanup_lease_token = p_lease_token", public)


    def test_invalid_provider_updated_timestamp_makes_age_unknown(self):
        now = datetime(2026, 12, 17, tzinfo=timezone.utc)
        created = (now - timedelta(days=4)).isoformat()
        db = Database(objects={"memorial-public": [{
            "path": "memorial/media/ambiguous-updated-time.jpg",
            "created_at": created,
            "updated_at": "not-a-timestamp",
        }]})
        bucket = inventory_storage_orphans(db, now=now)["buckets"]["memorial-public"]
        self.assertEqual(bucket["unknown_age_unreferenced"], 1)
        self.assertEqual(bucket["candidate_count"], 0)

    def test_database_reference_offset_pagination_is_not_snapshot_safe(self):
        source = (ROOT / "workers/storage_orphan_inventory.py").read_text().lower()
        self.assertIn('"snapshot_consistent": false', source)
        self.assertIn('"consistency": "best_effort_non_snapshot_review_only"', source)
        self.assertIn(".range(offset, offset + page_size - 1)", source)
        self.assertIn('"review_only": true', source)
        self.assertNotIn("storage.from_(bucket).remove", source)


if __name__ == "__main__":
    unittest.main(verbosity=2)
