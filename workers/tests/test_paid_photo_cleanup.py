import unittest
from pathlib import Path

from workers.paid_photo_cleanup import BUCKET, cleanup_paid_photo_storage

ROOT = Path(__file__).resolve().parents[2]


class Result:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Rpc:
    def __init__(self, db, name, args):
        self.db, self.name, self.args = db, name, args

    def execute(self):
        self.db.calls.append((self.name, self.args))
        if self.name == "claim_paid_photo_storage_cleanup":
            return Result(self.db.rows, self.db.claim_error)
        if self.name == "release_paid_photo_storage_cleanup":
            return Result(True)
        if self.name == "complete_paid_photo_storage_cleanup":
            if self.db.complete_error:
                raise RuntimeError("database completion unavailable")
            return Result(self.db.complete_result)
        raise AssertionError("Unexpected RPC " + self.name)


class Bucket:
    def __init__(self, db): self.db = db

    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.storage_exception:
            raise RuntimeError("Storage unavailable")
        return Result(paths, RuntimeError("Storage rejected") if self.db.storage_error else None)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, storage_exception=False, complete_error=False, complete_result=True, claim_error=None):
        self.storage_error = storage_error
        self.storage_exception = storage_exception
        self.complete_error = complete_error
        self.complete_result = complete_result
        self.claim_error = claim_error
        self.rows = [{
            "media_id": "media-1", "owner_id": "owner-1", "memorial_id": "memorial-1",
            "storage_path": "owner-1/memorial-1/photo.jpg", "lease_token": "lease-1",
            "requested_at": "2026-12-16T10:00:00+00:00",
        }]
        self.calls, self.removed, self.bucket = [], [], None
        self.storage = Storage(self)

    def rpc(self, name, args): return Rpc(self, name, args)


