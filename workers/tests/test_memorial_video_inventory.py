import unittest
from copy import deepcopy
from pathlib import Path

from workers.memorial_video_inventory import (
    BUCKET,
    inventory_memorial_video_objects,
)

ROOT = Path(__file__).resolve().parents[2]
MEMORIAL = "11111111-1111-4111-8111-111111111111"
JOB = "22222222-2222-4222-8222-222222222222"
TOKEN = "33333333-3333-4333-8333-333333333333"
OLD_TOKEN = "44444444-4444-4444-8444-444444444444"
OTHER_JOB = "55555555-5555-4555-8555-555555555555"


class Result:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, db):
        self.db = db
        self.offset = 0

    def select(self, _columns):
        return self

    def order(self, _column):
        return self

    def range(self, start, _end):
        self.offset = start
        self.page_length = end - start + 1
        if start == 0:
            self.snapshot = self.db.next_job_snapshot()
        return self

    def execute(self):
        if self.db.job_read_error:
            return Result(error=RuntimeError("db unavailable"))
        return Result(data=deepcopy(self.snapshot[self.offset:self.offset + self.page_length]))


class Bucket:
    def __init__(self, db):
        self.db = db

    def list(self, prefix, options):
        if self.db.storage_read_error:
            return Result(error=RuntimeError("storage unavailable"))
        if options["offset"] == 0 and prefix == "":
            self.snapshot = self.db.next_storage_snapshot()
        children = {}
        for path, metadata in self.snapshot.items():
            if prefix and not path.startswith(prefix + "/"):
                continue
            remainder = path[len(prefix) + 1:] if prefix else path
            if not remainder:
                continue
            name, separator, _tail = remainder.partition("/")
            is_folder = bool(separator)
            children.setdefault(name, None if is_folder else metadata)
        rows = []
        for name, metadata in children.items():
            rows.append({
                "name": name,
                "id": None if metadata is None else "object-id",
                "metadata": deepcopy(metadata),
                "created_at": "2026-12-18T00:00:00Z",
                "updated_at": "2026-12-18T00:00:00Z",
            })
        rows.sort(key=lambda row: row["name"])
        start = options["offset"]
        return Result(data=rows[start:start + options["limit"]])


class Storage:
    def __init__(self, db):
        self.db = db

    def from_(self, bucket):
        self.db.buckets_seen.append(bucket)
        return Bucket(self.db)


class Database:
    def __init__(self, jobs=None, objects=None):
        self.jobs = jobs or []
        self.objects = objects or {}
        self.job_snapshots = [deepcopy(self.jobs), deepcopy(self.jobs)]
        self.storage_snapshots = [deepcopy(self.objects), deepcopy(self.objects)]
        self.job_snapshot_index = 0
        self.storage_snapshot_index = 0
        self.page_size = 100
        self.job_read_error = False
        self.storage_read_error = False
        self.buckets_seen = []
        self.storage = Storage(self)

    def table(self, name):
        if name != "render_jobs":
            raise AssertionError("unexpected table")
        return Query(self)

    def next_job_snapshot(self):
        index = min(self.job_snapshot_index, len(self.job_snapshots) - 1)
        self.job_snapshot_index += 1
        return self.job_snapshots[index]

    def next_storage_snapshot(self):
        index = min(self.storage_snapshot_index, len(self.storage_snapshots) - 1)
        self.storage_snapshot_index += 1
        return self.storage_snapshots[index]


def job(status="completed", token=TOKEN, path=None):
    return {
        "id": JOB,
        "memorial_id": MEMORIAL,
        "status": status,
        "render_claim_token": token,
        "generated_video_storage_path": path,
    }


def object_path(token=TOKEN, job_id=JOB, memorial_id=MEMORIAL):
    return f"{memorial_id}/{job_id}/{token}.mp4"


