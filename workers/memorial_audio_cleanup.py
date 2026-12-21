"""Leased deletion and recurring reconciliation of private memorial audio objects."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

BUCKET = "memorial-audio"
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_PATH = re.compile(rf"^{_UUID}/{_UUID}/audio/{_UUID}\.(mp3|m4a|aac|wav|ogg|flac)$")


class StorageRemovalFailure(RuntimeError):
    pass


def _remove_and_confirm_absent(bucket: Any, path: str) -> None:
    """Reconcile a DELETE response against the exact private object name."""
    parsed = PurePosixPath(path)
    folder, filename = str(parsed.parent), parsed.name
    try:
        bucket.remove([path])
    except Exception:
        # A lost response can follow a successful deletion. The retained tombstone
        # lets the next lease retry if this read cannot prove the object is absent.
        pass
    try:
        listed = bucket.list(folder, {"limit": 1000, "search": filename})
    except Exception as exc:
        raise StorageRemovalFailure("STORAGE_ABSENCE_UNCONFIRMED") from exc
    if getattr(listed, "error", None) or not isinstance(getattr(listed, "data", None), list):
        raise StorageRemovalFailure("STORAGE_ABSENCE_UNCONFIRMED")
    if len(listed.data) >= 1000:
        raise StorageRemovalFailure("STORAGE_LIST_TRUNCATED")
    for item in listed.data:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            raise StorageRemovalFailure("STORAGE_LIST_INVALID")
        if item["name"] == filename:
            raise StorageRemovalFailure("STORAGE_REMOVE_PARTIAL")


def _release(db: Any, track_id: str, token: str, code: str) -> None:
    try:
        db.rpc("release_memorial_audio_storage_cleanup", {
            "p_track_id": track_id, "p_lease_token": token, "p_error_code": code,
        }).execute()
    except Exception:
        # The SQL lease expiry is the final recovery mechanism.
        pass


def cleanup_private_memorial_audio(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    """Claim, delete and acknowledge a bounded batch; never erase tombstones."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")
    claim = db.rpc("claim_memorial_audio_storage_cleanup", {"p_limit": limit}).execute()
    if getattr(claim, "error", None):
        raise RuntimeError("MEMORIAL_AUDIO_CLEANUP_CLAIM_FAILED")
    rows = getattr(claim, "data", None)
    if not isinstance(rows, list):
        raise RuntimeError("MEMORIAL_AUDIO_CLEANUP_CLAIM_INVALID")

    metrics: dict[str, int | float | None] = {
        "checked": len(rows), "removed": 0, "failed": 0, "oldest_pending_hours": None,
    }
    ages: list[float] = []
    now = datetime.now(timezone.utc)

    for row in rows:
        if not isinstance(row, dict):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        track_id, path, token = row.get("track_id"), row.get("storage_path"), row.get("lease_token")
        if not all(isinstance(value, str) and value for value in (track_id, path, token)):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        requested_at = row.get("requested_at")
        if isinstance(requested_at, str):
            try:
                stamp = datetime.fromisoformat(requested_at.replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    stamp = stamp.replace(tzinfo=timezone.utc)
                ages.append(max(0.0, (now - stamp).total_seconds() / 3600))
            except ValueError:
                pass

        if not _PATH.fullmatch(path):
            _release(db, track_id, token, "STORAGE_EXCEPTION")
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue

        try:
            _remove_and_confirm_absent(db.storage.from_(BUCKET), path)
        except StorageRemovalFailure:
            _release(db, track_id, token, "STORAGE_REMOVE_FAILED")
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        except Exception:
            _release(db, track_id, token, "STORAGE_EXCEPTION")
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue

        try:
            completed = db.rpc("complete_memorial_audio_storage_cleanup", {
                "p_track_id": track_id, "p_storage_path": path, "p_lease_token": token,
            }).execute()
            if getattr(completed, "error", None) or getattr(completed, "data", None) is not True:
                _release(db, track_id, token, "COMPLETION_UNCONFIRMED")
                metrics["failed"] = int(metrics["failed"] or 0) + 1
                continue
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            _release(db, track_id, token, "COMPLETION_UNCONFIRMED")
            metrics["failed"] = int(metrics["failed"] or 0) + 1

    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
