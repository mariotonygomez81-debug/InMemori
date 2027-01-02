"""Supervised, fail-closed cleanup worker for private time-capsule media."""
from __future__ import annotations

import logging
import os
import signal
import threading
from typing import Any

from workers.runtime_config import positive_int
from workers.time_capsule_media_storage_cleanup import cleanup_time_capsule_media_storage
from workers.worker_runtime import write_heartbeat

LOG = logging.getLogger("inmemori.time_capsule_media_cleanup_worker")
POLL_SECONDS = positive_int("INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_POLL_SECONDS", 900)
HEARTBEAT_SECONDS = positive_int("INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_HEARTBEAT_SECONDS", 30)
BATCH_SIZE = 100
STOP_REQUESTED = threading.Event()
_STATE_LOCK = threading.RLock()
_STATE: dict[str, Any] = {"state": "starting"}


def release_latch_open() -> bool:
    """Require two explicit opt-ins; default operation is heartbeat-only and zero-I/O."""
    required = (
        "INMEMORI_TIME_CAPSULE_MEDIA_STORAGE_READY",
        "INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_ENABLED",
    )
    return all(os.getenv(name, "").strip().lower() == "true" for name in required)


def set_state(state: str, **details: Any) -> None:
    with _STATE_LOCK:
        _STATE.clear()
        _STATE.update({"state": state, **details})


def snapshot_state() -> dict[str, Any]:
    with _STATE_LOCK:
        return dict(_STATE)


def db_client() -> Any:
    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        raise RuntimeError("TIME_CAPSULE_MEDIA_DATABASE_CONFIGURATION_MISSING")
    from supabase import create_client
    return create_client(url, key)


def run_cycle(client: Any | None = None) -> tuple[dict[str, int | float | None], Any | None]:
    """Run one bounded cleanup batch; closed release latch performs no Supabase I/O."""
    if not release_latch_open():
        set_state("disabled", reason="release_latch_closed")
        return {"checked": 0, "removed": 0, "failed": 0, "disabled": 1, "oldest_pending_hours": None}, client

    set_state("processing")
    if client is None:
        client = db_client()
    metrics = cleanup_time_capsule_media_storage(client, limit=BATCH_SIZE)
    set_state("idle", **metrics)
    return metrics, client


def heartbeat_loop() -> None:
    while not STOP_REQUESTED.is_set():
        snapshot = snapshot_state()
        state = str(snapshot.pop("state", "unknown"))
        try:
            write_heartbeat("time-capsule-media-cleanup", state=state, **snapshot)
        except Exception as error:  # noqa: BLE001 - heartbeat failure must not stop cleanup recovery
            LOG.error("Time capsule media cleanup heartbeat failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(HEARTBEAT_SECONDS)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    signal.signal(signal.SIGTERM, lambda *_: STOP_REQUESTED.set())
    signal.signal(signal.SIGINT, lambda *_: STOP_REQUESTED.set())
    heartbeat = threading.Thread(
        target=heartbeat_loop, name="time-capsule-media-cleanup-heartbeat", daemon=True
    )
    heartbeat.start()
    client: Any | None = None
    LOG.info(
        "Time capsule media cleanup worker started; release latch %s",
        "open" if release_latch_open() else "closed",
    )
    while not STOP_REQUESTED.is_set():
        try:
            metrics, client = run_cycle(client)
            if metrics.get("checked"):
                LOG.info(
                    "Time capsule media cleanup checked=%s removed=%s failed=%s",
                    metrics.get("checked"), metrics.get("removed"), metrics.get("failed"),
                )
        except Exception as error:  # noqa: BLE001 - preserve durable leases for safe retries
            client = None
            set_state("error", error_type=type(error).__name__)
            LOG.error("Time capsule media cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(POLL_SECONDS)
    heartbeat.join(timeout=HEARTBEAT_SECONDS + 2)
    set_state("stopped")
    write_heartbeat("time-capsule-media-cleanup", **snapshot_state())
    LOG.info("Time capsule media cleanup worker stopped")


if __name__ == "__main__":
    main()
