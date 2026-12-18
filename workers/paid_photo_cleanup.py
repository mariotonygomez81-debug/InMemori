"""Leased, idempotent cleanup of private paid-gallery photo objects."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

BUCKET = "memorial-uploads"


class StorageRemovalFailure(RuntimeError):
    pass


def cleanup_paid_photo_storage(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    """Claim DB rows, remove private objects, then atomically delete metadata and queue row."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")

    claimed = db.rpc("claim_paid_photo_storage_cleanup", {"p_limit": limit}).execute()
    if getattr(claimed, "error", None):
        raise RuntimeError("PAID_PHOTO_CLEANUP_CLAIM_FAILED")
    rows = claimed.data
    if not isinstance(rows, list):
        raise RuntimeError("PAID_PHOTO_CLEANUP_CLAIM_INVALID")
    metrics: dict[str, int | float | None] = {
        "checked": len(rows), "removed": 0, "failed": 0, "oldest_pending_hours": None,
    }
    now = datetime.now(timezone.utc)
    ages: list[float] = []

    for row in rows:
        if not isinstance(row, dict):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        media_id = row.get("media_id")
        path = row.get("storage_path")
        token = row.get("lease_token")
        requested_at = row.get("requested_at")
        if not all(isinstance(value, str) and value for value in (media_id, path, token)):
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
            removal = db.storage.from_(BUCKET).remove([path])
            if getattr(removal, "error", None) or not isinstance(getattr(removal, "data", None), list):
                raise StorageRemovalFailure("STORAGE_REMOVE_UNCONFIRMED")
        except Exception as storage_error:
            try:
                db.rpc("release_paid_photo_storage_cleanup", {
                    "p_media_id": media_id,
                    "p_lease_token": token,
                    "p_error_code": "STORAGE_REMOVE_FAILED" if isinstance(storage_error, StorageRemovalFailure) else "STORAGE_EXCEPTION",
                }).execute()
            except Exception:
                # Lease expiry is the fallback if release itself cannot be persisted.
                pass
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue

        try:
            completed = db.rpc("complete_paid_photo_storage_cleanup", {
                "p_media_id": media_id,
                "p_storage_path": path,
                "p_lease_token": token,
            }).execute()
            if getattr(completed, "error", None) or completed.data is not True:
                raise RuntimeError("PAID_PHOTO_CLEANUP_LEASE_NOT_CONFIRMED")
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            # Storage may already be empty. Keep the metadata/queue row and lease;
            # expiry permits a safe repeated remove followed by token-fenced completion.
            metrics["failed"] = int(metrics["failed"] or 0) + 1

    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
