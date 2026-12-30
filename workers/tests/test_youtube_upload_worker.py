from __future__ import annotations

import importlib
import sys
import tempfile
import types
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock


def _module(name: str) -> types.ModuleType:
    module = types.ModuleType(name)
    module.__path__ = []
    sys.modules[name] = module
    return module


# Keep CI independent from Google SDK, Supabase SDK and OAuth credentials.
google = _module("google")
google_auth = _module("google.auth")
google_auth_exceptions = types.ModuleType("google.auth.exceptions")


class FakeRefreshError(Exception):
    pass


google_auth_exceptions.RefreshError = FakeRefreshError
google_auth.exceptions = google_auth_exceptions
sys.modules["google.auth.exceptions"] = google_auth_exceptions
google_transport = _module("google.auth.transport")
google_requests = types.ModuleType("google.auth.transport.requests")
google_requests.Request = type("Request", (), {})
google_oauth = _module("google.oauth2")
google_credentials = types.ModuleType("google.oauth2.credentials")
google_credentials.Credentials = type("Credentials", (), {})
google_auth_transport = _module("google.auth.transport")
sys.modules["google.auth.transport.requests"] = google_requests
sys.modules["google.oauth2.credentials"] = google_credentials

google_api = _module("googleapiclient")
google_discovery = types.ModuleType("googleapiclient.discovery")
google_discovery.build = mock.Mock()
google_errors = types.ModuleType("googleapiclient.errors")


class FakeHttpError(Exception):
    def __init__(self, message="HTTP error", status=500, reason=None):
        super().__init__(message)
        self.resp = types.SimpleNamespace(status=status)
        self.content = (
            ('{"error":{"errors":[{"reason":"' + reason + '"}]}}').encode("utf-8")
            if reason else b'{"error":{}}'
        )


google_errors.HttpError = FakeHttpError
google_http = types.ModuleType("googleapiclient.http")


class FakeMediaFileUpload:
    def __init__(self, filename, **kwargs):
        self.filename = filename
        self.kwargs = kwargs


google_http.MediaFileUpload = FakeMediaFileUpload
sys.modules["googleapiclient.discovery"] = google_discovery
sys.modules["googleapiclient.errors"] = google_errors
sys.modules["googleapiclient.http"] = google_http

supabase = types.ModuleType("supabase")
supabase.Client = object
supabase.create_client = mock.Mock()
sys.modules["supabase"] = supabase

worker = importlib.import_module("workers.youtube_upload_worker")


class FakeResponse:
    def __init__(self, data=None):
        self.data = data


class FakeQuery:
    def __init__(self, db, table):
        self.db = db
        self.table_name = table
        self.fields = {}
        self.selected = False

    def select(self, *_args, **_kwargs):
        self.selected = True
        return self

    def update(self, fields):
        self.fields = dict(fields)
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def single(self):
        return self

    def execute(self):
        if self.table_name == "memorials" and self.selected:
            return FakeResponse({"full_name": "Una historia familiar"})
        if self.table_name == "render_jobs":
            self.db.updates.append(dict(self.fields))
            self.db.job.update(self.fields)
        return FakeResponse([{"id": self.db.job["id"]}] if self.table_name == "render_jobs" else None)


