"""HTTP integration coverage for supervisor health and worker recovery."""
from __future__ import annotations

import json
import os
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from unittest import mock

from workers import worker_supervisor as supervisor


class FakeProcess:
    _next_pid = 81000

    def __init__(self) -> None:
        type(self)._next_pid += 1
        self.pid = type(self)._next_pid
        self.returncode: int | None = None

    def poll(self) -> int | None:
        return self.returncode

    def wait(self, timeout=None) -> int:
        if self.returncode is None:
            self.returncode = 0
        return self.returncode


class SupervisorHttpRecoveryTests(unittest.TestCase):
    def test_http_health_tracks_worker_crash_and_recovery(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            processes: list[FakeProcess] = []

            def spawn(*_args, **_kwargs) -> FakeProcess:
                process = FakeProcess()
                processes.append(process)
                return process

            instance = supervisor.Supervisor()
            now = time.time()
            for state in instance.states.values():
                state.process = spawn()
                state.started_at = now

            supervisor.HealthHandler.supervisor = instance
            server = ThreadingHTTPServer(("127.0.0.1", 0), supervisor.HealthHandler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            self.addCleanup(server.server_close)
            self.addCleanup(thread.join, 2)
            self.addCleanup(server.shutdown)
            url = f"http://127.0.0.1:{server.server_port}/healthz"

            def get_status() -> tuple[int, dict]:
                try:
                    with urlopen(url, timeout=2) as response:
                        return response.status, json.loads(response.read())
                except HTTPError as error:
                    return error.code, json.loads(error.read())

            self.assertEqual(get_status()[0], 200)
            render_original = instance.states["render"].process
            youtube_original = instance.states["youtube"].process
            youtube_original.returncode = 29
            self.assertEqual(get_status()[0], 503)

            with mock.patch.object(supervisor.subprocess, "Popen", side_effect=spawn), mock.patch.object(
                supervisor, "RESTART_BASE", 0
            ):
                instance.states["youtube"].poll_and_restart(now=time.time())

            recovered_status, recovered_body = get_status()
            self.assertEqual(recovered_status, 200)
            self.assertEqual(recovered_body["workers"]["youtube"]["status"], "ok")
            self.assertIs(instance.states["render"].process, render_original)
            self.assertIsNot(instance.states["youtube"].process, youtube_original)
            self.assertEqual(instance.states["youtube"].restart_count, 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
