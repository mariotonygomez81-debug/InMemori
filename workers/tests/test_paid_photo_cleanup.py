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
            data = self.db.rows if self.db.claim_data == "default" else self.db.claim_data
            return Result(data, self.db.claim_error)
        if self.name == "release_paid_photo_storage_cleanup":
            return Result(True)
        if self.name == "complete_paid_photo_storage_cleanup":
            if self.db.complete_error:
                raise RuntimeError("database completion unavailable")
            return Result(self.db.complete_result, RuntimeError("completion response error") if self.db.complete_response_error else None)
        raise AssertionError("Unexpected RPC " + self.name)


class Bucket:
    def __init__(self, db): self.db = db

    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.storage_exception:
            raise RuntimeError("Storage unavailable")
        if self.db.storage_error or self.db.storage_none or self.db.storage_partial:
            return Result(None if self.db.storage_none else paths, RuntimeError("Storage rejected") if self.db.storage_error else None)
        for path in paths:
            self.db.storage_objects.discard(path)
        if self.db.storage_lost_response:
            raise RuntimeError("response lost after delete")
        return Result(paths)
    def list(self, folder, options):
        if self.db.storage_list_error:
            return Result(error=RuntimeError("list unavailable"))
        filename = options["search"]
        matches = [
            {"name": path.rsplit("/", 1)[-1]}
            for path in sorted(self.db.storage_objects)
            if path.rsplit("/", 1)[0] == folder and filename in path.rsplit("/", 1)[-1]
        ]
        return Result(matches)


class Storage:
    def __init__(self, db): self.db = db
    def from_(self, bucket):
        self.db.bucket = bucket
        return Bucket(self.db)


