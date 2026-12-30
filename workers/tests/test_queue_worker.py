from __future__ import annotations

import hashlib
import importlib
import sys
import tempfile
import threading
import types
import unittest
from pathlib import Path
from unittest import mock


def _install_optional_dependency_stubs() -> None:
    edge_tts = types.ModuleType("edge_tts")
    edge_tts.Communicate = object

    pil = types.ModuleType("PIL")
    pil.Image = object()
    pil.ImageOps = object()

    supabase = types.ModuleType("supabase")
    supabase.Client = object
    supabase.create_client = mock.Mock()

    sys.modules.setdefault("edge_tts", edge_tts)
    sys.modules.setdefault("PIL", pil)
    sys.modules.setdefault("supabase", supabase)


_install_optional_dependency_stubs()
worker = importlib.import_module("workers.queue_worker")


class FakeResponse:
    def __init__(self, data=None):
        self.data = data


class FakeStorageNotFound(Exception):
    status_code = 404



class FakeQuery:
    def __init__(self, db, table_name):
        self.db = db
        self.table_name = table_name
        self.fields = {}
        self.filters = []
        db.queries.append(self)

    def select(self, *_args, **_kwargs):
        return self

    def update(self, fields):
        self.fields = dict(fields)
        return self

    def eq(self, *args, **_kwargs):
        self.filters.append(args)
        return self

    def order(self, *_args, **_kwargs):
        return self

    def single(self):
        return self

    def execute(self):
        if self.table_name == "memorials" and not self.fields:
            return FakeResponse({
                "user_id": "owner-123",
                "full_name": "Memoria de prueba",
                "epitaph": "Siempre presente",
                "biography_ai_enhanced": "Una historia",
            })
        if self.table_name == "render_jobs":
            self.db.updates.append(dict(self.fields))
            self.db.job.update(self.fields)
        return FakeResponse([])


class FakeStorageBucket:
    def __init__(self, db):
        self.db = db

    def upload(self, path, content, file_options=None):
        self.db.uploads.append((path, bytes(content), dict(file_options or {})))
        if self.db.upload_error == "lost":
            self.db.objects[path] = bytes(content)
            raise RuntimeError("upload response lost after provider accepted object")
        if self.db.upload_error == "failed":
            raise RuntimeError("provider rejected upload")
        if path in self.db.objects and (file_options or {}).get("upsert") == "false":
            raise RuntimeError("object already exists")
        self.db.objects[path] = bytes(content)
        return {"path": path}

    def download(self, path):
        if self.db.download_error:
            raise RuntimeError("storage read unavailable")
        if path not in self.db.objects:
            raise FakeStorageNotFound("object not found")
        return self.db.objects[path]


class FakeStorage:
    def __init__(self, db):
        self.db = db

    def from_(self, _bucket):
        return FakeStorageBucket(self.db)


