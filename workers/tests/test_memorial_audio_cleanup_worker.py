from __future__ import annotations

import os
import unittest
from unittest import mock

from workers import memorial_audio_cleanup_worker as worker


class MemorialAudioCleanupWorkerTests(unittest.TestCase):
    def test_closed_release_latches_skip_database_and_storage_io(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(
            worker, "db_client", side_effect=AssertionError("database must stay untouched")
        ), mock.patch.object(
            worker, "cleanup_private_memorial_audio", side_effect=AssertionError("storage must stay untouched")
        ):
            metrics, client = worker.run_cycle()

        self.assertIsNone(client)
        self.assertEqual(metrics, {"checked": 0, "removed": 0, "failed": 0, "disabled": 1})
        self.assertEqual(worker.snapshot_state()["state"], "disabled")

    def test_release_requires_all_three_explicit_flags(self) -> None:
        flags = {
            "INMEMORI_MEMORIAL_AUDIO_ENABLED": "true",
            "INMEMORI_MEMORIAL_AUDIO_STORAGE_READY": "true",
        }
        with mock.patch.dict(os.environ, flags, clear=True):
            self.assertFalse(worker.release_latch_open())
            os.environ["INMEMORI_MEMORIAL_AUDIO_CLEANUP_ENABLED"] = "true"
            self.assertTrue(worker.release_latch_open())
            os.environ["INMEMORI_MEMORIAL_AUDIO_STORAGE_READY"] = "false"
            self.assertFalse(worker.release_latch_open())

    def test_open_worker_runs_one_bounded_reconciliation_batch(self) -> None:
        flags = {
            "INMEMORI_MEMORIAL_AUDIO_ENABLED": "true",
            "INMEMORI_MEMORIAL_AUDIO_STORAGE_READY": "true",
            "INMEMORI_MEMORIAL_AUDIO_CLEANUP_ENABLED": "true",
        }
        client = object()
        expected = {"checked": 2, "removed": 2, "failed": 0, "oldest_pending_hours": 1.5}
        with mock.patch.dict(os.environ, flags, clear=True), mock.patch.object(
            worker, "db_client", return_value=client
        ), mock.patch.object(
            worker, "cleanup_private_memorial_audio", return_value=expected
        ) as cleanup:
            metrics, returned_client = worker.run_cycle()

        self.assertIs(returned_client, client)
        self.assertEqual(metrics, expected)
        cleanup.assert_called_once_with(client, limit=100)
        self.assertEqual(worker.snapshot_state()["state"], "idle")
        self.assertEqual(worker.snapshot_state()["removed"], 2)

    def test_missing_service_configuration_fails_closed(self) -> None:
        flags = {
            "INMEMORI_MEMORIAL_AUDIO_ENABLED": "true",
            "INMEMORI_MEMORIAL_AUDIO_STORAGE_READY": "true",
            "INMEMORI_MEMORIAL_AUDIO_CLEANUP_ENABLED": "true",
            "NEXT_PUBLIC_SUPABASE_URL": "",
            "SUPABASE_SERVICE_ROLE_KEY": "",
        }
        with mock.patch.dict(os.environ, flags, clear=True):
            with self.assertRaisesRegex(RuntimeError, "MEMORIAL_AUDIO_DATABASE_CONFIGURATION_MISSING"):
                worker.db_client()


if __name__ == "__main__":
    unittest.main(verbosity=2)