class Database:
    def __init__(self, storage_error=False, storage_exception=False, complete_error=False, complete_result=True, claim_error=None, complete_response_error=False, claim_data="default", storage_none=False, storage_partial=False, storage_lost_response=False, storage_list_error=False):
        self.storage_error = storage_error
        self.storage_exception = storage_exception
        self.complete_error = complete_error
        self.complete_result = complete_result
        self.claim_error = claim_error
        self.complete_response_error = complete_response_error
        self.claim_data = claim_data
        self.storage_none = storage_none
        self.storage_partial = storage_partial
        self.storage_lost_response = storage_lost_response
        self.storage_list_error = storage_list_error
        self.storage_objects = {"owner-1/memorial-1/photo.jpg"}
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
        self.assertIn("owner-1/memorial-1/photo.jpg", db.storage_objects)

    def test_partial_storage_removal_keeps_queue_and_reference(self):
        db = Database(storage_partial=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_paid_photo_storage_cleanup")
        self.assertEqual(db.storage_objects, {"owner-1/memorial-1/photo.jpg"})

    def test_partial_removal_can_be_retried_idempotently(self):
        db = Database(storage_partial=True)
        self.assertEqual(cleanup_paid_photo_storage(db)["removed"], 0)
        db.storage_partial = False
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(db.storage_objects, set())

    def test_lost_storage_response_is_reconciled_by_exact_listing(self):
        db = Database(storage_lost_response=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 1)
        self.assertEqual(db.storage_objects, set())

    def test_storage_listing_failure_keeps_queue_and_reference(self):
        db = Database(storage_list_error=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_paid_photo_storage_cleanup")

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


    def test_null_claim_response_fails_closed_without_storage_access(self):
        db = Database(claim_data=None)
        with self.assertRaisesRegex(RuntimeError, "PAID_PHOTO_CLEANUP_CLAIM_INVALID"):
            cleanup_paid_photo_storage(db)
        self.assertEqual(db.removed, [])

    def test_null_storage_remove_response_releases_lease_and_preserves_queue(self):
        db = Database(storage_none=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_paid_photo_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")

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

    def test_hito_226_claim_rpc_disambiguates_media_id_and_preserves_service_role_fence(self):
        migration = (ROOT / "supabase/migrations/082_fix_paid_photo_cleanup_claim_ambiguity.sql").read_text()
        normalized = " ".join(migration.lower().split())
        self.assertIn("create or replace function public.claim_paid_photo_storage_cleanup(p_limit integer default 100)", normalized)
        self.assertIn("on conflict on constraint paid_photo_storage_cleanup_media_id_key do nothing", normalized)
        self.assertNotIn("on conflict(media_id)", normalized)
        self.assertIn("for update skip locked", normalized)
        self.assertIn("lease_token=gen_random_uuid()", normalized)
        self.assertIn("limit p_limit", normalized)
        self.assertIn("raise exception 'service_role_required'", normalized)
        self.assertIn("revoke all on function public.claim_paid_photo_storage_cleanup(integer) from public,anon,authenticated", normalized)
        self.assertIn("grant execute on function public.claim_paid_photo_storage_cleanup(integer) to service_role", normalized)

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

    def test_publication_reservation_rejects_inflight_paid_photo_uploads(self):
        migration = (ROOT / "supabase/migrations/028_paid_photo_publication_serialization.sql").read_text()
        normalized = " ".join(migration.lower().split())
        reserve = migration.split("create or replace function public.reserve_memorial_publication", 1)[1]
        self.assertIn("for update", reserve.lower())
        self.assertIn("mi.upload_status = 'pending'", normalized)
        self.assertLess(reserve.index("mi.upload_status = 'pending'"), reserve.index("insert into public.memorial_publication_reservations"))
        self.assertIn("publication_photo_upload_pending", normalized)

    def test_active_publication_fences_paid_photo_insert_update_reorder_and_delete(self):
        migration = (ROOT / "supabase/migrations/028_paid_photo_publication_serialization.sql").read_text()
        normalized = " ".join(migration.lower().split())
        self.assertIn("before insert or update or delete on public.media_items", normalized)
        self.assertIn("for update", normalized)
        self.assertIn("r.expires_at > clock_timestamp()", normalized)
        self.assertIn("paid_photo_publication_in_progress", normalized)
        self.assertIn("paid_photo_identity_immutable", normalized)
        self.assertIn("new.caption is distinct from old.caption", normalized)
        for field in ("new.upload_status", "new.sort_order", "new.storage_path", "new.content_sha256", "new.replacement_for"):
            self.assertIn(field, normalized)
        self.assertIn("old.upload_status in ('pending','ready')", normalized)

    def test_gallery_and_publication_share_memorial_lock_order(self):
        paid_gallery = (ROOT / "supabase/migrations/014_paid_memorial_photo_gallery.sql").read_text().lower()
        cleanup = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        publication = " ".join((ROOT / "supabase/migrations/028_paid_photo_publication_serialization.sql").read_text().lower().split())
        reserve_photo = paid_gallery.split("create or replace function public.reserve_paid_memorial_photo", 1)[1].split("create or replace function public.finalize_paid_memorial_photo", 1)[0]
        reorder = paid_gallery.split("create or replace function public.reorder_paid_memorial_photos", 1)[1].split("revoke all on function", 1)[0]
        delete = cleanup.split("create or replace function public.request_delete_paid_memorial_photo", 1)[1].split("create or replace function public.claim_paid_photo_storage_cleanup", 1)[0]
        self.assertLess(reserve_photo.index("from public.memorials where id=p_memorial_id for update"), reserve_photo.index("insert into public.media_items"))
        self.assertIn("from public.memorials where id=p_memorial_id and user_id=p_owner_id for update", reorder)
        self.assertIn("from public.memorials where id=target_memorial_id and user_id=p_owner_id for update", delete)
        reserve_publication = publication.split("create or replace function public.reserve_memorial_publication", 1)[1]
        trigger = publication.split("create or replace function public.guard_paid_photo_gallery_during_publication", 1)[1].split("drop trigger", 1)[0]
        self.assertIn("from public.memorials where id = p_memorial_id and user_id = p_owner_id for update", reserve_publication)
        self.assertNotIn("for update", trigger)

    def test_paid_gallery_plan_hash_and_state_invariants_remain_enforced(self):
        migration = (ROOT / "supabase/migrations/014_paid_memorial_photo_gallery.sql").read_text().lower()
        route = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text()
        self.assertIn("media_items_memorial_photo_hash_uidx", migration)
        self.assertIn("unique index", migration)
        self.assertIn("p.max_photos", migration)
        self.assertIn("upload_status in ('ready','pending')", migration)
        self.assertIn('createhash("sha256")', route.lower())
        self.assertIn("paidphotoplanlimit", route.lower())
        self.assertIn("upload_status", route)

    def test_publication_snapshot_is_serialized_before_any_gallery_mutation(self):
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text()
        migration = (ROOT / "supabase/migrations/028_paid_photo_publication_serialization.sql").read_text().lower()
        self.assertLess(route.index('rpc("reserve_memorial_publication"'), route.index('storage.from(PUBLIC_BUCKET).upload'))
        self.assertIn("publication_photo_upload_pending", migration)
        self.assertIn("before insert or update or delete on public.media_items", migration)
        self.assertIn('eq("upload_status", "ready")', route)

    def test_private_photo_delete_hides_public_copy_and_waits_for_public_cleanup(self):
        migration = (ROOT / "supabase/migrations/030_coordinate_paid_photo_public_cleanup.sql").read_text()
        normalized = " ".join(migration.lower().split())
        hide = normalized.split("create or replace function public.hide_public_copy_when_paid_photo_deleting", 1)[1].split("drop trigger", 1)[0]
        guard = normalized.split("create or replace function public.prevent_paid_photo_metadata_delete_before_public_cleanup", 1)[1].split("drop trigger", 1)[0]
        self.assertIn("after update of upload_status on public.media_items", normalized)
        self.assertIn("new.upload_status = 'deleting'", hide)
        self.assertIn("new.public_storage_path is not null", hide)
        self.assertIn("new.public_visible is true", hide)
        self.assertIn("update public.media_items set public_visible = false", hide)
        self.assertIn("before delete on public.media_items", normalized)
        self.assertIn("old.upload_status = 'deleting'", guard)
        self.assertIn("old.public_storage_path is not null", guard)
        self.assertIn("raise exception 'public_storage_cleanup_pending'", guard)
        # Migration 024's leased worker is the only path that clears this reference.
        public_cleanup = (ROOT / "supabase/migrations/024_leased_public_storage_cleanup.sql").read_text().lower()
        self.assertIn("set public_storage_path = null", public_cleanup)
        self.assertIn("public_storage_cleanup_lease_token = p_lease_token", public_cleanup)

    def test_completion_rpc_error_response_is_not_counted_as_removed(self):
        db = Database(complete_response_error=True)
        metrics = cleanup_paid_photo_storage(db)
        self.assertEqual(metrics["removed"], 0)
        self.assertEqual(metrics["failed"], 1)



    def test_failed_upload_cleanup_observes_post_request_grace_before_worker_claim(self):
        recovery = (ROOT / "supabase/migrations/034_upload_cleanup_recovery_grace.sql").read_text()
        paid = recovery.split("create or replace function public.release_paid_memorial_photo", 1)[1].split("create or replace function public.release_free_memorial_photo", 1)[0]
        free = recovery.split("create or replace function public.release_free_memorial_photo", 1)[1].split("revoke all on function", 1)[0]
        delay = "next_attempt_at=greatest(next_attempt_at,clock_timestamp()+interval '15 minutes')"
        self.assertIn("perform public.enqueue_paid_photo_storage_cleanup(changed_id,p_owner_id)", paid.lower())
        self.assertIn(delay, " ".join(paid.lower().split()))
        self.assertIn("perform public.enqueue_paid_photo_storage_cleanup(p_media_id,p_owner_id)", free.lower())
        self.assertIn(delay, " ".join(free.lower().split()))
        queue = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        claim = queue.split("create or replace function public.claim_paid_photo_storage_cleanup", 1)[1].split("create or replace function public.complete_paid_photo_storage_cleanup", 1)[0]
        self.assertIn("q.next_attempt_at <= clock_timestamp()", claim)
        route = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text()
        self.assertIn("export const maxDuration = 300", route)
        self.assertIn('rpc("release_paid_memorial_photo"', route)
        self.assertIn('rpc("release_free_memorial_photo"', route)

    def test_free_preview_photo_reserves_before_storage_and_never_removes_inline(self):
        route = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text()
        free = route.split("async function postFreePreviewPhoto", 1)[1].split("\nexport async function POST", 1)[0]
        self.assertLess(free.index('rpc("reserve_free_memorial_photo"'), free.index('.upload(storagePath, file'))
        self.assertLess(free.index('.upload(storagePath, file'), free.index('rpc("finalize_free_memorial_photo"'))
        self.assertIn('rpc("release_free_memorial_photo"', free)
        self.assertIn('eq("upload_status", "ready")', free)
        self.assertNotIn('.from("media_items").insert', free)
        self.assertNotIn('.storage.from(BUCKET).remove', free)

    def test_free_photo_reservation_is_owner_scoped_and_uses_private_cleanup_queue(self):
        migration = (ROOT / "supabase/migrations/032_free_photo_upload_reservations.sql").read_text()
        normalized = " ".join(migration.lower().split())
        reserve = migration.split("create or replace function public.reserve_free_memorial_photo", 1)[1].split("create or replace function public.finalize_free_memorial_photo", 1)[0]
        finalize = migration.split("create or replace function public.finalize_free_memorial_photo", 1)[1].split("create or replace function public.release_free_memorial_photo", 1)[0]
        release = migration.split("create or replace function public.release_free_memorial_photo", 1)[1].split("revoke all on function", 1)[0]
        self.assertIn("auth.uid() is distinct from p_owner_id", normalized)
        self.assertIn("for update", reserve.lower())
        self.assertIn("order_id is not null", reserve.lower())
        self.assertIn("is_preview_draft is not true", reserve.lower())
        self.assertIn("upload_status in ('ready','pending')", reserve.lower())
        self.assertIn("photo_count >= 3", reserve.lower())
        self.assertIn("'pending'", reserve)
        self.assertIn("upload_status='ready'", finalize)
        self.assertIn("upload_status='deleting'", release)
        self.assertIn("enqueue_paid_photo_storage_cleanup", release)
        self.assertIn("to authenticated", normalized)

    def test_free_pending_uploads_are_recovered_by_bounded_expired_pending_sweep(self):
        queue = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        self.assertIn("upload_status='pending' and media_type='photo'", queue)
        self.assertIn("created_at <= clock_timestamp() - interval '15 minutes'", queue)
        self.assertIn("for update skip locked", queue)
        self.assertIn("limit p_limit", queue)
        self.assertIn("insert into public.paid_photo_storage_cleanup", queue)


    def test_recovery_grace_never_clears_or_overwrites_an_active_lease(self):
        migration = (ROOT / "supabase/migrations/034_upload_cleanup_recovery_grace.sql").read_text().lower()
        paid = migration.split("create or replace function public.release_paid_memorial_photo", 1)[1].split("create or replace function public.release_free_memorial_photo", 1)[0]
        free = migration.split("create or replace function public.release_free_memorial_photo", 1)[1].split("revoke all on function", 1)[0]
        normalized_paid = " ".join(paid.split())
        normalized_free = " ".join(free.split())
        self.assertIn("where media_id=changed_id and lease_token is null", normalized_paid)
        self.assertIn("where media_id=p_media_id and lease_token is null", normalized_free)
        self.assertIn("greatest(next_attempt_at,clock_timestamp()+interval '15 minutes')", normalized_paid)
        self.assertIn("greatest(next_attempt_at,clock_timestamp()+interval '15 minutes')", normalized_free)
        self.assertNotIn("set lease_token=null", migration)
        self.assertNotIn("set lease_expires_at=null", migration)

    def test_repeated_release_does_not_requeue_or_retime_a_deleting_free_photo(self):
        migration = (ROOT / "supabase/migrations/034_upload_cleanup_recovery_grace.sql").read_text().lower()
        free = migration.split("create or replace function public.release_free_memorial_photo", 1)[1].split("revoke all on function", 1)[0]
        normalized = " ".join(free.split())
        self.assertIn("if changed then", normalized)
        self.assertIn("perform public.enqueue_paid_photo_storage_cleanup(p_media_id,p_owner_id)", normalized)
        self.assertLess(normalized.index("if changed then"), normalized.index("perform public.enqueue_paid_photo_storage_cleanup"))
        self.assertIn("return exists(select 1 from public.media_items", normalized)
        self.assertNotIn("else perform public.enqueue_paid_photo_storage_cleanup", normalized)

    def test_release_and_claim_contracts_preserve_due_time_and_token_fencing(self):
        queue = (ROOT / "supabase/migrations/027_paid_photo_storage_cleanup_queue.sql").read_text().lower()
        recovery = (ROOT / "supabase/migrations/034_upload_cleanup_recovery_grace.sql").read_text().lower()
        claim = queue.split("create or replace function public.claim_paid_photo_storage_cleanup", 1)[1].split("create or replace function public.complete_paid_photo_storage_cleanup", 1)[0]
        release = queue.split("create or replace function public.release_paid_photo_storage_cleanup", 1)[1].split("revoke all on function", 1)[0]
        self.assertIn("q.next_attempt_at <= clock_timestamp()", claim)
        self.assertIn("q.lease_token is null or q.lease_expires_at <= clock_timestamp()", claim)
        self.assertIn("lease_token=gen_random_uuid()", claim)
        self.assertIn("where media_id=p_media_id and lease_token=p_lease_token", release)
        self.assertIn("lease_token=null,lease_expires_at=null", release)
        self.assertIn("where media_id=changed_id and lease_token is null", recovery)
        # The release RPC is fenced by the old token; the upload-release RPCs
        # only defer rows without a currently active worker lease.

if __name__ == "__main__":
    unittest.main(verbosity=2)
