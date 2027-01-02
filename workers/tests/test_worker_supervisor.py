from __future__ import annotations

import json
import os
import subprocess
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


class WorkerProcessReapingTests(unittest.TestCase):
    def test_stop_reaps_and_clears_already_exited_process(self) -> None:
        state = supervisor.WorkerState("render", supervisor.WORKERS["render"])
        process = FakeProcess()
        process.returncode = 9
        state.process = process
        state.stop()
        self.assertIsNone(state.process)
        self.assertEqual(process.wait_calls, [0])

    def test_stop_escalates_to_sigkill_and_reaps_child(self) -> None:
        class SlowProcess(FakeProcess):
            def __init__(self) -> None:
                super().__init__()
                self.wait_count = 0
            def wait(self, timeout=None):
                self.wait_calls.append(timeout)
                self.wait_count += 1
                if self.wait_count == 1:
                    raise subprocess.TimeoutExpired("worker", timeout)
                self.returncode = -signal.SIGKILL
                return self.returncode
        state = supervisor.WorkerState("render", supervisor.WORKERS["render"])
        process = SlowProcess()
        state.process = process
        signals: list[tuple[int, int]] = []
        with mock.patch.object(supervisor.os, "killpg", side_effect=lambda pid, sig: signals.append((pid, sig))), mock.patch.dict(os.environ, {"WORKER_GRACEFUL_STOP_SECONDS": "0"}):
            state.stop()
        self.assertEqual(signals, [(process.pid, signal.SIGTERM), (process.pid, signal.SIGKILL)])
        self.assertEqual(process.wait_calls, [0, 5])
        self.assertIsNone(state.process)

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

    def test_all_workers_restart_independently(self) -> None:
        for name in ("render", "youtube", "account-deletion", "memorial-audio-cleanup", "time-capsule-media-cleanup"):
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


class HealthEndpointTests(unittest.TestCase):
    def test_healthz_and_readyz_return_ok_snapshot(self) -> None:
        from http.server import ThreadingHTTPServer
        from urllib.error import HTTPError
        from urllib.request import urlopen

        class Snapshot:
            def snapshot(self):
                return {"status": "ok", "workers": {"render": {"status": "ok"}}}

        supervisor.HealthHandler.supervisor = Snapshot()
        server = ThreadingHTTPServer(("127.0.0.1", 0), supervisor.HealthHandler)
        server_thread = threading.Thread(target=server.serve_forever, daemon=True)
        server_thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server_thread.join, 2)
        self.addCleanup(server.shutdown)
        base = f"http://127.0.0.1:{server.server_port}"

        for path in ("/healthz", "/readyz"):
            with self.subTest(path=path), urlopen(base + path, timeout=2) as response:
                self.assertEqual(response.status, 200)
                payload = json.loads(response.read())
                self.assertEqual(payload["status"], "ok")

        with self.assertRaises(HTTPError) as raised:
            urlopen(base + "/unknown", timeout=2)
        self.assertEqual(raised.exception.code, 404)

    def test_degraded_snapshot_returns_503_for_both_endpoints(self) -> None:
        from http.server import ThreadingHTTPServer
        from urllib.error import HTTPError
        from urllib.request import urlopen

        class Snapshot:
            def snapshot(self):
                return {"status": "degraded", "workers": {"youtube": {"status": "degraded"}}}

        supervisor.HealthHandler.supervisor = Snapshot()
        server = ThreadingHTTPServer(("127.0.0.1", 0), supervisor.HealthHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join, 2)
        self.addCleanup(server.shutdown)
        base = f"http://127.0.0.1:{server.server_port}"

        for path in ("/healthz", "/readyz"):
            with self.subTest(path=path), self.assertRaises(HTTPError) as raised:
                urlopen(base + path, timeout=2)
            self.assertEqual(raised.exception.code, 503)
            self.assertEqual(json.loads(raised.exception.read())["status"], "degraded")


