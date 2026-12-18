"""Read-only inventory of durable preview-claim transfers in quarantine.

This module inspects PostgreSQL journal metadata only. It never contacts Storage,
changes a transfer/item/lease, or infers that an object is safe to delete.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

PAGE_SIZE = 500
MAX_TRANSFERS = 10_000
ITEM_STATUSES = {"reserved", "uploading", "uploaded", "ambiguous"}


def _read_page(query: Any, *, offset: int) -> list[dict[str, Any]]:
    result = query.range(offset, offset + PAGE_SIZE - 1).execute()
    if getattr(result, "error", None):
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_READ_FAILED")
    rows = getattr(result, "data", None)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_DATA_INVALID")
    return rows


def _read_all(query: Any, *, limit: int) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        page = _read_page(query, offset=offset)
        rows.extend(page)
        if len(rows) > limit:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_LIMIT_EXCEEDED")
        if len(page) < PAGE_SIZE:
            return rows
        offset += PAGE_SIZE


def _timestamp(value: Any) -> datetime:
    if not isinstance(value, str) or not value:
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TIMESTAMP_INVALID")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TIMESTAMP_INVALID") from exc
    if parsed.tzinfo is None:
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TIMESTAMP_INVALID")
    return parsed.astimezone(timezone.utc)


def inventory_quarantined_preview_claim_transfers(
    db: Any, *, now: datetime | None = None, limit: int = MAX_TRANSFERS
) -> dict[str, Any]:
    """Summarize quarantined transfer journals without touching Storage or writing state."""
    if not 1 <= limit <= MAX_TRANSFERS:
        raise ValueError("limit must be between 1 and 10000")
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    observed_at = observed_at.astimezone(timezone.utc)

    transfer_query = (
        db.table("preview_claim_transfers")
        .select("id,generation,status,source_photo_count,created_at,updated_at")
        .eq("status", "quarantined")
    )
    transfers = _read_all(transfer_query, limit=limit)
    report: dict[str, Any] = {
        "mode": "read_only",
        "deletion_performed": False,
        "storage_inspection_performed": False,
        "state_mutation_performed": False,
        "observed_at": observed_at.isoformat(),
        "transfer_count": len(transfers),
        "ambiguous_item_count": 0,
        "transfers": [],
    }

    for transfer in transfers:
        transfer_id = transfer.get("id")
        generation = transfer.get("generation")
        expected = transfer.get("source_photo_count")
        if (
            not isinstance(transfer_id, str) or not transfer_id
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 1
            or isinstance(expected, bool) or not isinstance(expected, int) or expected < 0
            or transfer.get("status") != "quarantined"
        ):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TRANSFER_INVALID")

        items_query = (
            db.table("preview_claim_transfer_items")
            .select("status")
            .eq("transfer_id", transfer_id)
        )
        items = _read_all(items_query, limit=MAX_TRANSFERS * 100)
        counts = {status: 0 for status in ITEM_STATUSES}
        for item in items:
            status = item.get("status")
            if status not in ITEM_STATUSES:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_ITEM_INVALID")
            counts[status] += 1

        updated_at = _timestamp(transfer.get("updated_at"))
        age_seconds = max(0.0, (observed_at - updated_at).total_seconds())
        ambiguous = counts["ambiguous"] + counts["uploading"]
        report["ambiguous_item_count"] += ambiguous
        report["transfers"].append({
            "transfer_id": transfer_id,
            "generation": generation,
            "created_at": _timestamp(transfer.get("created_at")).isoformat(),
            "updated_at": updated_at.isoformat(),
            "age_hours": round(age_seconds / 3600, 3),
            "expected_item_count": expected,
            "observed_item_count": len(items),
            "snapshot_complete": len(items) == expected,
            "item_counts": counts,
            "ambiguous_or_inflight_count": ambiguous,
            "review_only": True,
        })

    return report