class PaidPhotoCleanupTests(unittest.TestCase):
    def test_claim_remove_then_complete_fenced_by_media_path_and_token(self):
        db = Database()
        metrics = cleanup_paid_photo_storage(db, limit=25)
        self.assertEqual(db.bucket, BUCKET)
        self.assertEqual(db.removed, ["owner-1/memorial-1/photo.jpg"])
        self.assertEqual([name for name, _ in db.calls], [
            "claim_paid_photo_storage_cleanup", "complete_paid_photo_storage_cleanup"
        ])
        self.assertEqual(db.calls[0][1], {"p_limit": 25})
        self.assertEqual(db.calls[1][1], {
            "p_media_id": "media-1", "p_storage_path": "owner-1/memorial-1/photo.jpg",
            "p_lease_token": "lease-1",
        })
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(metrics["failed"], 0)

    def test_storage_error_releases_lease_for_exponential_retry(self):
        db = Database(storage_error=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_paid_photo_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_lease_token"], "lease-1")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")

    def test_storage_exception_releases_lease(self):
        db = Database(storage_exception=True)
        self.assertEqual(cleanup_paid_photo_storage(db)["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_paid_photo_storage_cleanup")

    def test_completion_failure_keeps_queue_and_reference_for_expiry_retry(self):
        db = Database(complete_error=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.removed, ["owner-1/memorial-1/photo.jpg"])
        self.assertEqual(db.calls[-1][0], "complete_paid_photo_storage_cleanup")

    def test_stale_or_unconfirmed_lease_is_not_reported_as_removed(self):
        db = Database(complete_result=False)
        self.assertEqual(cleanup_paid_photo_storage(db)["removed"], 0)

    def test_claim_failure_fails_closed_without_storage_access(self):
        db = Database(claim_error=RuntimeError("RPC unavailable"))
        with self.assertRaises(RuntimeError):
            cleanup_paid_photo_storage(db)
        self.assertEqual(db.removed, [])

    def test_batch_limit_is_bounded(self):
        for limit in (0, -1, 501):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                cleanup_paid_photo_storage(Database(), limit=limit)

    def test_migration_uses_private_queue_token_fencing_and_reconciles_abandoned_uploads(self):
        migration = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text()
        normalized = " ".join(migration.lower().split())
        self.assertEqual(migration.count("$" * 2), 18)
        self.assertEqual(migration.lower().count("create or replace function"), 9)
        self.assertNotIn(" as $;", migration)
        self.assertNotIn("\n$;", migration)
        for marker in (
            "create table if not exists public.paid_photo_storage_cleanup",
            "references public.media_items(id)",
            "create or replace function public.delete_paid_memorial_photo",
            "create or replace function public.guard_paid_photo_cleanup_reference",
            "paid_photo_cleanup_in_progress",
            "perform public.request_delete_paid_memorial_photo",
            "enable row level security",
            "revoke all on public.paid_photo_storage_cleanup from public,anon,authenticated",
            "upload_status in ('pending','ready','deleting')",
            "for update skip locked",
            "lease_token=gen_random_uuid()",
            "lease_token=p_lease_token",
            "interval '15 minutes'",
            "limit p_limit",
            "stale_candidates",
            "select abandoned.id,abandoned.owner_id,abandoned.memorial_id,abandoned.storage_path from abandoned",
            "on conflict(media_id) do nothing",
            "least(21600,30*(2^least(greatest(attempts-1,0),10))::integer)",
            "grant execute on function public.claim_paid_photo_storage_cleanup(integer) to service_role",
        ):
            self.assertIn(marker, normalized)

    def test_delete_and_replacement_keep_metadata_until_storage_completion(self):
        migration = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text()
        finalize = migration.split("create or replace function public.finalize_paid_memorial_photo", 1)[1].split("create or replace function public.request_delete_paid_memorial_photo", 1)[0]
        delete = migration.split("create or replace function public.request_delete_paid_memorial_photo", 1)[1].split("create or replace function public.claim_paid_photo_storage_cleanup", 1)[0]
        complete = migration.split("create or replace function public.complete_paid_photo_storage_cleanup", 1)[1].split("create or replace function public.release_paid_photo_storage_cleanup", 1)[0]
        self.assertIn("upload_status='deleting'", finalize)
        self.assertIn("enqueue_paid_photo_storage_cleanup", finalize)
        self.assertNotIn("delete from public.media_items where id=item.replacement_for", finalize.lower())
        self.assertIn("upload_status='deleting'", delete)
        self.assertIn("enqueue_paid_photo_storage_cleanup", delete)
        self.assertIn("upload_status='deleting'", complete)
        self.assertIn("delete from public.media_items", complete.lower())
        self.assertLess(complete.index("for update"), complete.index("delete from public.paid_photo_storage_cleanup"))

    def test_route_never_deletes_paid_storage_before_database_queue_commit(self):
        route = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text()
        delete = route.split("export async function DELETE", 1)[1]
        self.assertIn('rpc("request_delete_paid_memorial_photo"', delete)
        self.assertNotIn('admin.storage.from(BUCKET).remove', delete)
        self.assertNotIn('rpc("delete_paid_memorial_photo"', delete)
        post = route.split("export async function POST", 1)[1].split("export async function PATCH", 1)[0]
        self.assertIn('rpc("release_paid_memorial_photo"', post)
        self.assertNotIn("replacedStoragePath", post)
        self.assertNotIn("admin.storage.from(BUCKET).remove", post)
        self.assertIn("export const maxDuration = 300", route)

    def test_queue_worker_is_scheduled_in_render_worker(self):
        worker = (ROOT / "workers/queue_worker.py").read_text()
        self.assertIn("cleanup_paid_photo_storage", worker)
        self.assertIn("PAID_PHOTO_CLEANUP_INTERVAL_SECONDS", worker)
        self.assertIn("paid_photo_cleanup_scheduler", worker)
        self.assertIn("name=\"paid-photo-storage-cleanup\"", worker)


if __name__ == "__main__":
    unittest.main(verbosity=2)
