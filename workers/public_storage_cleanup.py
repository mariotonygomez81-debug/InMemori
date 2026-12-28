"""Leased, retryable cleanup of hidden objects in the public memorial bucket."""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

BUCKET = "memorial-public"


class StorageRemovalFailure(RuntimeError):
    pass


def _remove_and_confirm_absent(bucket: Any, path: str) -> None:
    """Remove one staged public object and confirm exact-name absence before DB completion."""
    parsed = PurePosixPath(path)
    if (not path or parsed.is_absolute() or ".." in parsed.parts or len(parsed.parts) < 2
            or parsed.as_posix() != path or not parsed.name):
        raise StorageRemovalFailure("STORAGE_PATH_INVALID")
    folder, filename = str(parsed.parent), parsed.name
    try:
        bucket.remove([path])
    except Exception:
        # A provider timeout may occur after the object was actually removed.
        # Reconcile using the exact object name before deciding whether to retry.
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


def cleanup_pending_public_storage(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    """Claim a bounded batch in PostgreSQL, remove objects, then acknowledge by lease token.

    No direct-table fallback is permitted: if migration 024 is absent, the RPC fails
    closed and no public object is deleted.
    """
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")

    claim = db.rpc("claim_pending_public_storage_cleanup", {"p_limit": limit}).execute()
    if getattr(claim, "error", None):
        raise RuntimeError("PUBLIC_STORAGE_CLEANUP_CLAIM_FAILED")
    rows = claim.data
    if not isinstance(rows, list):
        raise RuntimeError("PUBLIC_STORAGE_CLEANUP_CLAIM_INVALID")
    metrics: dict[str, int | float | None] = {
        "checked": len(rows), "removed": 0, "failed": 0,
        "oldest_pending_hours": None,
    }
    now = datetime.now(timezone.utc)
    ages: list[float] = []

    for row in rows:
        if not isinstance(row, dict):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        media_id = row.get("media_id")
        path = row.get("storage_path")
        lease_token = row.get("lease_token")
        requested_at = row.get("requested_at")
        if not all(isinstance(value, str) and value for value in (media_id, path, lease_token)):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        if isinstance(requested_at, str):
            try:
                parsed = datetime.fromisoformat(requested_at.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                ages.append(max(0.0, (now - parsed).total_seconds() / 3600))
            except ValueError:
                pass

        try:
            _remove_and_confirm_absent(db.storage.from_(BUCKET), path)
        except Exception:
            try:
                db.rpc("release_public_storage_cleanup", {
                    "p_media_id": media_id, "p_lease_token": lease_token,
                }).execute()
            except Exception:
                # Lease expiry provides recovery if the release itself cannot be persisted.
                pass
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue

        try:
            completed = db.rpc("complete_public_storage_cleanup", {
                "p_media_id": media_id,
                "p_storage_path": path,
                "p_lease_token": lease_token,
            }).execute()
            if getattr(completed, "error", None) or completed.data is not True:
                raise RuntimeError("STORAGE_CLEANUP_LEASE_NOT_CONFIRMED")
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            # Storage may already be empty. Keep the DB reference/lease; expiry reclaims it
            # and repeating remove is idempotent. Publication remains blocked meanwhile.
            metrics["failed"] = int(metrics["failed"] or 0) + 1

    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
