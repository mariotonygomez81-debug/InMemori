"""Leased and token-fenced cleanup for traditional private time-capsule media."""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any
import re

BUCKET = "time-capsule-media"
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_PATH = re.compile(rf"^{_UUID}/{_UUID}/{_UUID}/{_UUID}$")


class StorageRemovalFailure(RuntimeError):
    pass


def _remove_and_confirm_absent(bucket: Any, path: str) -> None:
    parsed = PurePosixPath(path)
    if not _PATH.fullmatch(path) or parsed.is_absolute() or ".." in parsed.parts:
        raise StorageRemovalFailure("STORAGE_PATH_INVALID")
    folder, filename = str(parsed.parent), parsed.name
    try:
        bucket.remove([path])
    except Exception:
        # Provider timeout may happen after a successful delete; exact-name reconciliation follows.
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


def cleanup_time_capsule_media_storage(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    """Remove exact private objects and acknowledge only with the matching lease token."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")
    claim = db.rpc("claim_time_capsule_media_storage_cleanup", {"p_limit": limit}).execute()
    if getattr(claim, "error", None):
        raise RuntimeError("TIME_CAPSULE_MEDIA_CLEANUP_CLAIM_FAILED")
    rows = getattr(claim, "data", None)
    if not isinstance(rows, list):
        raise RuntimeError("TIME_CAPSULE_MEDIA_CLEANUP_CLAIM_INVALID")
    metrics: dict[str, int | float | None] = {
        "checked": len(rows), "removed": 0, "failed": 0, "oldest_pending_hours": None,
    }
    ages: list[float] = []
    now = datetime.now(timezone.utc)
    bucket = db.storage.from_(BUCKET)
    for row in rows:
        if not isinstance(row, dict):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        cleanup_id, path, token = row.get("cleanup_id"), row.get("storage_path"), row.get("lease_token")
        requested_at = row.get("requested_at")
        if not all(isinstance(value, str) and value for value in (cleanup_id, path, token)):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        if isinstance(requested_at, str):
            try:
                stamp = datetime.fromisoformat(requested_at.replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    stamp = stamp.replace(tzinfo=timezone.utc)
                ages.append(max(0.0, (now - stamp).total_seconds() / 3600))
            except ValueError:
                pass
        try:
            _remove_and_confirm_absent(bucket, path)
        except Exception as error:
            try:
                db.rpc("release_time_capsule_media_storage_cleanup", {
                    "p_cleanup_id": cleanup_id, "p_lease_token": token,
                    "p_error_code": str(error)[:80] or "STORAGE_REMOVE_FAILED",
                }).execute()
            except Exception:
                # Lease expiry is the fallback recovery path.
                pass
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        try:
            done = db.rpc("complete_time_capsule_media_storage_cleanup", {
                "p_cleanup_id": cleanup_id, "p_storage_path": path, "p_lease_token": token,
            }).execute()
            if getattr(done, "error", None) or getattr(done, "data", None) is not True:
                raise RuntimeError("CLEANUP_LEASE_NOT_CONFIRMED")
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            # Object absence is idempotent; the expired lease permits safe retry.
            metrics["failed"] = int(metrics["failed"] or 0) + 1
    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