class FakeRpc:
    def __init__(self, db, name, args):
        self.db, self.name, self.args = db, name, args

    def execute(self):
        self.db.rpc_calls.append((self.name, self.args))
        if self.name == "claim_next_youtube_upload":
            return FakeResponse([dict(self.db.claim_row)] if self.db.claim_row else [])
        if self.name == "renew_youtube_upload_lease":
            if self.args["p_claim_token"] != self.db.job.get("youtube_upload_claim_token") or self.db.job.get("youtube_upload_status") != "processing":
                raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_STALE")
            self.db.renewals.append(dict(self.args))
            return FakeResponse(None)
        if self.name == "complete_youtube_upload":
            if self.args["p_claim_token"] != self.db.job.get("youtube_upload_claim_token") or self.db.job.get("youtube_upload_status") != "processing":
                raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_STALE")
            if self.db.fail_complete_once:
                self.db.fail_complete_once = False
                raise ConnectionError("Supabase completion temporarily unavailable")
            self.db.completed.append(dict(self.args))
            self.db.job.update({"youtube_upload_status": "uploaded", "youtube_video_id": self.args["p_video_id"], "youtube_upload_lease_expires_at": None})
            return FakeResponse(None)
        if self.name == "fail_youtube_upload":
            if self.args["p_claim_token"] != self.db.job.get("youtube_upload_claim_token") or self.db.job.get("youtube_upload_status") != "processing":
                raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_STALE")
            update = {"youtube_upload_status": self.args["p_status"], "youtube_upload_error": self.args["p_error"], "youtube_next_attempt_at": self.args["p_next_attempt_at"], "youtube_upload_lease_expires_at": None}
            self.db.updates.append(dict(update))
            self.db.job.update(update)
            return FakeResponse(None)
        raise AssertionError(f"Unexpected RPC {self.name}")


class FakeStorageBucket:
    def __init__(self, db):
        self.db = db

    def download(self, path):
        self.db.downloads.append(path)
        return b"fake-mp4-content"


class FakeStorage:
    def __init__(self, db):
        self.db = db

    def from_(self, _bucket):
        return FakeStorageBucket(self.db)


class FakeDatabase:
    def __init__(self):
        self.job = {
            "id": "job-12345678-1234-1234-1234-123456789abc",
            "memorial_id": "memorial-456",
            "generated_video_storage_path": "memorial-456/job-123.mp4",
            "youtube_upload_status": "processing",
            "youtube_owner_approved_at": "2026-12-30T16:00:00+00:00",
            "youtube_owner_approved_by": "owner-123",
            "youtube_upload_attempts": 2,
            "youtube_upload_claim_token": "11111111-1111-4111-8111-111111111111",
            "youtube_upload_lease_expires_at": "2099-01-01T00:00:00+00:00",
            "youtube_video_id": None,
        }
        self.claim_row = dict(self.job)
        self.rpc_calls = []
        self.completed = []
        self.downloads = []
        self.renewals = []
        self.updates = []
        self.storage = FakeStorage(self)
        self.fail_complete_once = False

    def rpc(self, name, args=None):
        return FakeRpc(self, name, args)

    def table(self, table):
        return FakeQuery(self, table)


class FakeRequest:
    def __init__(self, results):
        self.results = iter(results)
        self.calls = 0

    def next_chunk(self, num_retries=0):
        self.calls += 1
        self.retry_budgets = getattr(self, "retry_budgets", []) + [num_retries]
        retries_left = num_retries
        while True:
            result = next(self.results)
            if isinstance(result, Exception):
                status = getattr(getattr(result, "resp", None), "status", 0)
                if retries_left and (status == 429 or status >= 500 or isinstance(result, (TimeoutError, ConnectionError))):
                    retries_left -= 1
                    continue
                raise result
            return result

    def execute(self):
        result = next(self.results)
        if isinstance(result, Exception):
            raise result
        return result[1]


class FakeSearch:
    def __init__(self, youtube):
        self.youtube = youtube

    def list(self, **kwargs):
        self.youtube.search_args.append(kwargs)
        return FakeRequest([(None, {"items": list(self.youtube.search_items)})])


class FakeVideos:
    def __init__(self, youtube):
        self.youtube = youtube

    def list(self, **kwargs):
        video_id = kwargs["id"]
        return FakeRequest([(None, {"items": [self.youtube.video_details[video_id]]})])

    def insert(self, **kwargs):
        self.youtube.insert_args.append(kwargs)
        return self.youtube.insert_request

    def update(self, **kwargs):
        self.youtube.update_args.append(kwargs)
        return FakeRequest([(None, {"id": kwargs["body"]["id"]})])


