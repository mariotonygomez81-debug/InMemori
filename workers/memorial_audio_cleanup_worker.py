"""Supervised, fail-closed reconciliation worker for private memorial audio objects."""
from __future__ import annotations

import logging
import os
import signal
import threading
from typing import Any

from workers.memorial_audio_cleanup import cleanup_private_memorial_audio
from workers.runtime_config import positive_int
from workers.worker_runtime import write_heartbeat

LOG = logging.getLogger("inmemori.memorial_audio_cleanup_worker")
POLL_SECONDS = positive_int("INMEMORI_MEMORIAL_AUDIO_CLEANUP_POLL_SECONDS", 900)
HEARTBEAT_SECONDS = positive_int("INMEMORI_MEMORIAL_AUDIO_CLEANUP_HEARTBEAT_SECONDS", 30)
BATCH_SIZE = 100
STOP_REQUESTED = threading.Event()
_STATE_LOCK = threading.RLock()
_STATE: dict[str, Any] = {"state": "starting"}


def release_latch_open() -> bool:
    """Require the feature, private bucket, and cleanup worker to be explicitly released."""
    required = (
        "INMEMORI_MEMORIAL_AUDIO_ENABLED",
        "INMEMORI_MEMORIAL_AUDIO_STORAGE_READY",
        "INMEMORI_MEMORIAL_AUDIO_CLEANUP_ENABLED",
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
        raise RuntimeError("MEMORIAL_AUDIO_DATABASE_CONFIGURATION_MISSING")
    from supabase import create_client
    return create_client(url, key)


def run_cycle(client: Any | None = None) -> tuple[dict[str, int | float | None], Any | None]:
    """Run one bounded cleanup batch; a closed latch performs zero database or Storage I/O."""
    if not release_latch_open():
        set_state("disabled", reason="release_latch_closed")
        return {"checked": 0, "removed": 0, "failed": 0, "disabled": 1}, client

    set_state("processing")
    if client is None:
        client = db_client()
    metrics = cleanup_private_memorial_audio(client, limit=BATCH_SIZE)
    set_state("idle", **metrics)
    return metrics, client


def heartbeat_loop() -> None:
    """Keep process liveness observable independently of a Storage cleanup batch."""
    while not STOP_REQUESTED.is_set():
        snapshot = snapshot_state()
        state = str(snapshot.pop("state", "unknown"))
        try:
            write_heartbeat("memorial-audio-cleanup", state=state, **snapshot)
        except Exception as error:  # noqa: BLE001 - heartbeat failure must not stop cleanup recovery
            LOG.error("Memorial audio cleanup heartbeat failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(HEARTBEAT_SECONDS)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    signal.signal(signal.SIGTERM, lambda *_: STOP_REQUESTED.set())
    signal.signal(signal.SIGINT, lambda *_: STOP_REQUESTED.set())
    heartbeat = threading.Thread(
        target=heartbeat_loop, name="memorial-audio-cleanup-heartbeat", daemon=True
    )
    heartbeat.start()
    client: Any | None = None
    LOG.info(
        "Memorial audio cleanup worker started; release latch %s",
        "open" if release_latch_open() else "closed",
    )
    while not STOP_REQUESTED.is_set():
        try:
            metrics, client = run_cycle(client)
            if metrics.get("checked"):
                LOG.info(
                    "Memorial audio cleanup checked=%s removed=%s failed=%s",
                    metrics.get("checked"), metrics.get("removed"), metrics.get("failed"),
                )
        except Exception as error:  # noqa: BLE001 - leases and tombstones remain recoverable
            client = None
            set_state("error", error_type=type(error).__name__)
            LOG.error("Memorial audio cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(POLL_SECONDS)
    heartbeat.join(timeout=HEARTBEAT_SECONDS + 2)
    set_state("stopped")
    write_heartbeat("memorial-audio-cleanup", **snapshot_state())
    LOG.info("Memorial audio cleanup worker stopped")


if __name__ == "__main__":
    main()
