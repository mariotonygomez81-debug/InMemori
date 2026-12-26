"""Independently supervised, fail-closed account deletion worker.

No Supabase/Auth/Storage access occurs until ACCOUNT_DELETION_PROCESSOR_RELEASED=true.
The processor itself accepts only approved requests and enforces holds, ownership,
immutable manifests, Storage absence confirmation and eight verification receipts.
"""
from __future__ import annotations

import logging
import os
import signal
import threading
from typing import Any

from supabase import Client, create_client

from workers.runtime_config import positive_int
from workers.worker_runtime import write_heartbeat

LOG = logging.getLogger("inmemori.account_deletion_worker")
POLL_SECONDS = positive_int("ACCOUNT_DELETION_POLL_SECONDS", 300)
HEARTBEAT_SECONDS = positive_int("ACCOUNT_DELETION_HEARTBEAT_SECONDS", 30)
STOP_REQUESTED = threading.Event()
_STATE_LOCK = threading.RLock()
_STATE: dict[str, Any] = {"state": "starting"}


def release_latch_open() -> bool:
    """Require a literal affirmative release; every other value remains disabled."""
    return os.getenv("ACCOUNT_DELETION_PROCESSOR_RELEASED", "").strip().lower() == "true"


def set_state(state: str, **details: Any) -> None:
    with _STATE_LOCK:
        _STATE.clear()
        _STATE.update({"state": state, **details})


def db_client() -> Client:
    url = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not url or not key:
        raise RuntimeError("ACCOUNT_DELETION_DATABASE_CONFIGURATION_MISSING")
    return create_client(url, key)


def run_cycle(client: Client | None = None) -> tuple[dict[str, int], Client | None]:
    """Run at most one approved request; the closed latch is a zero-I/O path."""
    if not release_latch_open():
        set_state("disabled", reason="release_latch_closed")
        return {"checked": 0, "completed": 0, "blocked": 0, "disabled": 1}, client

    set_state("processing")
    if client is None:
        client = db_client()
    from workers.account_deletion_processor import process_approved_account_deletion_requests

    metrics = process_approved_account_deletion_requests(client, limit=1)
    set_state("idle", **metrics)
    return metrics, client


def heartbeat_loop() -> None:
    """Keep liveness independent of long Storage/Auth operations."""
    while not STOP_REQUESTED.is_set():
        with _STATE_LOCK:
            snapshot = dict(_STATE)
        state = str(snapshot.pop("state", "unknown"))
        try:
            write_heartbeat("account-deletion", state=state, **snapshot)
        except Exception as error:  # noqa: BLE001 - heartbeat failure must not stop treatment recovery
            LOG.error("Account deletion heartbeat failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(HEARTBEAT_SECONDS)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    signal.signal(signal.SIGTERM, lambda *_: STOP_REQUESTED.set())
    signal.signal(signal.SIGINT, lambda *_: STOP_REQUESTED.set())
    heartbeat = threading.Thread(target=heartbeat_loop, name="account-deletion-heartbeat", daemon=True)
    heartbeat.start()
    client: Client | None = None
    LOG.info("Account deletion worker started; release latch %s", "open" if release_latch_open() else "closed")
    while not STOP_REQUESTED.is_set():
        try:
            metrics, client = run_cycle(client)
            if metrics["checked"]:
                LOG.info("Account deletion cycle checked=%s completed=%s blocked=%s",
                         metrics["checked"], metrics["completed"], metrics["blocked"])
        except Exception as error:  # noqa: BLE001 - preserve durable lease for a safe later retry
            client = None
            set_state("error", error_type=type(error).__name__)
            LOG.error("Account deletion cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(POLL_SECONDS)
    heartbeat.join(timeout=HEARTBEAT_SECONDS + 2)
    set_state("stopped")
    with _STATE_LOCK:
        snapshot = dict(_STATE)
    write_heartbeat("account-deletion", **snapshot)
    LOG.info("Account deletion worker stopped")


if __name__ == "__main__":
    main()
