"""Supervises all configured InMemori workers and exposes process health over HTTP.

Run from the repository root:
    python -m workers.worker_supervisor
"""
from __future__ import annotations

import json
import logging
import os
import signal
import subprocess
import sys
import threading
import time
from collections import deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from workers.runtime_config import non_negative_float, non_negative_int, positive_float, positive_int, tcp_port

ROOT = Path(__file__).resolve().parent.parent
HEARTBEAT_DIR = Path(os.getenv("WORKER_HEARTBEAT_DIR", "/tmp/inmemori-worker-heartbeats"))
HEALTH_HOST = os.getenv("WORKER_HEALTH_HOST", "127.0.0.1")
HEALTH_PORT = tcp_port("WORKER_HEALTH_PORT", 8765)
CHECK_INTERVAL = positive_float("WORKER_SUPERVISOR_INTERVAL", 5)
STARTUP_GRACE = non_negative_int("WORKER_STARTUP_GRACE_SECONDS", 180)
RENDER_STALE = positive_int("RENDER_HEARTBEAT_STALE_SECONDS", 2700)
YOUTUBE_STALE = positive_int("YOUTUBE_HEARTBEAT_STALE_SECONDS", 900)
ACCOUNT_DELETION_STALE = positive_int("ACCOUNT_DELETION_HEARTBEAT_STALE_SECONDS", 120)
MEMORIAL_AUDIO_CLEANUP_STALE = positive_int("MEMORIAL_AUDIO_CLEANUP_HEARTBEAT_STALE_SECONDS", 120)
TIME_CAPSULE_MEDIA_CLEANUP_STALE = positive_int("TIME_CAPSULE_MEDIA_CLEANUP_HEARTBEAT_STALE_SECONDS", 120)
RESTART_BASE = positive_float("WORKER_RESTART_BASE_SECONDS", 2)
RESTART_MAX = positive_float("WORKER_RESTART_MAX_SECONDS", 60)
RESTART_STORM_LIMIT = positive_int("WORKER_RESTART_STORM_LIMIT", 10)
RESTART_STORM_WINDOW = positive_int("WORKER_RESTART_STORM_WINDOW_SECONDS", 600)

if RESTART_MAX < RESTART_BASE:
    raise ValueError("WORKER_RESTART_MAX_SECONDS must be greater than or equal to WORKER_RESTART_BASE_SECONDS")

WORKERS = {
    "render": ["-u", "-m", "workers.queue_worker"],
    "youtube": ["-u", "-m", "workers.youtube_upload_worker"],
    "account-deletion": ["-u", "-m", "workers.account_deletion_worker"],
    "memorial-audio-cleanup": ["-u", "-m", "workers.memorial_audio_cleanup_worker"],
    "time-capsule-media-cleanup": ["-u", "-m", "workers.time_capsule_media_cleanup_worker"],
}
STALE_LIMITS = {"render": RENDER_STALE, "youtube": YOUTUBE_STALE, "account-deletion": ACCOUNT_DELETION_STALE, "memorial-audio-cleanup": MEMORIAL_AUDIO_CLEANUP_STALE, "time-capsule-media-cleanup": TIME_CAPSULE_MEDIA_CLEANUP_STALE}
LOG = logging.getLogger("inmemori.supervisor")


def terminate_process_group(
    process: subprocess.Popen[bytes], graceful_timeout: float
) -> int | None:
    """Terminate a worker process group and always reap the direct child."""
    if process.poll() is not None:
        return process.wait(timeout=0)
    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    try:
        return process.wait(timeout=graceful_timeout)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        return process.wait(timeout=5)

