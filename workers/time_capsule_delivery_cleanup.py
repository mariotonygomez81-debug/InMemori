"""Leased removal and reconciliation of expired private time-capsule attachments."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any

BUCKET = "time-capsule-private"
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_PATH = re.compile(rf"^{_UUID}/{_UUID}/{_UUID}$")


class StorageRemovalFailure(RuntimeError):
    pass


def _remove_and_confirm_absent(bucket: Any, path: str) -> None:
    """Delete one exact private object and verify absence before DB acknowledgement."""
    parsed = PurePosixPath(path)
    if not _PATH.fullmatch(path) or parsed.is_absolute() or ".." in parsed.parts:
        raise StorageRemovalFailure("STORAGE_PATH_INVALID")
    folder, filename = str(parsed.parent), parsed.name
    try:
        bucket.remove([path])
    except Exception:
        # A lost response may follow a successful delete; reconcile by exact listing.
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


def _release(db: Any, cleanup_id: str, token: str, code: str) -> None:
    try:
        db.rpc("release_expired_time_capsule_attachment_cleanup", {
            "p_cleanup_id": cleanup_id, "p_lease_token": token, "p_error_code": code,
        }).execute()
    except Exception:
        # Lease expiry is the final recovery path if release cannot be persisted.
        pass


def cleanup_expired_time_capsule_attachments(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    """Claim expired attachment tombstones, remove Storage objects and token-fence completion."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")
    claim = db.rpc("claim_expired_time_capsule_attachment_cleanup", {"p_limit": limit}).execute()
    if getattr(claim, "error", None):
        raise RuntimeError("TIME_CAPSULE_CLEANUP_CLAIM_FAILED")
    rows = getattr(claim, "data", None)
    if not isinstance(rows, list):
        raise RuntimeError("TIME_CAPSULE_CLEANUP_CLAIM_INVALID")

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
        cleanup_id, purchase_id = row.get("cleanup_id"), row.get("purchase_id")
        path, token = row.get("storage_path"), row.get("lease_token")
        if not all(isinstance(value, str) and value for value in (cleanup_id, path, token)):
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
        if not isinstance(purchase_id, str) or not _PATH.fullmatch(path):
            _release(db, cleanup_id, token, "STORAGE_PATH_INVALID")
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        try:
            _remove_and_confirm_absent(bucket, path)
        except StorageRemovalFailure as error:
            code = "STORAGE_PATH_INVALID" if str(error) == "STORAGE_PATH_INVALID" else "STORAGE_REMOVE_FAILED"
            _release(db, cleanup_id, token, code)
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        except Exception:
            _release(db, cleanup_id, token, "STORAGE_EXCEPTION")
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue

        try:
            completed = db.rpc("complete_expired_time_capsule_attachment_cleanup", {
                "p_cleanup_id": cleanup_id, "p_purchase_id": purchase_id,
                "p_storage_path": path, "p_lease_token": token,
            }).execute()
            if getattr(completed, "error", None) or getattr(completed, "data", None) is not True:
                _release(db, cleanup_id, token, "COMPLETION_UNCONFIRMED")
                metrics["failed"] = int(metrics["failed"] or 0) + 1
                continue
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            _release(db, cleanup_id, token, "COMPLETION_UNCONFIRMED")
            metrics["failed"] = int(metrics["failed"] or 0) + 1

    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
