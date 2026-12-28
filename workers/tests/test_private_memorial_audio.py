from __future__ import annotations

import hashlib
import tempfile
import unittest
import uuid
from pathlib import Path

from workers.private_memorial_audio import (
    BUCKET as AUDIO_BUCKET,
    download_memorial_audio_track,
    validate_private_audio_object,
)
from workers.memorial_audio_cleanup import (
    BUCKET as CLEANUP_BUCKET,
    cleanup_private_memorial_audio,
)

OWNER = str(uuid.uuid4())
MEMORIAL = str(uuid.uuid4())
TRACK = str(uuid.uuid4())
ATTEMPT = str(uuid.uuid4())


def audio_fixture(mime: str = "audio/mpeg") -> tuple[bytes, str]:
    payload = bytearray(b"\0" * (1024 * 1024))
    if mime == "audio/mpeg":
        payload[:4] = b"ID3\x04"
        payload[10:12] = b"\xff\xfb"
        suffix = "mp3"
    elif mime == "audio/mp4":
        payload[:12] = b"\0\0\0\x18ftypM4A "
        suffix = "m4a"
    elif mime == "audio/aac":
        payload[:7] = b"\xff\xf1\x50\x80\0\xff\xfc"
        suffix = "aac"
    elif mime == "audio/wav":
        payload[:12] = b"RIFF\x24\0\0\0WAVE"
        suffix = "wav"
    elif mime == "audio/ogg":
        payload[:4] = b"OggS"
        suffix = "ogg"
    else:
        payload[:4] = b"fLaC"
        suffix = "flac"
    return bytes(payload), suffix


def track_fixture(mime: str = "audio/mpeg") -> tuple[bytes, dict]:
    payload, suffix = audio_fixture(mime)
    return payload, {
        "id": TRACK,
        "owner_id": OWNER,
        "memorial_id": MEMORIAL,
        "storage_path": f"{OWNER}/{MEMORIAL}/audio/{ATTEMPT}.{suffix}",
        "mime_type": mime,
        "byte_size": len(payload),
        "content_sha256": hashlib.sha256(payload).hexdigest(),
        "status": "ready",
        "is_selected": True,
    }


class Response:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, track):
        self.track = track
        self.filters = {}

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def single(self):
        return self

    def execute(self):
        if all(self.track.get(key) == value for key, value in self.filters.items()):
            return Response(self.track)
        return Response(None)


class DownloadBucket:
    def __init__(self, db):
        self.db = db

    def download(self, path):
        self.db.downloaded_paths.append(path)
        return self.db.payload


class DownloadStorage:
    def __init__(self, db):
        self.db = db

    def from_(self, bucket):
        self.db.bucket = bucket
        return DownloadBucket(self.db)


class DownloadDB:
    def __init__(self, track, payload):
        self.track, self.payload = track, payload
        self.storage = DownloadStorage(self)
        self.downloaded_paths = []
        self.bucket = None

    def table(self, table_name):
        if table_name != "memorial_audio_tracks":
            raise AssertionError("unexpected table")
        return Query(self.track)


class RpcCall:
    def __init__(self, callback):
        self.callback = callback

    def execute(self):
        return self.callback()


class CleanupBucket:
    def __init__(self, db):
        self.db = db

    def remove(self, paths):
        self.db.removed.extend(paths)
        if self.db.remove_error:
            raise RuntimeError("storage response lost")
        if self.db.remove_response_error:
            return Response([], error=RuntimeError("provider rejected remove"))
        if self.db.remove_partial:
            return Response([])
        if self.db.object_exists:
            self.db.object_exists = False
            if self.db.remove_lost_response:
                raise RuntimeError("response lost after deletion")
            return Response([{"name": paths[0].rsplit("/", 1)[-1]}])
        return Response([])

    def list(self, folder, options):
        if self.db.list_error:
            return Response(error=RuntimeError("storage list unavailable"))
        filename = options["search"]
        matches = []
        if self.db.object_exists and self.db.storage_path.rsplit("/", 1)[0] == folder:
            stored_name = self.db.storage_path.rsplit("/", 1)[-1]
            if filename in stored_name:
                matches.append({"name": stored_name})
        if self.db.sibling_exists and self.db.storage_path.rsplit("/", 1)[0] == folder:
            matches.append({"name": filename + ".backup"})
        return Response(matches)