class MemorialVideoInventoryTests(unittest.TestCase):
    def test_referenced_object_is_preserved_and_never_deleted(self):
        path = object_path()
        db = Database([job(path=path)], {path: {"size": 2048, "mimetype": "video/mp4"}})
        report = inventory_memorial_video_objects(db)
        self.assertTrue(report["complete"])
        self.assertEqual(report["referenced_count"], 1)
        self.assertEqual(report["objects"][0]["disposition"], "referenced")
        self.assertFalse(report["deletion_performed"])
        self.assertEqual(db.buckets_seen, [BUCKET, BUCKET])

    def test_current_processing_attempt_is_not_misclassified_as_orphan(self):
        path = object_path()
        db = Database([job(status="processing")], {path: {"size": 4096}})
        report = inventory_memorial_video_objects(db)
        self.assertEqual(report["active_attempt_count"], 1)
        self.assertEqual(report["objects"][0]["disposition"], "active_attempt_unreferenced")

    def test_old_attempt_object_requires_manual_review_not_deletion(self):
        path = object_path(OLD_TOKEN)
        db = Database([job(status="processing")], {path: {"size": 4096}})
        report = inventory_memorial_video_objects(db)
        self.assertEqual(report["review_required_count"], 1)
        self.assertEqual(report["objects"][0]["disposition"], "unreferenced_attempt_manual_review")
        self.assertFalse(report["automatic_cleanup_authorized"])

    def test_unknown_job_and_malformed_paths_require_manual_review(self):
        unknown = object_path(job_id=OTHER_JOB)
        malformed = "not-a-uuid/not-a-job/not-a-token.mp4"
        db = Database([], {unknown: {"size": 1}, malformed: {"size": 2}})
        report = inventory_memorial_video_objects(db)
        self.assertEqual(
            {item["disposition"] for item in report["objects"]},
            {"unknown_job_manual_review", "malformed_path_manual_review"},
        )

    def test_changed_sql_snapshot_fails_closed_without_candidates(self):
        db = Database([], {})
        db.job_snapshots[1] = [job()]
        report = inventory_memorial_video_objects(db)
        self.assertFalse(report["complete"])
        self.assertEqual(report["reason"], "snapshot_changed")
        self.assertEqual(report["objects"], [])

    def test_changed_storage_snapshot_fails_closed_without_candidates(self):
        db = Database([], {})
        db.storage_snapshots[1] = {object_path(): {"size": 10}}
        report = inventory_memorial_video_objects(db)
        self.assertFalse(report["complete"])
        self.assertEqual(report["objects"], [])

    def test_storage_or_sql_read_errors_fail_closed(self):
        db = Database([], {})
        db.storage_read_error = True
        with self.assertRaisesRegex(RuntimeError, "STORAGE_READ_FAILED"):
            inventory_memorial_video_objects(db)
        db = Database([], {})
        db.job_read_error = True
        with self.assertRaisesRegex(RuntimeError, "READ_FAILED"):
            inventory_memorial_video_objects(db)

    def test_pagination_walks_nested_prefixes_and_multiple_pages(self):
        objects = {}
        for index in range(3):
            job_id = f"66666666-6666-4666-8666-{index:012d}"
            token = f"77777777-7777-4777-8777-{index:012d}"
            objects[f"{MEMORIAL}/{job_id}/{token}.mp4"] = {"size": index + 1}
        db = Database([], objects)
        report = inventory_memorial_video_objects(db, page_size=1)
        self.assertTrue(report["complete"])
        self.assertEqual(report["scanned_objects"], 3)

    def test_limits_are_validated(self):
        with self.assertRaises(ValueError):
            inventory_memorial_video_objects(Database(), page_size=0)
        with self.assertRaises(ValueError):
            inventory_memorial_video_objects(Database(), max_storage_entries=0)

    def test_contract_contains_only_select_and_storage_list(self):
        source = (ROOT / "workers/memorial_video_inventory.py").read_text(encoding="utf-8")
        self.assertIn('.select("id,memorial_id,status,render_claim_token,generated_video_storage_path")', source)
        self.assertIn('bucket.list(', source)
        for forbidden in (".remove(", ".upload(", ".download(", ".update(", ".delete(", ".insert(", ".rpc("):
            self.assertNotIn(forbidden, source)


if __name__ == "__main__":
    unittest.main()
