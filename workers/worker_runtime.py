"""Shared heartbeat helpers for InMemori background workers."""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def heartbeat_dir() -> Path:
    path = Path(os.getenv("WORKER_HEARTBEAT_DIR", "/tmp/inmemori-worker-heartbeats"))
    path.mkdir(parents=True, exist_ok=True)
    return path


def write_heartbeat(worker: str, state: str = "running", **details: Any) -> None:
    directory = heartbeat_dir()
    payload = {
        "worker": worker,
        "state": state,
        "pid": os.getpid(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        **details,
    }
    fd, temp_name = tempfile.mkstemp(prefix=f".{worker}-", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, ensure_ascii=False)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp_name, directory / f"{worker}.json")
    finally:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
