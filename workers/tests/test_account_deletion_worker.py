from __future__ import annotations

import os
import unittest
from unittest import mock

from workers import account_deletion_worker as worker


class AccountDeletionWorkerTests(unittest.TestCase):
    def test_closed_release_latch_has_zero_database_io(self) -> None:
        with mock.patch.dict(os.environ, {"ACCOUNT_DELETION_PROCESSOR_RELEASED": "false"}), \
             mock.patch.object(worker, "db_client", side_effect=AssertionError("database must stay untouched")), \
             mock.patch.object(worker, "write_heartbeat"):
            metrics, client = worker.run_cycle()
        self.assertEqual(metrics, {"checked": 0, "completed": 0, "blocked": 0, "disabled": 1})
        self.assertIsNone(client)
        self.assertEqual(worker._STATE["state"], "disabled")

    def test_only_literal_true_opens_release_latch(self) -> None:
        for value in ("", "1", "yes", "TRUE "):
            with self.subTest(value=value), mock.patch.dict(
                os.environ, {"ACCOUNT_DELETION_PROCESSOR_RELEASED": value}
            ):
                self.assertEqual(worker.release_latch_open(), value == "TRUE ")

    def test_open_latch_processes_one_approved_request_and_reuses_client(self) -> None:
        client = object()
        metrics = {"checked": 1, "completed": 0, "blocked": 1, "disabled": 0}
        with mock.patch.dict(os.environ, {"ACCOUNT_DELETION_PROCESSOR_RELEASED": "true"}), \
             mock.patch.object(worker, "db_client", return_value=client) as connect, \
             mock.patch("workers.account_deletion_processor.process_approved_account_deletion_requests",
                        return_value=metrics) as process:
            returned, reused = worker.run_cycle()
        connect.assert_called_once_with()
        process.assert_called_once_with(client, limit=1)
        self.assertIs(returned, metrics)
        self.assertIs(reused, client)
        self.assertEqual(worker._STATE["state"], "idle")

    def test_heartbeat_loop_reports_state_without_database_access(self) -> None:
        worker.STOP_REQUESTED.clear()
        worker.set_state("disabled", reason="release_latch_closed")
        calls = []
        def record(name, **details):
            calls.append((name, details))
            worker.STOP_REQUESTED.set()
        with mock.patch.object(worker, "write_heartbeat", side_effect=record), \
             mock.patch.object(worker, "HEARTBEAT_SECONDS", 1):
            worker.heartbeat_loop()
        self.assertEqual(calls[0][0], "account-deletion")
        self.assertEqual(calls[0][1]["state"], "disabled")
        worker.STOP_REQUESTED.clear()


if __name__ == "__main__":
    unittest.main(verbosity=2)