class RestartWindowAndShutdownTests(unittest.TestCase):
    def test_restart_storm_expires_after_window(self) -> None:
        state = supervisor.WorkerState("render", supervisor.WORKERS["render"])
        state.restarts.extend([10.0, 20.0, 24.0])
        state.next_start_at = 9999
        with mock.patch.object(supervisor, "RESTART_STORM_LIMIT", 3), mock.patch.object(
            supervisor, "RESTART_STORM_WINDOW", 5
        ):
            state.poll_and_restart(now=26.0)
            health = state.health(now=26.0)
        self.assertEqual(health["restartsInWindow"], 1)
        self.assertFalse(health["restartStorm"])

    def test_worker_stop_escalates_from_sigterm_to_sigkill_on_timeout(self) -> None:
        state = supervisor.WorkerState("render", supervisor.WORKERS["render"])
        process = FakeProcess()
        state.process = process
        wait_attempts = 0
        def wait_after_kill(timeout=None):
            nonlocal wait_attempts
            wait_attempts += 1
            if wait_attempts == 1:
                raise subprocess.TimeoutExpired("worker", timeout)
            process.returncode = -signal.SIGKILL
            return process.returncode
        process.wait = mock.Mock(side_effect=wait_after_kill)
        signals: list[tuple[int, int]] = []
        with mock.patch.object(supervisor.os, "killpg", side_effect=lambda pid, sig: signals.append((pid, sig))), mock.patch.dict(
            os.environ, {"WORKER_GRACEFUL_STOP_SECONDS": "1"}
        ):
            state.stop()
        self.assertEqual(signals, [(process.pid, signal.SIGTERM), (process.pid, signal.SIGKILL)])
        self.assertEqual(process.wait.call_args_list, [mock.call(timeout=1.0), mock.call(timeout=5)])
        self.assertIsNone(state.process)

    def test_supervisor_shutdown_kills_process_groups_after_timeout(self) -> None:
        instance = supervisor.Supervisor()
        processes = []
        signals: list[tuple[int, int]] = []
        for state in instance.states.values():
            process = FakeProcess()
            state.process = process
            state.stop = lambda: None
            processes.append(process)
        with mock.patch.object(supervisor.os, "killpg", side_effect=lambda pid, sig: signals.append((pid, sig))), mock.patch.dict(
            os.environ, {"WORKER_GRACEFUL_STOP_SECONDS": "0"}
        ):
            instance.shutdown()
        self.assertCountEqual(
            signals, [(process.pid, signal.SIGKILL) for process in processes]
        )
        self.assertTrue(all(process.wait_calls == [5] for process in processes))
        self.assertTrue(instance.stopping.is_set())
        self.assertTrue(all(state.process is None for state in instance.states.values()))



class SupervisorIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        patcher = mock.patch.object(supervisor, "HEARTBEAT_DIR", Path(self.temp.name))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(self.temp.cleanup)
        self.processes: list[FakeProcess] = []

        def spawn(*_args, **_kwargs):
            process = FakeProcess()
            self.processes.append(process)
            return process

        popen_patcher = mock.patch.object(supervisor.subprocess, "Popen", side_effect=spawn)
        popen_patcher.start()
        self.addCleanup(popen_patcher.stop)

        def signal_fake_group(pid: int, sig: int) -> None:
            for process in self.processes:
                if process.pid == pid and process.returncode is None:
                    process.returncode = -sig
                    return

        kill_patcher = mock.patch.object(
            supervisor.os, "killpg", side_effect=signal_fake_group
        )
        kill_patcher.start()
        self.addCleanup(kill_patcher.stop)

    def test_supervisor_starts_all_workers(self) -> None:
        instance = supervisor.Supervisor()
        names = list(supervisor.WORKERS)
        with mock.patch.object(supervisor, "CHECK_INTERVAL", 0.01):
            runner = threading.Thread(target=instance.run)
            runner.start()
            deadline = time.monotonic() + 2
            while len(self.processes) < len(names) and time.monotonic() < deadline:
                time.sleep(0.005)
            self.assertEqual(len(self.processes), len(names))
            for index, name in enumerate(names):
                self.assertIs(instance.states[name].process, self.processes[index])
            instance.shutdown()
            runner.join(timeout=2)
        self.assertFalse(runner.is_alive())
        self.assertTrue(all(p.returncode is not None for p in self.processes))

    def test_one_worker_crash_recovers_without_restarting_the_other(self) -> None:
        instance = supervisor.Supervisor()
        with mock.patch.object(supervisor, "CHECK_INTERVAL", 0.005), mock.patch.object(
            supervisor, "RESTART_BASE", 0
        ):
            runner = threading.Thread(target=instance.run)
            runner.start()
            deadline = time.monotonic() + 2
            while len(self.processes) < len(supervisor.WORKERS) and time.monotonic() < deadline:
                time.sleep(0.005)
            self.assertEqual(len(self.processes), len(supervisor.WORKERS))
            render_first = instance.states["render"].process
            youtube_original = instance.states["youtube"].process
            deletion_original = instance.states["account-deletion"].process
            audio_cleanup_original = instance.states["memorial-audio-cleanup"].process
            render_first.returncode = 23

            deadline = time.monotonic() + 2
            while (instance.states["render"].process is render_first or len(self.processes) < len(supervisor.WORKERS) + 1) and time.monotonic() < deadline:
                time.sleep(0.005)

            self.assertEqual(len(self.processes), len(supervisor.WORKERS) + 1)
            self.assertIsNot(instance.states["render"].process, render_first)
            self.assertIs(instance.states["youtube"].process, youtube_original)
            self.assertIs(instance.states["account-deletion"].process, deletion_original)
            self.assertIs(instance.states["memorial-audio-cleanup"].process, audio_cleanup_original)
            self.assertEqual(instance.states["render"].restart_count, 1)
            self.assertEqual(instance.states["youtube"].restart_count, 0)
            instance.shutdown()
            runner.join(timeout=2)
        self.assertFalse(runner.is_alive())
        self.assertTrue(all(p.returncode is not None for p in self.processes))

    def test_snapshot_aggregates_healthy_and_degraded_workers(self) -> None:
        instance = supervisor.Supervisor()
        now = time.time()
        for state in instance.states.values():
            state.process = FakeProcess()
            state.started_at = now
        with mock.patch.object(supervisor, "STARTUP_GRACE", 60):
            healthy = instance.snapshot()
            self.assertEqual(healthy["status"], "ok")
            self.assertEqual({item["status"] for item in healthy["workers"].values()}, {"ok"})
            instance.states["youtube"].process.returncode = 31
            degraded = instance.snapshot()
        self.assertEqual(degraded["status"], "degraded")
        self.assertEqual(degraded["workers"]["render"]["status"], "ok")
        self.assertEqual(degraded["workers"]["youtube"]["status"], "degraded")

    def test_watchdog_and_sigterm_are_serialized_without_respawn(self) -> None:
        instance = supervisor.Supervisor()
        with mock.patch.object(supervisor, "CHECK_INTERVAL", 0.005):
            runner = threading.Thread(target=instance.run)
            runner.start()
            deadline = time.monotonic() + 2
            while len(self.processes) < len(supervisor.WORKERS) and time.monotonic() < deadline:
                time.sleep(0.005)
            self.assertEqual(len(self.processes), len(supervisor.WORKERS))

            entered = threading.Event()
            release = threading.Event()
            def blocked_watchdog(_now: float) -> None:
                entered.set()
                if not release.wait(timeout=2):
                    raise AssertionError("watchdog test was not released")
            instance.states["render"].poll_and_restart = blocked_watchdog

            self.assertTrue(entered.wait(timeout=2))
            shutdown_thread = threading.Thread(target=instance.shutdown)
            shutdown_thread.start()
            deadline = time.monotonic() + 2
            while not instance.stopping.is_set() and time.monotonic() < deadline:
                time.sleep(0.005)
            self.assertTrue(instance.stopping.is_set())
            release.set()
            shutdown_thread.join(timeout=2)
            runner.join(timeout=2)

        self.assertFalse(shutdown_thread.is_alive())
        self.assertFalse(runner.is_alive())
        self.assertEqual(len(self.processes), len(supervisor.WORKERS))
        self.assertTrue(all(p.returncode is not None for p in self.processes))
        self.assertTrue(all(state.process is None for state in instance.states.values()))

    def test_shutdown_leaves_no_live_process_groups(self) -> None:
        instance = supervisor.Supervisor()
        processes = {}
        signals_seen: list[tuple[int, int]] = []
        for name, state in instance.states.items():
            process = FakeProcess()
            processes[name] = process
            state.process = process

        with mock.patch.object(
            supervisor.os, "killpg",
            side_effect=lambda pid, sig: signals_seen.append((pid, sig)),
        ), mock.patch.dict(os.environ, {"WORKER_GRACEFUL_STOP_SECONDS": "1"}):
            instance.shutdown()

        self.assertEqual(
            {pid for pid, sig in signals_seen if sig == signal.SIGTERM},
            {process.pid for process in processes.values()},
        )
        self.assertTrue(instance.stopping.is_set())
        self.assertTrue(all(state.process is None for state in instance.states.values()))
        self.assertTrue(all(process.returncode == 0 for process in processes.values()))


if __name__ == "__main__":
    unittest.main(verbosity=2)


