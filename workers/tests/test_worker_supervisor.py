from __future__ import annotations

import json
import signal
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

from workers import worker_supervisor as supervisor


class FakeProcess:
    _next_pid = 4000

    def __init__(self) -> None:
        type(self)._next_pid += 1
        self.pid = type(self)._next_pid
        self.returncode: int | None = None
        self.wait_calls: list[float | None] = []

    def poll(self) -> int | None:
        return self.returncode

    def wait(self, timeout: float | None = None) -> int:
        self.wait_calls.append(timeout)
        if self.returncode is None:
            self.returncode = 0
        return self.returncode


class WorkerStateTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.heartbeat_dir = Path(self.temp.name)
        self.popen = mock.patch.object(
            supervisor.subprocess, "Popen", side_effect=lambda *a, **k: FakeProcess()
        )
        self.popen.start()
        self.addCleanup(self.popen.stop)
        self.dir_patch = mock.patch.object(supervisor, "HEARTBEAT_DIR", self.heartbeat_dir)
        self.dir_patch.start()
        self.addCleanup(self.dir_patch.stop)
        self.addCleanup(self.temp.cleanup)

    def state(self, name: str) -> supervisor.WorkerState:
        return supervisor.WorkerState(name, supervisor.WORKERS[name])

    def test_render_and_youtube_workers_restart_independently(self) -> None:
        for name in ("render", "youtube"):
            with self.subTest(worker=name):
                state = self.state(name)
                state.start()
                first = state.process
                self.assertIsNotNone(first)
                first.returncode = 17

                state.poll_and_restart(now=100)
                self.assertIsNone(state.process)
                self.assertEqual(state.restart_count, 1)
                self.assertEqual(state.next_start_at, 102)

                state.poll_and_restart(now=101.9)
                self.assertIsNone(state.process)
                state.poll_and_restart(now=102)
                self.assertIsNotNone(state.process)
                self.assertNotEqual(state.process.pid, first.pid)

    def test_exponential_backoff_is_capped(self) -> None:
        state = self.state("render")
        with mock.patch.object(supervisor, "RESTART_BASE", 2), mock.patch.object(
            supervisor, "RESTART_MAX", 5
        ):
            state.start()
            delays = []
            now = 100.0
            for expected in (2, 4, 5, 5):
                state.process.returncode = 1
                state.poll_and_restart(now)
                delay = state.next_start_at - now
                delays.append(delay)
                self.assertEqual(delay, expected)
                now = state.next_start_at
                state.poll_and_restart(now)
                self.assertIsNotNone(state.process)
        self.assertEqual(delays, [2, 4, 5, 5])

    def test_stale_heartbeat_terminates_and_schedules_restart(self) -> None:
        state = self.state("render")
        state.start()
        process = state.process
        state.started_at = 0
        stale_time = datetime.fromtimestamp(0, timezone.utc).isoformat()
        (self.heartbeat_dir / "render.json").write_text(
            json.dumps({"timestamp": stale_time}), encoding="utf-8"
        )

        def terminate_group(_pid: int, sig: int) -> None:
            if sig == signal.SIGTERM:
                process.returncode = -signal.SIGTERM

        with mock.patch.object(supervisor, "STARTUP_GRACE", 0), mock.patch.dict(
            supervisor.STALE_LIMITS, {"render": 10}
        ), mock.patch.object(supervisor.os, "killpg", side_effect=terminate_group):
            state.poll_and_restart(now=5000)

        self.assertEqual(state.restart_count, 1)
        self.assertIn("Heartbeat stale", state.last_error)
        self.assertEqual(state.next_start_at, 5002)
        self.assertIsNone(state.process)

    def test_restart_storm_is_reported_in_health(self) -> None:
        state = self.state("youtube")
        with mock.patch.object(supervisor, "RESTART_STORM_LIMIT", 3), mock.patch.object(
            supervisor, "RESTART_BASE", 0
        ):
            for index in range(3):
                state.start()
                state.process.returncode = 2
                state.poll_and_restart(now=100 + index)
            health = state.health(now=104)
            self.assertEqual(health["restartsInWindow"], 3)
            self.assertTrue(health["restartStorm"])


class SupervisorStartupShutdownTests(unittest.TestCase):
    def test_shutdown_during_startup_prevents_second_worker_start(self) -> None:
        instance = supervisor.Supervisor()
        first = instance.states["render"]
        second = instance.states["youtube"]
        entered_start = threading.Event()
        release_start = threading.Event()
        first_started: list[bool] = []
        second_started: list[bool] = []
        first_stopped: list[bool] = []

        def blocked_start() -> None:
            entered_start.set()
            if not release_start.wait(timeout=3):
                raise AssertionError("test did not release initial worker start")
            first_started.append(True)

        first.start = blocked_start
        second.start = lambda: second_started.append(True)
        first.stop = lambda: first_stopped.append(True)
        second.stop = lambda: None

        runner = threading.Thread(target=instance.run)
        runner.start()
        self.assertTrue(entered_start.wait(timeout=2))

        stopper = threading.Thread(target=instance.shutdown)
        stopper.start()
        deadline = time.monotonic() + 2
        while not instance.stopping.is_set() and time.monotonic() < deadline:
            time.sleep(0.005)
        self.assertTrue(instance.stopping.is_set())

        release_start.set()
        runner.join(timeout=2)
        stopper.join(timeout=2)

        self.assertFalse(runner.is_alive())
        self.assertFalse(stopper.is_alive())
        self.assertEqual(first_started, [True])
        self.assertEqual(second_started, [])
        self.assertEqual(first_stopped, [True])


if __name__ == "__main__":
    unittest.main(verbosity=2)