class WorkerState:
    def __init__(self, name: str, command: list[str]) -> None:
        self.name = name
        self.command = command
        self.process: subprocess.Popen[bytes] | None = None
        self.started_at: float | None = None
        self.next_start_at = 0.0
        self.restart_count = 0
        self.restarts: deque[float] = deque()
        self.last_exit_code: int | None = None
        self.last_error: str | None = None
        self.last_restart_at: float | None = None

    def start(self) -> None:
        env = os.environ.copy()
        env["WORKER_HEARTBEAT_DIR"] = str(HEARTBEAT_DIR)
        self.process = subprocess.Popen(
            [sys.executable, *self.command],
            cwd=ROOT,
            env=env,
            stdin=subprocess.DEVNULL,
            start_new_session=True,
        )
        self.started_at = time.time()
        LOG.info("Started %s worker pid=%s", self.name, self.process.pid)

    def stop(self) -> None:
        process = self.process
        if process is None:
            return
        try:
            terminate_process_group(
                process, non_negative_float("WORKER_GRACEFUL_STOP_SECONDS", 100)
            )
        except subprocess.TimeoutExpired:
            LOG.critical("Could not reap %s worker after SIGKILL", self.name)
        finally:
            if process.poll() is not None:
                self.process = None

    def poll_and_restart(self, now: float) -> None:
        stale_reason: str | None = None
        if self.process and self.process.poll() is None and self.started_at is not None:
            if now - self.started_at > STARTUP_GRACE:
                heartbeat_file = HEARTBEAT_DIR / f"{self.name}.json"
                try:
                    heartbeat = json.loads(heartbeat_file.read_text(encoding="utf-8"))
                    heartbeat_at = datetime.fromisoformat(heartbeat["timestamp"]).timestamp()
                    stale = now - heartbeat_at > STALE_LIMITS[self.name]
                except (OSError, ValueError, KeyError, TypeError):
                    stale = True
                if stale:
                    stale_reason = f"Heartbeat stale for {self.name}; watchdog terminated worker"
                    LOG.error(stale_reason)
                    try:
                        terminate_process_group(self.process, graceful_timeout=15)
                    except subprocess.TimeoutExpired:
                        LOG.critical("Could not reap stale %s worker", self.name)

        if self.process and self.process.poll() is not None:
            self.last_exit_code = self.process.returncode
            self.last_error = stale_reason or f"Worker exited with code {self.last_exit_code}"
            LOG.error("%s worker exited code=%s", self.name, self.last_exit_code)
            try:
                os.killpg(self.process.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            self.process = None
            self.restart_count += 1
            self.restarts.append(now)
            self.last_restart_at = now
            delay = min(RESTART_BASE * (2 ** min(self.restart_count - 1, 8)), RESTART_MAX)
            self.next_start_at = now + delay
            LOG.warning("Scheduling %s restart in %.1fs", self.name, delay)

        while self.restarts and now - self.restarts[0] > RESTART_STORM_WINDOW:
            self.restarts.popleft()

        if self.process is None and now >= self.next_start_at:
            try:
                self.start()
            except Exception as error:
                self.last_error = str(error)
                self.next_start_at = now + RESTART_MAX
                LOG.exception("Could not start %s worker", self.name)

    def health(self, now: float) -> dict[str, Any]:
        process_alive = self.process is not None and self.process.poll() is None
        heartbeat_file = HEARTBEAT_DIR / f"{self.name}.json"
        heartbeat: dict[str, Any] | None = None
        heartbeat_age: float | None = None
        heartbeat_fresh = False
        try:
            heartbeat = json.loads(heartbeat_file.read_text(encoding="utf-8"))
            stamp = datetime.fromisoformat(heartbeat["timestamp"])
            heartbeat_age = max(0.0, now - stamp.timestamp())
            heartbeat_fresh = heartbeat_age <= STALE_LIMITS[self.name]
        except (OSError, ValueError, KeyError, TypeError):
            heartbeat = None

        within_startup_grace = (
            self.started_at is not None and now - self.started_at <= STARTUP_GRACE
        )
        healthy = process_alive and (heartbeat_fresh or within_startup_grace)
        recent_restart_count = len(self.restarts)
        return {
            "status": "ok" if healthy else "degraded",
            "pid": self.process.pid if process_alive and self.process else None,
            "processAlive": process_alive,
            "heartbeatAgeSeconds": round(heartbeat_age, 1) if heartbeat_age is not None else None,
            "heartbeat": heartbeat,
            "restartCount": self.restart_count,
            "restartsInWindow": recent_restart_count,
            "restartStorm": recent_restart_count >= RESTART_STORM_LIMIT,
            "lastExitCode": self.last_exit_code,
            "lastError": self.last_error,
        }


class Supervisor:
    def __init__(self) -> None:
        self.states = {name: WorkerState(name, cmd) for name, cmd in WORKERS.items()}
        self.started_at = time.time()
        self.stopping = threading.Event()
        self.lock = threading.RLock()

    def snapshot(self) -> dict[str, Any]:
        now = time.time()
        with self.lock:
            workers = {name: state.health(now) for name, state in self.states.items()}
        all_healthy = all(item["status"] == "ok" for item in workers.values())
        restart_storm = any(item["restartStorm"] for item in workers.values())
        return {
            "status": "ok" if all_healthy and not restart_storm else "degraded",
            "service": "inmemori-worker-supervisor",
            "uptimeSeconds": round(now - self.started_at),
            "workers": workers,
            "checkedAt": datetime.now(timezone.utc).isoformat(),
        }

    def run(self) -> None:
        HEARTBEAT_DIR.mkdir(parents=True, exist_ok=True)
        # Serialize initial process creation with shutdown so a SIGTERM during
        # startup cannot leave newly spawned workers running after the supervisor exits.
        with self.lock:
            if self.stopping.is_set():
                return
            for state in self.states.values():
                if self.stopping.is_set():
                    break
                try:
                    state.start()
                except Exception as error:
                    state.last_error = str(error)
                    state.next_start_at = time.time() + RESTART_BASE
                    LOG.exception("Initial start failed for %s worker", state.name)
        while not self.stopping.wait(CHECK_INTERVAL):
            with self.lock:
                if self.stopping.is_set():
                    break
                for state in self.states.values():
                    state.poll_and_restart(time.time())

    def shutdown(self) -> None:
        self.stopping.set()
        with self.lock:
            states = list(self.states.values())
        # Signal and wait concurrently so both active jobs fit the host shutdown window.
        stoppers = [
            threading.Thread(target=state.stop, name=f"stop-{state.name}", daemon=True)
            for state in states
        ]
        for stopper in stoppers:
            stopper.start()
        deadline = time.monotonic() + float(os.getenv("WORKER_GRACEFUL_STOP_SECONDS", "100")) + 5
        for stopper in stoppers:
            stopper.join(timeout=max(0, deadline - time.monotonic()))
        for state in states:
            process = state.process
            if process is None:
                continue
            if process.poll() is None:
                LOG.error("Force stopping %s worker after graceful timeout", state.name)
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    LOG.critical("Could not reap %s worker after supervisor SIGKILL", state.name)
            if process.poll() is not None:
                state.process = None


class HealthHandler(BaseHTTPRequestHandler):
    supervisor: Supervisor

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path not in ("/healthz", "/readyz"):
            self.send_error(404)
            return
        payload = self.supervisor.snapshot()
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        status = 200 if payload["status"] == "ok" else 503
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:
        LOG.info("health %s - %s", self.address_string(), format % args)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    supervisor = Supervisor()
    HealthHandler.supervisor = supervisor
    server = ThreadingHTTPServer((HEALTH_HOST, HEALTH_PORT), HealthHandler)
    server.daemon_threads = True

    def request_shutdown(signum: int, _frame: Any) -> None:
        LOG.info("Received signal %s; shutting down workers", signum)
        supervisor.shutdown()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, request_shutdown)
    signal.signal(signal.SIGINT, request_shutdown)

    thread = threading.Thread(target=supervisor.run, name="worker-supervisor", daemon=True)
    thread.start()
    LOG.info("Worker supervisor listening on %s:%s", HEALTH_HOST, HEALTH_PORT)
    try:
        server.serve_forever(poll_interval=1)
    finally:
        supervisor.shutdown()
        thread.join(timeout=25)
        server.server_close()
        LOG.info("Worker supervisor stopped")


if __name__ == "__main__":
    main()