class FakeYoutube:
    def __init__(self, insert_results=None, existing_id=None, privacy="unlisted"):
        self.search_args = []
        self.insert_args = []
        self.update_args = []
        self.search_items = []
        self.video_details = {}
        self.insert_request = FakeRequest(insert_results or [
            (None, None),
            (None, {"id": "video-new", "status": {"privacyStatus": "unlisted"}}),
        ])
        if existing_id:
            self.search_items = [{"id": {"videoId": existing_id}}]
            self.video_details[existing_id] = {
                "snippet": {"title": f"Homenaje [InMemori-{worker_job_id()}]"},
                "status": {"privacyStatus": privacy},
            }

    def search(self):
        return FakeSearch(self)

    def videos(self):
        return FakeVideos(self)


def worker_job_id():
    return "job-12345678-1234-1234-1234-123456789abc"


class YoutubeUploadLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.db = FakeDatabase()
        self.youtube = FakeYoutube()
        self.heartbeat = mock.patch.object(worker, "write_heartbeat")
        self.heartbeat.start()
        self.addCleanup(self.heartbeat.stop)

    def process(self, job=None):
        with mock.patch.object(worker, "youtube_client", return_value=self.youtube):
            worker.process_job(self.db, dict(job or self.db.job))

    def test_unapproved_job_is_blocked_before_youtube_or_storage_access(self):
        job = dict(self.db.job)
        job["youtube_owner_approved_at"] = None
        job["youtube_owner_approved_by"] = None
        with mock.patch.object(worker, "youtube_client") as youtube_client:
            worker.process_job(self.db, job)
        youtube_client.assert_not_called()
        self.assertEqual(self.db.downloads, [])
        self.assertEqual(self.db.rpc_calls, [])

    def test_claim_passes_configured_attempt_ceiling_to_atomic_rpc(self):
        with mock.patch.object(worker, "MAX_ATTEMPTS", 7):
            claimed = worker.claim_job(self.db)
        self.assertEqual(claimed["id"], self.db.job["id"])
        self.assertEqual(
            self.db.rpc_calls[-1],
            ("claim_next_youtube_upload", {"p_max_attempts": 7}),
        )

    def test_upload_is_resumable_and_unlisted_and_keeps_full_idempotency_marker(self):
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            video.write(b"mp4")
            video.flush()
            video_id = worker.upload_unlisted_video(
                self.youtube, video.name, "Nombre muy largo " * 20, worker_job_id()
            )

        self.assertEqual(video_id, "video-new")
        insert = self.youtube.insert_args[0]
        self.assertEqual(insert["part"], "snippet,status")
        self.assertEqual(insert["body"]["status"]["privacyStatus"], "unlisted")
        self.assertLessEqual(len(insert["body"]["snippet"]["title"]), 100)
        self.assertIn(f"InMemori-{worker_job_id()}", insert["body"]["snippet"]["title"])
        media = insert["media_body"]
        self.assertTrue(media.kwargs["resumable"])
        self.assertEqual(media.kwargs["chunksize"], 8 * 1024 * 1024)
        self.assertEqual(media.kwargs["mimetype"], "video/mp4")

    def test_existing_unlisted_video_is_reused_without_duplicate_insert(self):
        self.youtube = FakeYoutube(existing_id="video-existing", privacy="unlisted")
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            result = worker.upload_unlisted_video(
                self.youtube, video.name, "Memorial", worker_job_id()
            )
        self.assertEqual(result, "video-existing")
        self.assertEqual(self.youtube.insert_args, [])
        self.assertEqual(self.youtube.update_args, [])

    def test_existing_non_private_video_is_not_silently_modified(self):
        self.youtube = FakeYoutube(existing_id="video-public", privacy="public")
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            with self.assertRaisesRegex(RuntimeError, "automatic privacy changes are forbidden"):
                worker.upload_unlisted_video(
                    self.youtube, video.name, "Memorial", worker_job_id()
                )
        self.assertEqual(self.youtube.insert_args, [])
        self.assertEqual(self.youtube.update_args, [])

    def test_existing_private_video_is_not_automatically_made_unlisted(self):
        self.youtube = FakeYoutube(existing_id="video-private", privacy="private")
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            with self.assertRaisesRegex(RuntimeError, "automatic privacy changes are forbidden"):
                worker.upload_unlisted_video(self.youtube, video.name, "Memorial", worker_job_id())
        self.assertEqual(self.youtube.insert_args, [])
        self.assertEqual(self.youtube.update_args, [])

    def test_upload_response_must_confirm_unlisted_privacy(self):
        self.youtube.insert_request = FakeRequest([
            (None, {"id": "video-unconfirmed", "status": {"privacyStatus": "private"}})
        ])
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            with self.assertRaisesRegex(RuntimeError, "did not confirm privacyStatus=unlisted"):
                worker.upload_unlisted_video(
                    self.youtube, video.name, "Memorial", worker_job_id()
                )

    def test_temporary_api_failure_persists_retry_and_exponential_backoff(self):
        self.youtube.insert_request = FakeRequest([FakeHttpError("quota temporarily unavailable", status=503)] * 4)
        before = datetime.now(timezone.utc)
        with mock.patch.object(worker, "MAX_ATTEMPTS", 5):
            self.process()
        after = datetime.now(timezone.utc)

        update = self.db.updates[-1]
        self.assertEqual(update["youtube_upload_status"], "retry")
        self.assertIn("quota temporarily unavailable", update["youtube_upload_error"])
        retry_at = datetime.fromisoformat(update["youtube_next_attempt_at"])
        self.assertGreaterEqual(retry_at, before + timedelta(seconds=23))
        self.assertLessEqual(retry_at, after + timedelta(seconds=25))

    def test_max_attempt_failure_becomes_terminal_error(self):
        self.db.job["youtube_upload_attempts"] = 5
        self.youtube.insert_request = FakeRequest([FakeHttpError("permanent API failure", status=503)] * 4)
        with mock.patch.object(worker, "MAX_ATTEMPTS", 5):
            self.process()
        update = self.db.updates[-1]
        self.assertEqual(update["youtube_upload_status"], "error")
        self.assertIsNone(update["youtube_next_attempt_at"])
        self.assertIn("permanent API failure", update["youtube_upload_error"])

    def test_recovery_after_accepted_upload_reuses_video_instead_of_duplicate(self):
        self.youtube.insert_request = FakeRequest([
            FakeHttpError("connection lost after YouTube accepted the upload")
        ])
        with mock.patch.object(worker, "MAX_ATTEMPTS", 5):
            self.process()
            self.assertEqual(self.db.updates[-1]["youtube_upload_status"], "retry")

            # Simulate YouTube indexing the accepted upload before the next attempt.
            self.youtube.search_items = [{"id": {"videoId": "video-recovered"}}]
            self.youtube.video_details["video-recovered"] = {
                "snippet": {"title": f"Homenaje [InMemori-{worker_job_id()}]"},
                "status": {"privacyStatus": "unlisted"},
            }
            retry_job = dict(self.db.job)
            retry_job.update({"youtube_upload_status": "processing", "youtube_upload_claim_token": "22222222-2222-4222-8222-222222222222", "youtube_upload_lease_expires_at": "2099-01-01T00:00:00+00:00", "youtube_upload_attempts": 3})
            self.db.job.update(retry_job)
            self.process(retry_job)

        self.assertEqual(len(self.youtube.insert_args), 1)
        self.assertEqual(self.db.completed[-1]["p_video_id"], "video-recovered")
        self.assertEqual(self.db.job["youtube_upload_status"], "uploaded")


    def test_supabase_completion_failure_reconciles_video_without_duplicate_upload(self):
        self.db.fail_complete_once = True
        with mock.patch.object(worker, "youtube_client", return_value=self.youtube):
            worker.process_job(self.db, dict(self.db.job))
        self.assertEqual(self.db.updates[-1]["youtube_upload_status"], "retry")
        self.assertEqual(len(self.youtube.insert_args), 1)

        # YouTube has indexed the video, but Supabase did not persist its ID.
        self.youtube.search_items = [{"id": {"videoId": "video-persist-recovery"}}]
        self.youtube.video_details["video-persist-recovery"] = {
            "snippet": {"title": f"Homenaje [InMemori-{worker_job_id()}]"},
            "status": {"privacyStatus": "unlisted"},
        }
        retry_job = dict(self.db.job)
        retry_job.update({"youtube_upload_status": "processing", "youtube_upload_claim_token": "22222222-2222-4222-8222-222222222222", "youtube_upload_lease_expires_at": "2099-01-01T00:00:00+00:00", "youtube_upload_attempts": 3})
        self.db.job.update(retry_job)
        with mock.patch.object(worker, "youtube_client", return_value=self.youtube):
            worker.process_job(self.db, retry_job)

        self.assertEqual(len(self.youtube.insert_args), 1)
        self.assertEqual(self.db.completed[-1]["p_video_id"], "video-persist-recovery")
        self.assertEqual(self.db.job["youtube_upload_status"], "uploaded")

    def test_stale_claim_is_rejected_before_storage_or_youtube_access(self):
        stale = dict(self.db.job)
        self.db.job["youtube_upload_claim_token"] = "33333333-3333-4333-8333-333333333333"
        with mock.patch.object(worker, "youtube_client") as client:
            worker.process_job(self.db, stale)
        client.assert_not_called()
        self.assertEqual(self.db.downloads, [])
        self.assertEqual(self.db.completed, [])
        self.assertEqual(self.db.updates, [])
        self.assertEqual(self.db.job["youtube_upload_status"], "processing")

    def test_worker_renews_lease_and_uses_fenced_completion(self):
        self.process()
        names = [name for name, _args in self.db.rpc_calls]
        self.assertGreaterEqual(names.count("renew_youtube_upload_lease"), 3)
        self.assertIn("complete_youtube_upload", names)
        self.assertEqual(self.db.completed[-1]["p_claim_token"], self.db.job["youtube_upload_claim_token"])

    def test_failure_is_persisted_through_fenced_rpc_not_direct_table_update(self):
        self.youtube.insert_request = FakeRequest([FakeHttpError("temporary failure", status=503)] * 4)
        self.process()
        names = [name for name, _args in self.db.rpc_calls]
        self.assertIn("fail_youtube_upload", names)
        self.assertEqual(self.db.updates[-1]["youtube_upload_status"], "retry")

    def test_known_video_id_skips_storage_and_api_upload_but_persists_completion(self):
        self.db.job["youtube_video_id"] = "video-already-known"
        self.youtube.video_details["video-already-known"] = {"status": {"privacyStatus": "unlisted"}}
        self.process()
        self.assertEqual(self.db.downloads, [])
        self.assertEqual(self.youtube.insert_args, [])
        self.assertEqual(self.db.completed[-1]["p_video_id"], "video-already-known")


    def test_expired_or_revoked_oauth_refresh_is_terminal_and_persists_error(self):
        with mock.patch.object(worker, "youtube_client", side_effect=FakeRefreshError("invalid_grant: Token has been expired or revoked")):
            worker.process_job(self.db, dict(self.db.job))
        update = self.db.updates[-1]
        self.assertEqual(update["youtube_upload_status"], "error")
        self.assertIsNone(update["youtube_next_attempt_at"])
        self.assertIn("invalid_grant", update["youtube_upload_error"])
        self.assertEqual(self.db.downloads, [])

    def test_temporary_oauth_refresh_outage_is_retryable(self):
        with mock.patch.object(worker, "youtube_client", side_effect=FakeRefreshError("temporarily_unavailable: OAuth endpoint timeout")):
            worker.process_job(self.db, dict(self.db.job))
        self.assertEqual(self.db.updates[-1]["youtube_upload_status"], "retry")

    def test_http_429_and_5xx_are_retryable_but_permission_403_is_terminal(self):
        for error in (
            FakeHttpError("rate limited", status=429),
            FakeHttpError("server unavailable", status=503),
            FakeHttpError("expired access token", status=401),
            FakeHttpError("quota exceeded", status=403, reason="quotaExceeded"),
        ):
            self.assertEqual(worker.classify_youtube_error(error), "retryable")
        self.assertEqual(
            worker.classify_youtube_error(FakeHttpError("forbidden", status=403, reason="insufficientPermissions")),
            "terminal",
        )
        self.assertEqual(worker.classify_youtube_error(FakeHttpError("bad request", status=400)), "terminal")

    def test_http_429_and_5xx_failures_persist_retry_state(self):
        for index, error in enumerate((
            FakeHttpError("rate limited", status=429),
            FakeHttpError("server unavailable", status=503),
        ), start=1):
            self.db.updates.clear()
            self.db.job.update({
                "youtube_upload_status": "processing",
                "youtube_upload_claim_token": f"22222222-2222-4222-8222-{index:012d}",
                "youtube_upload_lease_expires_at": "2099-01-01T00:00:00+00:00",
            })
            self.youtube = FakeYoutube(insert_results=[error] * 4)
            with mock.patch.object(worker, "MAX_ATTEMPTS", 5):
                self.process()
            self.assertEqual(self.db.updates[-1]["youtube_upload_status"], "retry")

    def test_resumable_chunk_retries_connection_interruption_on_same_request(self):
        self.youtube.insert_request = FakeRequest([
            ConnectionError("connection reset during resumable chunk"),
            (None, {"id": "video-after-retry", "status": {"privacyStatus": "unlisted"}}),
        ])
        with tempfile.NamedTemporaryFile(suffix=".mp4") as video:
            video_id = worker.upload_unlisted_video(
                self.youtube, video.name, "Memorial", worker_job_id()
            )
        self.assertEqual(video_id, "video-after-retry")
        self.assertEqual(self.youtube.insert_request.retry_budgets, [3])
        self.assertEqual(self.youtube.insert_request.calls, 1)

    def test_oauth_invalid_client_and_insufficient_scope_are_terminal(self):
        for error in (
            FakeRefreshError("invalid_client: OAuth client rejected"),
            FakeRefreshError("insufficient_scope: authorization scope missing"),
            FakeRefreshError("access_denied: user revoked access"),
        ):
            self.assertEqual(worker.classify_youtube_error(error), "terminal")

    def test_retryable_oauth_server_error_is_not_misclassified_as_revocation(self):
        self.assertEqual(
            worker.classify_youtube_error(FakeRefreshError("server_error: temporary OAuth outage")),
            "retryable",
        )

    def test_upload_migration_keeps_private_bucket_and_atomic_service_role_rpcs(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "004_youtube_private_uploads.sql"
        ).read_text(encoding="utf-8").lower()
        self.assertIn("values ('memorial-videos','memorial-videos',false)", migration)
        self.assertIn("for update skip locked", migration)
        self.assertIn("youtube_upload_status='processing'", migration)
        self.assertIn("youtube_video_privacy='private'", migration)
        self.assertIn("to service_role", migration)
        fencing = (Path(__file__).resolve().parents[2] / "supabase" / "migrations" / "074_fence_youtube_upload_attempts.sql").read_text(encoding="utf-8").lower()
        self.assertIn("youtube_upload_claim_token", fencing)
        self.assertIn("renew_youtube_upload_lease", fencing)
        self.assertIn("fail_youtube_upload", fencing)
        self.assertIn("youtube_upload_claim_required", fencing)

    def test_retry_ceiling_migration_recovers_stale_jobs_and_caps_attempts(self):
        migration = (
            Path(__file__).resolve().parents[2]
            / "supabase"
            / "migrations"
            / "008_youtube_upload_retry_ceiling.sql"
        ).read_text(encoding="utf-8").lower()
        self.assertIn("for update skip locked", migration)
        self.assertIn("updated_at < now() - interval '15 minutes'", migration)
        self.assertIn("youtube_upload_attempts < p_max_attempts", migration)
        self.assertIn("youtube_upload_status = 'error'", migration)
        self.assertIn("to service_role", migration)


if __name__ == "__main__":
    unittest.main(verbosity=2)
