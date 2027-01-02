from __future__ import annotations

import os
import unittest
from unittest import mock

from workers import time_capsule_media_cleanup_worker as worker


class TimeCapsuleMediaCleanupWorkerTests(unittest.TestCase):
    def test_release_latch_requires_both_explicit_flags(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertFalse(worker.release_latch_open())
        with mock.patch.dict(os.environ, {
            "INMEMORI_TIME_CAPSULE_MEDIA_STORAGE_READY": "true"
        }, clear=True):
            self.assertFalse(worker.release_latch_open())
        with mock.patch.dict(os.environ, {
            "INMEMORI_TIME_CAPSULE_MEDIA_STORAGE_READY": "true",
            "INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_ENABLED": "true",
        }, clear=True):
            self.assertTrue(worker.release_latch_open())

    def test_closed_latch_performs_zero_database_or_storage_io(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(
            worker, "db_client", side_effect=AssertionError("database client must not be created")
        ), mock.patch.object(
            worker, "cleanup_time_capsule_media_storage",
            side_effect=AssertionError("Storage cleanup must not run")
        ):
            metrics, client = worker.run_cycle()
        self.assertEqual(metrics["disabled"], 1)
        self.assertEqual(metrics["checked"], 0)
        self.assertIsNone(client)
        self.assertEqual(worker.snapshot_state()["state"], "disabled")

    def test_open_latch_runs_one_bounded_cleanup_batch(self) -> None:
        client = object()
        expected = {
            "checked": 2, "removed": 2, "failed": 0,
            "oldest_pending_hours": 0.01,
        }
        with mock.patch.dict(os.environ, {
            "INMEMORI_TIME_CAPSULE_MEDIA_STORAGE_READY": "true",
            "INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_ENABLED": "true",
        }, clear=True), mock.patch.object(worker, "db_client", return_value=client), mock.patch.object(
            worker, "cleanup_time_capsule_media_storage", return_value=expected
        ) as cleanup:
            metrics, returned_client = worker.run_cycle()
        cleanup.assert_called_once_with(client, limit=worker.BATCH_SIZE)
        self.assertIs(returned_client, client)
        self.assertEqual(metrics, expected)
        self.assertEqual(worker.snapshot_state()["state"], "idle")


if __name__ == "__main__":
    unittest.main()