class CleanupStorage:
    def __init__(self, db):
        self.db = db

    def from_(self, bucket):
        if bucket != CLEANUP_BUCKET:
            raise AssertionError("wrong cleanup bucket")
        return CleanupBucket(self.db)


class CleanupDB:
    def __init__(self, *, remove_error=False, remove_response_error=False, completion_error=False, completion_false=False, remove_partial=False, list_error=False, sibling_exists=False, remove_lost_response=False):
        self.remove_error = remove_error
        self.remove_response_error = remove_response_error
        self.completion_error = completion_error
        self.completion_false = completion_false
        self.remove_partial = remove_partial
        self.list_error = list_error
        self.sibling_exists = sibling_exists
        self.remove_lost_response = remove_lost_response
        self.object_exists = True
        self.storage_path = f"{OWNER}/{MEMORIAL}/audio/{ATTEMPT}.mp3"
        self.removed = []
        self.calls = []
        self.storage = CleanupStorage(self)
        self.rows = [{
            "track_id": TRACK,
            "storage_path": self.storage_path,
            "lease_token": "lease-token",
            "requested_at": "2026-12-17T00:00:00+00:00",
        }]

    def rpc(self, name, args):
        self.calls.append((name, dict(args)))

        def execute():
            if name == "claim_memorial_audio_storage_cleanup":
                return Response(self.rows)
            if name == "release_memorial_audio_storage_cleanup":
                return Response(True)
            if name == "complete_memorial_audio_storage_cleanup":
                if self.completion_error:
                    raise RuntimeError("completion response lost")
                return Response(False if self.completion_false else True)
            raise AssertionError(name)

        return RpcCall(execute)


class LateMaterializationBucket:
    def __init__(self, db):
        self.db = db

    def remove(self, paths):
        self.db.removed.append((CLEANUP_BUCKET, paths[0]))
        if self.db.object_exists:
            self.db.object_exists = False
            return Response([{"name": paths[0].rsplit("/", 1)[-1]}])
        return Response([])

    def list(self, folder, options):
        if self.db.object_exists:
            return Response([{"name": options["search"]}])
        return Response([])


class LateMaterializationStorage:
    def __init__(self, db):
        self.db = db

    def from_(self, bucket):
        if bucket != CLEANUP_BUCKET:
            raise AssertionError("wrong cleanup bucket")
        return LateMaterializationBucket(self.db)


class LateMaterializationCleanupDB:
    """Stateful contract double: an object appears after an earlier DELETE."""

    def __init__(self):
        self.object_exists = False
        self.removed = []
        self.claim_tokens = []
        self.completed_tokens = []
        self.active_token = None
        self.journal = [{
            "track_id": TRACK,
            "storage_path": f"{OWNER}/{MEMORIAL}/audio/{ATTEMPT}.mp3",
            "requested_at": "2026-12-17T00:00:00+00:00",
        }]
        self.storage = LateMaterializationStorage(self)

    def rpc(self, name, args):
        def execute():
            if name == "claim_memorial_audio_storage_cleanup":
                if args.get("p_limit") != 1:
                    raise AssertionError("cleanup claim must be limited to one row")
                token = f"lease-{len(self.claim_tokens) + 1}"
                self.claim_tokens.append(token)
                self.active_token = token
                return Response([{**self.journal[0], "lease_token": token}])
            if name == "complete_memorial_audio_storage_cleanup":
                token = args["p_lease_token"]
                if (
                    token != self.active_token
                    or args.get("p_track_id") != self.journal[0]["track_id"]
                    or args.get("p_storage_path") != self.journal[0]["storage_path"]
                ):
                    return Response(False)
                self.completed_tokens.append(token)
                self.active_token = None
                return Response(True)
            if name == "release_memorial_audio_storage_cleanup":
                return Response(True)
            raise AssertionError(name)

        return RpcCall(execute)