class FakeRpc:
    def __init__(self, db, name, args):
        self.db = db
        self.name = name
        self.args = args

    def execute(self):
        if self.name == "release_due_time_capsules":
            self.db.capsule_release_calls.append(dict(self.args))
            return FakeResponse({"released_count": self.db.capsules_released})
        if self.name == "claim_next_render_job":
            with self.db.claim_lock:
                if self.db.claimed:
                    return FakeResponse([])
                self.db.claimed = True
                return FakeResponse([dict(self.db.claim_row)])
        if self.name == "advance_render_progress":
            with self.db.progress_lock:
                if self.db.job["status"] != "processing" or self.args.get("p_claim_token") != self.db.job["render_claim_token"]:
                    raise RuntimeError("RENDER_CLAIM_STALE")
                requested = self.args["p_progress"]
                if not 0 <= requested <= 100:
                    raise ValueError("invalid progress")
                if requested >= self.db.job["progress"]:
                    self.db.job["current_step"] = self.args["p_step"]
                self.db.job["progress"] = max(self.db.job["progress"], requested)
                self.db.progress_values.append(self.db.job["progress"])
            return FakeResponse(None)
        if self.name == "list_pending_render_storage_uploads":
            if self.db.job["status"] != "processing" or self.args["p_claim_token"] != self.db.job["render_claim_token"]:
                raise RuntimeError("RENDER_CLAIM_STALE")
            return FakeResponse([
                dict(intent) for intent in self.db.intents
                if intent["job_id"] == self.args["p_job_id"] and intent["status"] in {"pending", "verified"}
            ])
        if self.name == "prepare_render_storage_upload":
            if self.db.job["status"] != "processing" or self.args["p_claim_token"] != self.db.job["render_claim_token"]:
                raise RuntimeError("RENDER_CLAIM_STALE")
            expected = f'{self.db.job["memorial_id"]}/{self.db.job["id"]}/{self.args["p_claim_token"]}.mp4'
            if self.args["p_storage_path"] != expected:
                raise RuntimeError("RENDER_STORAGE_PATH_INVALID")
            existing = next((x for x in self.db.intents if x["storage_path"] == expected), None)
            if existing and (existing["sha256"] != self.args["p_sha256"] or existing["byte_size"] != self.args["p_byte_size"]):
                raise RuntimeError("RENDER_UPLOAD_INTENT_CONFLICT")
            if not existing:
                self.db.intents.append({
                    "job_id": self.args["p_job_id"], "origin_claim_token": self.args["p_claim_token"],
                    "storage_path": expected, "sha256": self.args["p_sha256"],
                    "byte_size": self.args["p_byte_size"], "status": "pending",
                    "verified_by_claim_token": None,
                })
            return FakeResponse(None)
        if self.name == "confirm_render_storage_upload":
            if self.db.job["status"] != "processing" or self.args["p_claim_token"] != self.db.job["render_claim_token"]:
                raise RuntimeError("RENDER_CLAIM_STALE")
            intent = next((x for x in self.db.intents if x["job_id"] == self.args["p_job_id"] and x["storage_path"] == self.args["p_storage_path"]), None)
            if not intent or intent["sha256"] != self.args["p_sha256"] or intent["byte_size"] != self.args["p_byte_size"]:
                raise RuntimeError("RENDER_UPLOAD_INTENT_NOT_FOUND")
            intent["status"] = "verified"
            intent["verified_by_claim_token"] = self.args["p_claim_token"]
            return FakeResponse(None)
        if self.name == "complete_render_job":
            if self.db.job["status"] != "processing" or self.args["p_claim_token"] != self.db.job["render_claim_token"]:
                raise RuntimeError("RENDER_CLAIM_STALE")
            intent = next((x for x in self.db.intents if x["job_id"] == self.args["p_job_id"] and x["storage_path"] == self.args["p_storage_path"]), None)
            if not intent or intent["status"] != "verified" or intent["verified_by_claim_token"] != self.args["p_claim_token"]:
                raise RuntimeError("RENDER_STORAGE_UPLOAD_UNVERIFIED")
            intent["status"] = "completed"
            self.db.job.update({"status":"completed", "progress":85, "generated_video_storage_path":self.args["p_storage_path"], "youtube_upload_status":"pending", "render_claim_token":self.db.job["render_claim_token"]})
            self.db.updates.append({
                "status": "completed", "progress": 85,
                "generated_video_storage_path": self.args["p_storage_path"],
                "youtube_upload_status": "pending",
            })
            if self.db.complete_error:
                raise RuntimeError("completion response lost after commit")
            return FakeResponse(None)
        if self.name == "fail_render_job":
            if self.db.job["status"] != "processing" or self.args["p_claim_token"] != self.db.job["render_claim_token"]:
                raise RuntimeError("RENDER_CLAIM_STALE")
            attempts = int(self.db.job.get("render_attempts") or 1)
            terminal = attempts >= self.args["p_max_attempts"]
            self.db.job.update({
                "status": "failed" if terminal else "pending",
                "render_claim_token": self.db.job["render_claim_token"],
                "error_log": self.args["p_error_message"],
                "current_step": "Render detenido: máximo de intentos alcanzado" if terminal else "Error de render; reintento programado",
                "render_next_attempt_at": None if terminal else "retry-at",
            })
            self.db.updates.append({
                "status": self.db.job["status"],
                "current_step": self.db.job["current_step"],
                "error_log": self.db.job["error_log"],
                "render_next_attempt_at": self.db.job["render_next_attempt_at"],
            })
            return FakeResponse(self.db.job["status"])
        raise AssertionError(f"Unexpected RPC: {self.name}")


