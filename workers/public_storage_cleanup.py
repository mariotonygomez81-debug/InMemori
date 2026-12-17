"""Retryable cleanup of hidden objects in the public memorial bucket.

A DB reference is cleared only after Storage confirms removal. Failed rows remain
eligible on the next pass; logs and returned metrics never contain object paths,
memorial IDs, or owner identifiers.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

BUCKET = "memorial-public"


def cleanup_pending_public_storage(db: Any, limit: int = 100) -> dict[str, int | float | None]:
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")

    query = (
        db.table("media_items")
        .select("id,public_storage_path,created_at")
        .eq("public_visible", False)
        .not_.is_("public_storage_path", "null")
        .limit(limit)
    )
    rows = query.execute().data or []
    metrics: dict[str, int | float | None] = {
        "checked": len(rows), "removed": 0, "failed": 0,
        "oldest_pending_hours": None,
    }
    now = datetime.now(timezone.utc)
    ages: list[float] = []

    for row in rows:
        path = row.get("public_storage_path")
        row_id = row.get("id")
        if not isinstance(path, str) or not path or not isinstance(row_id, str):
            metrics["failed"] = int(metrics["failed"] or 0) + 1
            continue
        created_at = row.get("created_at")
        if isinstance(created_at, str):
            try:
                parsed = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                ages.append(max(0.0, (now - parsed).total_seconds() / 3600))
            except ValueError:
                pass
        try:
            removal = db.storage.from_(BUCKET).remove([path])
            if getattr(removal, "error", None):
                raise RuntimeError("STORAGE_REMOVE_FAILED")
            update = (
                db.table("media_items")
                .update({"public_storage_path": None})
                .eq("id", row_id)
                .eq("public_visible", False)
                .eq("public_storage_path", path)
                .execute()
            )
            if getattr(update, "error", None):
                raise RuntimeError("STORAGE_REFERENCE_CLEAR_FAILED")
            metrics["removed"] = int(metrics["removed"] or 0) + 1
        except Exception:
            # Keep the path reference: Storage removal and DB cleanup are safely retried.
            metrics["failed"] = int(metrics["failed"] or 0) + 1

    if ages:
        metrics["oldest_pending_hours"] = round(max(ages), 2)
    return metrics