class PrivateAudioValidationTests(unittest.TestCase):
    def test_all_allowlisted_audio_signatures_and_hashes_are_checked(self):
        for mime in ("audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "audio/flac"):
            with self.subTest(mime=mime):
                payload, track = track_fixture(mime)
                self.assertEqual(
                    validate_private_audio_object(track, OWNER, MEMORIAL, payload),
                    track["storage_path"].rsplit(".", 1)[1],
                )

    def test_rejects_owner_memorial_status_mime_size_signature_and_hash_mismatches(self):
        payload, track = track_fixture()
        variants = [
            ({**track, "owner_id": str(uuid.uuid4())}, payload),
            ({**track, "memorial_id": str(uuid.uuid4())}, payload),
            ({**track, "status": "deleting"}, payload),
            ({**track, "is_selected": False}, payload),
            ({**track, "mime_type": "audio/unknown"}, payload),
            ({**track, "byte_size": len(payload) - 1}, payload),
            ({**track, "content_sha256": "0" * 64}, payload),
            (track, b"not audio" + payload[9:]),
        ]
        for invalid, content in variants:
            with self.subTest(track=invalid), self.assertRaises(RuntimeError):
                validate_private_audio_object(invalid, OWNER, MEMORIAL, content)

    def test_rejects_path_traversal_and_wrong_extension(self):
        payload, track = track_fixture()
        for path in ("../secret.mp3", f"{OWNER}/{MEMORIAL}/audio/{ATTEMPT}.wav"):
            with self.subTest(path=path), self.assertRaises(RuntimeError):
                validate_private_audio_object(
                    {**track, "storage_path": path}, OWNER, MEMORIAL, payload
                )

    def test_download_is_scoped_to_exact_job_owner_memorial_and_private_bucket(self):
        payload, track = track_fixture()
        db = DownloadDB(track, payload)
        job = {"id": str(uuid.uuid4()), "memorial_id": MEMORIAL, "music_track_id": TRACK}
        with tempfile.TemporaryDirectory() as temp:
            result = download_memorial_audio_track(db, job, OWNER, Path(temp))
            self.assertEqual(result.read_bytes(), payload)
            self.assertEqual(result.stat().st_mode & 0o777, 0o600)
        self.assertEqual(db.bucket, AUDIO_BUCKET)
        self.assertEqual(db.downloaded_paths, [track["storage_path"]])

    def test_download_rejects_wrong_scope_before_storage_access(self):
        payload, track = track_fixture()
        db = DownloadDB(track, payload)
        job = {"memorial_id": str(uuid.uuid4()), "music_track_id": TRACK}
        with tempfile.TemporaryDirectory() as temp, self.assertRaises(RuntimeError):
            download_memorial_audio_track(db, job, OWNER, Path(temp))
        self.assertEqual(db.downloaded_paths, [])


class PrivateAudioCleanupTests(unittest.TestCase):
    def test_claim_remove_complete_uses_exact_lease_and_retains_reconciliation_journal(self):
        db = CleanupDB()
        result = cleanup_private_memorial_audio(db, limit=7)
        self.assertEqual(db.removed, [db.rows[0]["storage_path"]])
        self.assertEqual([call[0] for call in db.calls], [
            "claim_memorial_audio_storage_cleanup",
            "complete_memorial_audio_storage_cleanup",
        ])
        self.assertEqual(db.calls[1][1]["p_lease_token"], "lease-token")
        self.assertEqual(result["removed"], 1)
        self.assertEqual(result["failed"], 0)

    def test_storage_exception_releases_lease_for_backoff_retry(self):
        db = CleanupDB(remove_error=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")

    def test_unconfirmed_storage_response_releases_with_storage_failure_code(self):
        db = CleanupDB(remove_response_error=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")

    def test_partial_storage_removal_keeps_audio_tombstone_and_releases_lease(self):
        db = CleanupDB(remove_partial=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 0)
        self.assertEqual(result["failed"], 1)
        self.assertTrue(db.object_exists)
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "STORAGE_REMOVE_FAILED")

    def test_partial_removal_retries_idempotently(self):
        db = CleanupDB(remove_partial=True)
        self.assertEqual(cleanup_private_memorial_audio(db)["removed"], 0)
        db.remove_partial = False
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 1)
        self.assertFalse(db.object_exists)

    def test_lost_remove_response_is_reconciled_by_exact_listing(self):
        db = CleanupDB(remove_lost_response=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 1)
        self.assertEqual(result["failed"], 0)
        self.assertFalse(db.object_exists)

    def test_storage_listing_failure_keeps_tombstone_for_retry(self):
        db = CleanupDB(list_error=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 0)
        self.assertEqual(result["failed"], 1)
        self.assertFalse(db.object_exists)  # DELETE may have succeeded; listing failure is still unconfirmed.
        self.assertEqual(len(db.rows), 1)  # Durable tombstone remains until a later confirmed pass.
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
        db.list_error = False
        retried = cleanup_private_memorial_audio(db)
        self.assertEqual(retried["removed"], 1)

    def test_exact_name_check_ignores_similarly_named_sibling_objects(self):
        db = CleanupDB(sibling_exists=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 1)
        self.assertFalse(db.object_exists)

    def test_completion_loss_is_not_reported_as_success(self):
        db = CleanupDB(completion_error=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 0)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
        self.assertEqual(db.calls[-1][1]["p_error_code"], "COMPLETION_UNCONFIRMED")

    def test_stale_completion_token_is_not_reported_as_success(self):
        db = CleanupDB(completion_false=True)
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 0)
        self.assertEqual(result["failed"], 1)

    def test_missing_object_is_idempotently_confirmed(self):
        db = CleanupDB()
        db.object_exists = False
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(result["removed"], 1)

    def test_unsafe_path_is_never_sent_to_storage(self):
        db = CleanupDB()
        db.rows[0]["storage_path"] = "../outside.mp3"
        result = cleanup_private_memorial_audio(db)
        self.assertEqual(db.removed, [])
        self.assertEqual(result["failed"], 1)
        self.assertEqual(db.calls[-1][0], "release_memorial_audio_storage_cleanup")
    def test_late_storage_materialization_is_removed_by_recurring_reconciliation(self):
        db = LateMaterializationCleanupDB()
        first = cleanup_private_memorial_audio(db, limit=1)
        self.assertEqual(first["removed"], 1)
        self.assertEqual(db.removed, [(CLEANUP_BUCKET, db.journal[0]["storage_path"])])
        self.assertEqual(db.completed_tokens, ["lease-1"])
        self.assertEqual(len(db.journal), 1, "the durable tombstone must be retained")

        # Simulate the upload request materializing after the first DELETE confirmed absence.
        db.object_exists = True
        second = cleanup_private_memorial_audio(db, limit=1)
        self.assertEqual(second["removed"], 1)
        self.assertFalse(db.object_exists)
        self.assertEqual(
            db.removed,
            [
                (CLEANUP_BUCKET, db.journal[0]["storage_path"]),
                (CLEANUP_BUCKET, db.journal[0]["storage_path"]),
            ],
        )
        self.assertEqual(db.claim_tokens, ["lease-1", "lease-2"])
        self.assertEqual(db.completed_tokens, ["lease-1", "lease-2"])
        self.assertEqual(len(db.journal), 1)




if __name__ == "__main__":
    unittest.main(verbosity=2)