class FakeDatabase:
    def __init__(self):
        self.queries = []
        self.job = {
            "id": "job-123",
            "memorial_id": "memorial-456",
            "status": "processing",
            "render_claim_token": "12345678-1234-1234-1234-123456789abc",
            "progress": 1,
            "render_attempts": 1,
            "current_step": "Iniciando render",
        }
        self.claim_row = dict(self.job)
        self.claimed = False
        self.claim_lock = threading.Lock()
        self.progress_lock = threading.Lock()
        self.progress_values = []
        self.updates = []
        self.uploads = []
        self.objects = {}
        self.intents = []
        self.upload_error = None
        self.download_error = False
        self.complete_error = False
        self.capsule_release_calls = []
        self.capsules_released = 2
        self.storage = FakeStorage(self)

    def rpc(self, name, args):
        return FakeRpc(self, name, args)

    def table(self, table_name):
        return FakeQuery(self, table_name)


class RenderQueueLifecycleTests(unittest.TestCase):
    def test_worker_releases_capsules_through_server_side_database_rpc_without_reading_content(self):
        db=FakeDatabase()
        released=worker.release_due_time_capsules(db)
        self.assertEqual(released,2)
        self.assertEqual(db.capsule_release_calls,[{"p_limit":500}])


    def test_capsule_release_scheduler_runs_independently_and_waits_between_server_checks(self):
        class StopAfterWait:
            def __init__(self):
                self.stopped=False
                self.waited=[]
            def is_set(self):
                return self.stopped
            def wait(self,seconds):
                self.waited.append(seconds)
                self.stopped=True
        stop=StopAfterWait()
        with mock.patch.object(worker,"STOP_REQUESTED",stop), \
             mock.patch.object(worker,"db_client",return_value=FakeDatabase()), \
             mock.patch.object(worker,"release_due_time_capsules",return_value=1) as release:
            worker.capsule_release_scheduler()
        release.assert_called_once()
        self.assertEqual(stop.waited,[max(10,worker.CAPSULE_RELEASE_INTERVAL_SECONDS)])

    def test_worker_download_query_uses_only_finalized_gallery_photos(self):
        db = FakeDatabase()
        with tempfile.TemporaryDirectory() as temp:
            result = worker.download_photos(db, "memorial-456", Path(temp))
        self.assertEqual(result, [])
        media_query = next(query for query in db.queries if query.table_name == "media_items")
        self.assertIn(("upload_status", "ready"), media_query.filters)
        self.assertIn(("media_type", "photo"), media_query.filters)

    def test_claim_uses_atomic_database_rpc_and_attempt_limit(self):
        db = FakeDatabase()
        with mock.patch.object(worker, "MAX_ATTEMPTS", 4):
            claimed = worker.claim_job(db)
        self.assertEqual(claimed["id"], "job-123")
        self.assertEqual(claimed["render_attempts"], 1)

    def test_concurrent_claimers_receive_a_job_only_once(self):
        db = FakeDatabase()
        results = []
        barrier = threading.Barrier(12)

        def claim():
            barrier.wait(timeout=2)
            results.append(worker.claim_job(db))

        threads = [threading.Thread(target=claim) for _ in range(12)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=2)

        self.assertTrue(all(not thread.is_alive() for thread in threads))
        self.assertEqual(sum(result is not None for result in results), 1)

    def test_progress_is_monotonic_even_when_updates_arrive_out_of_order(self):
        db = FakeDatabase()
        with mock.patch.object(worker, "write_heartbeat"):
            for value, step in [(10, "Fotos"), (55, "Render"), (35, "Narración"), (82, "Storage"), (100, "Fin")]:
                worker.progress(db, "job-123", db.job["render_claim_token"], value, step)

        self.assertEqual(db.job["progress"], 100)
        self.assertEqual(db.job["current_step"], "Fin")
        self.assertEqual(db.progress_values, [10, 55, 55, 82, 100])

    def test_progress_rejects_out_of_range_values_before_database_call(self):
        db = FakeDatabase()
        with mock.patch.object(worker, "write_heartbeat"):
            with self.assertRaises(ValueError):
                worker.progress(db, "job-123", db.job["render_claim_token"], 101, "Fuera de rango")
        self.assertEqual(db.progress_values, [])

    def test_failed_render_is_requeued_with_backoff_without_resetting_progress(self):
        db = FakeDatabase()
        db.job["progress"] = 55
        with mock.patch.object(worker, "MAX_ATTEMPTS", 5), mock.patch.object(
            worker, "download_photos", side_effect=RuntimeError("FFmpeg input unavailable")
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))

        final = db.updates[-1]
        self.assertEqual(final["status"], "pending")
        self.assertEqual(final["current_step"], "Error de render; reintento programado")
        self.assertEqual(final["error_log"], "FFmpeg input unavailable")
        self.assertNotIn("progress", final)
        self.assertIsNotNone(final["render_next_attempt_at"])

    def test_max_attempt_failure_becomes_terminal(self):
        db = FakeDatabase()
        db.job["render_attempts"] = 5
        with mock.patch.object(worker, "MAX_ATTEMPTS", 5), mock.patch.object(
            worker, "download_photos", side_effect=RuntimeError("permanent failure")
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))

        final = db.updates[-1]
        self.assertEqual(final["status"], "failed")
        self.assertEqual(final["current_step"], "Render detenido: máximo de intentos alcanzado")
        self.assertIsNone(final["render_next_attempt_at"])
        self.assertNotIn("progress", final)

    def test_success_persists_private_mp4_then_marks_youtube_pending_idempotently(self):
        db = FakeDatabase()
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"x" * 2048)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
            first_update = dict(db.updates[-1])


        self.assertEqual(first_update["status"], "completed")
        self.assertEqual(first_update["progress"], 85)
        self.assertEqual(first_update["youtube_upload_status"], "pending")
        self.assertEqual(first_update["generated_video_storage_path"], "memorial-456/job-123/12345678-1234-1234-1234-123456789abc.mp4")
        self.assertEqual(len(db.uploads), 1)
        self.assertEqual(db.uploads[0][2], {"content-type": "video/mp4", "upsert": "false"})


    def test_upload_response_lost_after_storage_acceptance_is_reconciled_by_exact_bytes(self):
        db = FakeDatabase()
        db.upload_error = "lost"
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"x" * 2048)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(len(db.uploads), 1)
        self.assertEqual(db.intents[0]["status"], "completed")
        self.assertEqual(db.objects[db.job["generated_video_storage_path"]], b"x" * 2048)

    def test_existing_identical_object_from_prior_claim_is_adopted_without_upload(self):
        db = FakeDatabase()
        old_token = db.job["render_claim_token"]
        old_path = f'memorial-456/job-123/{old_token}.mp4'
        content = b"same mp4" * 256
        db.objects[old_path] = content
        db.intents.append({
            "job_id": "job-123", "origin_claim_token": old_token, "storage_path": old_path,
            "sha256": hashlib.sha256(content).hexdigest(), "byte_size": len(content),
            "status": "pending", "verified_by_claim_token": None,
        })
        new_token = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        db.job["render_claim_token"] = new_token
        job = dict(db.job)
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(content)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, job)
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(db.job["generated_video_storage_path"], old_path)
        self.assertEqual(db.intents[0]["verified_by_claim_token"], new_token)
        self.assertEqual(db.uploads, [])

    def test_mismatched_old_object_is_never_adopted_or_overwritten(self):
        db = FakeDatabase()
        old_token = db.job["render_claim_token"]
        old_path = f'memorial-456/job-123/{old_token}.mp4'
        db.objects[old_path] = b"not the generated video"
        db.intents.append({
            "job_id": "job-123", "origin_claim_token": old_token, "storage_path": old_path,
            "sha256": hashlib.sha256(b"expected previous video").hexdigest(),
            "byte_size": len(b"expected previous video"), "status": "pending",
            "verified_by_claim_token": None,
        })
        new_token = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
        db.job["render_claim_token"] = new_token
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"new mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertNotEqual(db.job["generated_video_storage_path"], old_path)
        self.assertEqual(db.objects[old_path], b"not the generated video")
        self.assertEqual(len(db.uploads), 1)

    def test_absent_object_after_failed_upload_keeps_durable_intent_for_late_materialization(self):
        db = FakeDatabase()
        db.upload_error = "failed"
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"late mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "pending")
        self.assertEqual(len(db.intents), 1)
        self.assertEqual(db.intents[0]["status"], "pending")
        path = db.intents[0]["storage_path"]
        db.objects[path] = b"late mp4" * 300
        db.upload_error = None
        new_token = "cccccccc-cccc-cccc-cccc-cccccccccccc"
        db.job.update({"status": "processing", "render_claim_token": new_token})
        with mock.patch.object(worker, "download_photos", return_value=[Path("photo.jpg")]), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"late mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(db.job["generated_video_storage_path"], path)
        self.assertEqual(len(db.uploads), 1)

    def test_storage_read_failure_preserves_processing_claim_and_intent(self):
        db = FakeDatabase()
        db.download_error = True
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"uncertain mp4" * 200)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "processing")
        self.assertEqual(len(db.intents), 1)
        self.assertEqual(db.intents[0]["status"], "pending")
        self.assertEqual(db.updates, [])

    def test_retry_after_uncertain_read_reconciles_without_duplicate_upload(self):
        db = FakeDatabase()
        db.download_error = True
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"retry mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(len(db.uploads), 1)
        db.download_error = False
        with mock.patch.object(worker, "download_photos", return_value=[Path("photo.jpg")]), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"retry mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(len(db.uploads), 1)

    def test_upload_response_with_absent_object_requeues_but_retains_intent(self):
        db = FakeDatabase()
        db.upload_error = "failed"
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"absent mp4" * 300)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "pending")
        self.assertEqual(db.intents[0]["status"], "pending")
        self.assertEqual(db.objects, {})

    def test_storage_completion_is_fenced_when_lease_token_changes(self):
        db = FakeDatabase()
        old_token = db.job["render_claim_token"]
        content = b"lease-bound mp4" * 200
        old_path = f'memorial-456/job-123/{old_token}.mp4'
        digest = hashlib.sha256(content).hexdigest()
        db.intents.append({
            "job_id": "job-123", "origin_claim_token": old_token, "storage_path": old_path,
            "sha256": digest, "byte_size": len(content), "status": "pending",
            "verified_by_claim_token": None,
        })
        db.objects[old_path] = content
        db.job["render_claim_token"] = "dddddddd-dddd-dddd-dddd-dddddddddddd"
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(content)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(db.job["render_claim_token"], "dddddddd-dddd-dddd-dddd-dddddddddddd")
        self.assertEqual(db.job["generated_video_storage_path"], old_path)



    def test_completion_response_lost_after_commit_never_fails_confirmed_render(self):
        db = FakeDatabase()
        db.complete_error = True
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "synthesize_narration", new=mock.AsyncMock(return_value=False)
        ), mock.patch.object(
            worker, "render_slideshow", side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"completion mp4" * 200)
        ), mock.patch.object(worker, "write_heartbeat"):
            worker.process_job(db, dict(db.job))
        self.assertEqual(db.job["status"], "completed")
        self.assertEqual(db.intents[0]["status"], "completed")
        self.assertFalse(any(update.get("status") in {"pending", "failed"} for update in db.updates))

    def test_per_job_audio_options_apply_safe_defaults_and_reject_tampering(self):
        self.assertEqual(worker.render_audio_options({})["include_narration"], True)
        self.assertEqual(worker.render_audio_options({"options": {
            "voice_id": "es-AR-TomasNeural", "include_narration": False, "music_track": "none",
        }}), {"voice_id": "es-AR-TomasNeural", "include_narration": False, "music_track": "none"})
        for invalid in [{"voice_id": "untrusted"}, {"include_narration": "false"}, {"music_track": "https://example.invalid/a.mp3"}]:
            with self.assertRaises(RuntimeError):
                worker.render_audio_options({"options": invalid})
        track_id = "12345678-1234-1234-1234-123456789abc"
        memorial_track = {
            "options": {
                "voice_id": "es-AR-ElenaNeural",
                "include_narration": False,
                "music_track": "memorial_track",
            },
            "music_track_id": track_id,
        }
        with self.assertRaises(RuntimeError):
            worker.render_audio_options(memorial_track)
        with mock.patch.object(worker, "MEMORIAL_AUDIO_WORKER_RELEASED", True):
            self.assertEqual(worker.render_audio_options(memorial_track)["music_track"], "memorial_track")
            with self.assertRaises(RuntimeError):
                worker.render_audio_options({"options": memorial_track["options"]})
        with self.assertRaises(RuntimeError):
            worker.render_audio_options({"options": {"music_track": "none"}, "music_track_id": track_id})

    def test_private_memorial_track_is_downloaded_into_the_job_temp_folder_and_mixed(self):
        db = FakeDatabase()
        track_id = "12345678-1234-1234-1234-123456789abc"
        job = dict(db.job)
        job["music_track_id"] = track_id
        job["options"] = {
            "voice_id": "es-AR-TomasNeural",
            "include_narration": False,
            "music_track": "memorial_track",
        }
        private_track = Path("private-track.mp3")
        with mock.patch.object(
            worker, "download_photos", return_value=[Path("photo.jpg")]
        ), mock.patch.object(
            worker, "download_memorial_audio_track", return_value=private_track
        ) as download_track, mock.patch.object(
            worker, "render_slideshow",
            side_effect=lambda _photos, output, _audio, _folder, _music=None, **_kwargs: output.write_bytes(b"x" * 2048),
        ) as render, mock.patch.object(worker, "write_heartbeat"), mock.patch.object(
            worker, "MEMORIAL_AUDIO_WORKER_RELEASED", True
        ):
            worker.process_job(db, job)

        download_track.assert_called_once()
        self.assertEqual(download_track.call_args.args[0], db)
        self.assertEqual(download_track.call_args.args[1]["music_track_id"], track_id)
        self.assertEqual(download_track.call_args.args[2], "owner-123")
        self.assertIs(render.call_args.args[4], private_track)
        self.assertIsNone(render.call_args.args[2])
        self.assertEqual(db.updates[-1]["status"], "completed")

    def test_private_memorial_audio_worker_release_latch_stays_closed_by_default(self):
        self.assertFalse(worker.MEMORIAL_AUDIO_WORKER_RELEASED)
        with self.assertRaises(RuntimeError):
            worker.render_audio_options({
                "options": {"music_track": "memorial_track"},
                "music_track_id": "12345678-1234-1234-1234-123456789abc",
            })

    def test_music_track_requires_an_existing_absolute_local_audio_file(self):
        with tempfile.TemporaryDirectory() as temp:
            track = Path(temp) / "instrumental.mp3"
            track.write_bytes(b"audio")
            self.assertEqual(worker.resolve_music_track(str(track)), track.resolve())
            self.assertIsNone(worker.resolve_music_track(""))
            with self.assertRaises(RuntimeError):
                worker.resolve_music_track("https://example.invalid/music.mp3")
            with self.assertRaises(RuntimeError):
                worker.resolve_music_track(str(Path(temp) / "missing.mp3"))
            unsupported = Path(temp) / "track.exe"
            unsupported.write_bytes(b"audio")
            with self.assertRaises(RuntimeError):
                worker.resolve_music_track(str(unsupported))

    def test_slideshow_mixes_and_ducks_instrumental_under_narration(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            photo = folder / "photo.jpg"; photo.write_bytes(b"photo")
            narration = folder / "voice.mp3"; narration.write_bytes(b"voice")
            music = folder / "music.mp3"; music.write_bytes(b"music")
            output = folder / "output.mp4"
            with mock.patch.object(worker, "run") as run_mock, mock.patch.object(worker, "photo_aspect_ratios", return_value=[1.5]):
                worker.render_slideshow([photo], output, narration, folder, music)
            final_command = run_mock.call_args_list[-1].args[0]
            filter_graph = final_command[final_command.index("-filter_complex") + 1]
            self.assertIn("volume=0.18", filter_graph)
            self.assertIn("sidechaincompress", filter_graph)
            self.assertIn("attack=20:release=500", filter_graph)
            self.assertIn("amix=inputs=2", filter_graph)
            self.assertIn(str(music), final_command)
            self.assertIn("-shortest", final_command)

    def test_slideshow_can_use_instrumental_without_narration(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            photo = folder / "photo.jpg"; photo.write_bytes(b"photo")
            music = folder / "music.mp3"; music.write_bytes(b"music")
            output = folder / "output.mp4"
            with mock.patch.object(worker, "run") as run_mock, mock.patch.object(worker, "photo_aspect_ratios", return_value=[1.5]):
                worker.render_slideshow([photo], output, None, folder, music)
            final_command = run_mock.call_args_list[-1].args[0]
            self.assertIn("[1:a]volume=0.18[aout]", final_command)
            self.assertIn(str(music), final_command)
            self.assertIn("-shortest", final_command)

    def test_slideshow_without_configured_music_keeps_narration_only_path(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            photo = folder / "photo.jpg"; photo.write_bytes(b"photo")
            narration = folder / "voice.mp3"; narration.write_bytes(b"voice")
            output = folder / "output.mp4"
            with mock.patch.object(worker, "run") as run_mock, mock.patch.object(worker, "photo_aspect_ratios", return_value=[1.5]):
                worker.render_slideshow([photo], output, narration, folder)
            final_command = run_mock.call_args_list[-1].args[0]
            self.assertIn("1:a:0", final_command)
            self.assertNotIn("-filter_complex", final_command)

    def test_monotonic_progress_migration_uses_atomic_greatest_and_locked_claim(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "007_render_progress_monotonic.sql"
        ).read_text(encoding="utf-8")
        self.assertIn("greatest(coalesce(progress, 0), p_progress)", migration.lower())
        self.assertIn("for update", migration.lower())
        self.assertIn("skip locked", migration.lower())
        self.assertIn("grant execute on function public.advance_render_progress", migration.lower())
        self.assertIn("to service_role", migration.lower())

    def test_fencing_migration_requires_claim_token_for_every_render_mutation(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "043_fence_render_execution_attempts.sql"
        ).read_text(encoding="utf-8").lower()
        self.assertIn("render_claim_token = new_claim_token", migration)
        self.assertIn("and render_claim_token = p_claim_token", migration)
        self.assertIn("guard_render_job_execution_writes", migration)
        self.assertIn("render_claim_required", migration)
        self.assertIn("set_config('inmemori.render_claim_operation'", migration)
        self.assertIn("create or replace function public.complete_render_job", migration)
        self.assertIn("create or replace function public.fail_render_job", migration)
        self.assertIn("new.render_claim_token is not distinct from old.render_claim_token", migration)
        self.assertIn("upsert", Path(__file__).resolve().parents[1].joinpath("queue_worker.py").read_text(encoding="utf-8").lower())
        self.assertIn("to service_role", migration)
        self.assertIn("revoke all on function public.advance_render_progress(uuid, uuid, integer, text)", migration)


    def test_durable_render_upload_intents_migration_is_token_fenced_and_byte_bound(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "050_durable_render_storage_upload_intents.sql"
        ).read_text(encoding="utf-8").lower()
        self.assertIn("render_storage_upload_intents", migration)
        self.assertIn("sha256", migration)
        self.assertIn("byte_size", migration)
        self.assertIn("verified_by_claim_token", migration)
        self.assertIn("render_claim_token = p_claim_token", migration)
        self.assertIn("render_storage_upload_unverified", migration)
        self.assertIn("grant execute on function public.prepare_render_storage_upload", migration)
        self.assertIn("to service_role", migration)

    def test_queue_migration_preserves_atomic_recovery_and_attempt_ceiling(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "006_render_enqueue_and_retry.sql"
        ).read_text(encoding="utf-8")
        self.assertIn("for update", migration.lower())
        self.assertIn("skip locked", migration.lower())
        self.assertIn("updated_at < now() - interval '20 minutes'", migration)
        self.assertIn("render_attempts < p_max_attempts", migration)
        self.assertIn("render_next_attempt_at <= now()", migration)


    def test_private_audio_cleanup_latch_closed_performs_zero_database_or_storage_work(self):
        db = FakeDatabase()
        with mock.patch.object(worker, "MEMORIAL_AUDIO_WORKER_RELEASED", False):
            with mock.patch.object(worker, "db_client", side_effect=AssertionError("DB client must not be created")) as create_db:
                with mock.patch.object(worker, "cleanup_private_memorial_audio") as cleanup:
                    metrics, retained_db = worker.run_private_memorial_audio_cleanup_cycle()
        self.assertIsNone(metrics)
        self.assertIsNone(retained_db)
        create_db.assert_not_called()
        cleanup.assert_not_called()
        self.assertEqual(db.uploads, [])
        self.assertEqual(db.capsule_release_calls, [])

    def test_private_audio_cleanup_latch_closed_skips_rpc_and_storage_even_with_cached_db(self):
        db = FakeDatabase()
        with mock.patch.object(worker, "MEMORIAL_AUDIO_WORKER_RELEASED", False):
            with mock.patch.object(worker, "cleanup_private_memorial_audio") as cleanup:
                metrics, retained_db = worker.run_private_memorial_audio_cleanup_cycle(db)
        self.assertIsNone(metrics)
        self.assertIs(retained_db, db)
        cleanup.assert_not_called()
        self.assertEqual(db.queries, [])
        self.assertEqual(db.uploads, [])
        self.assertEqual(db.capsule_release_calls, [])

    def test_private_audio_cleanup_latch_open_runs_one_bounded_cleanup_cycle(self):
        db = FakeDatabase()
        expected = {"checked": 1, "removed": 1, "failed": 0, "oldest_pending_hours": 0.5}
        with mock.patch.object(worker, "MEMORIAL_AUDIO_WORKER_RELEASED", True):
            with mock.patch.object(worker, "db_client", return_value=db) as create_db:
                with mock.patch.object(worker, "cleanup_private_memorial_audio", return_value=expected) as cleanup:
                    metrics, retained_db = worker.run_private_memorial_audio_cleanup_cycle()
        self.assertEqual(metrics, expected)
        self.assertIs(retained_db, db)
        create_db.assert_called_once_with()
        cleanup.assert_called_once_with(db, limit=100)


class TitleCardRenderingTests(unittest.TestCase):
    def test_cards_surround_photos_and_narration_is_padded(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            photo = folder / "photo.jpg"
            with mock.patch.object(worker, "run") as run, \
                 mock.patch.object(worker, "write_title_card") as card, \
                 mock.patch.object(worker, "photo_aspect_ratios", return_value=[1.5]), \
                 mock.patch.object(worker, "automatic_visual_plan", return_value=[{"seconds": 5, "motion": "still"}]):
                worker.render_slideshow([photo], folder / "out.mp4", folder / "voice.mp3", folder,
                                        title="María", dedication="Siempre presente")
            self.assertEqual(card.call_args_list, [
                mock.call("María", folder / "card-opening.png", dedication=False),
                mock.call("Siempre presente", folder / "card-dedication-0.png", dedication=True),
            ])
            concat = (folder / "concat.txt").read_text()
            self.assertLess(concat.index("card-opening"), concat.index("segment-000"))
            self.assertLess(concat.index("segment-000"), concat.index("card-dedication-0"))
            self.assertIn("apad", run.call_args.args[0])


if __name__ == "__main__":
    unittest.main(verbosity=2)
