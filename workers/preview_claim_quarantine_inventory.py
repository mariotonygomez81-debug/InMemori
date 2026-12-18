"""Read-only reconciliation of durable preview-claim transfers in quarantine.

The report compares journal destinations with SQL media references only.
It never contacts Storage, changes journal state, or infers deletion safety.
"""
from __future__ import annotations
from datetime import datetime, timezone
from typing import Any
import hashlib
import json

PAGE_SIZE = 500
REFERENCE_BATCH_SIZE = 500
MAX_TRANSFERS = 10_000
MAX_ITEMS = MAX_TRANSFERS * 3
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


def _read_referenced_destinations(db: Any, paths: list[str]) -> set[str]:
    referenced: set[str] = set()
    for start in range(0, len(paths), REFERENCE_BATCH_SIZE):
        batch = paths[start:start + REFERENCE_BATCH_SIZE]
        query = db.table("media_items").select("storage_path").in_("storage_path", batch)
        rows = _read_all(query, limit=len(batch))
        for row in rows:
            path = row.get("storage_path")
            if not isinstance(path, str) or path not in batch:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_REFERENCE_INVALID")
            referenced.add(path)
    return referenced


def _inventory_quarantined_preview_claim_transfers_once(
    db: Any, *, now: datetime | None = None, limit: int = MAX_TRANSFERS
) -> dict[str, Any]:
    """Reconcile quarantined journal destinations against SQL references, read-only."""
    if not 1 <= limit <= MAX_TRANSFERS:
        raise ValueError("limit must be between 1 and 10000")
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    observed_at = observed_at.astimezone(timezone.utc)
    transfer_query = (
        db.table("preview_claim_transfers")
        .select("id,draft_id,memorial_id,generation,status,source_photo_count,created_at,updated_at")
        .eq("status", "quarantined")
    )
    transfers = _read_all(transfer_query, limit=limit)
    report: dict[str, Any] = {
        "mode": "read_only", "deletion_performed": False,
        "storage_inspection_performed": False, "state_mutation_performed": False,
        "observed_at": observed_at.isoformat(), "transfer_count": len(transfers),
        "ambiguous_item_count": 0, "referenced_item_count": 0,
        "unreferenced_item_count": 0, "transfers": [],
    }
    transfer_items: list[tuple[dict[str, Any], list[dict[str, Any]]]] = []
    all_paths: list[str] = []
    for transfer in transfers:
        transfer_id, generation = transfer.get("id"), transfer.get("generation")
        expected = transfer.get("source_photo_count")
        if (
            not isinstance(transfer_id, str) or not transfer_id
            or not isinstance(transfer.get("draft_id"), str) or not transfer["draft_id"]
            or not isinstance(transfer.get("memorial_id"), str) or not transfer["memorial_id"]
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 1
            or isinstance(expected, bool) or not isinstance(expected, int) or not 0 <= expected <= 3
            or transfer.get("status") != "quarantined"
        ):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TRANSFER_INVALID")
        items_query = (
            db.table("preview_claim_transfer_items")
            .select("transfer_id,photo_id,source_storage_path,destination_storage_path,mime_type,byte_size,sort_order,status")
            .eq("transfer_id", transfer_id)
        )
        items = _read_all(items_query, limit=3)
        if len(items) > 3:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_ITEM_LIMIT_EXCEEDED")
        photo_ids: set[str] = set()
        sort_orders: set[int] = set()
        for item in items:
            status, path = item.get("status"), item.get("destination_storage_path")
            photo_id = item.get("photo_id")
            if status not in ITEM_STATUSES:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_ITEM_INVALID")
            if (
                item.get("transfer_id") != transfer_id
                or not isinstance(photo_id, str) or not photo_id or photo_id in photo_ids
                or not isinstance(item.get("source_storage_path"), str) or not item["source_storage_path"]
                or item.get("mime_type") not in {"image/jpeg", "image/png", "image/webp"}
                or isinstance(item.get("byte_size"), bool) or not isinstance(item.get("byte_size"), int)
                or not 1 <= item["byte_size"] <= 5_242_880
                or isinstance(item.get("sort_order"), bool) or not isinstance(item.get("sort_order"), int)
                or not 0 <= item["sort_order"] <= 2 or item["sort_order"] in sort_orders
            ):
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_ITEM_IDENTITY_INVALID")
            photo_ids.add(photo_id)
            sort_orders.add(item["sort_order"])
            if not isinstance(path, str) or not path:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_DESTINATION_INVALID")
            all_paths.append(path)
        transfer_items.append((transfer, items))
    transfer_ids = [transfer["id"] for transfer in transfers]
    generation_keys = [(transfer["draft_id"], transfer["generation"]) for transfer in transfers]
    if len(set(transfer_ids)) != len(transfer_ids) or len(set(generation_keys)) != len(generation_keys):
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_GENERATION_CONFLICT")
    if len(all_paths) > MAX_ITEMS or len(set(all_paths)) != len(all_paths):
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_DESTINATION_CONFLICT")
    referenced_paths = _read_referenced_destinations(db, all_paths)
    snapshot_material = {
        "transfers": sorted(
            json.dumps(row, sort_keys=True, separators=(",", ":")) for row in transfers
        ),
        "items": sorted(
            json.dumps(
                {"transfer_id": transfer["id"], "item": item},
                sort_keys=True, separators=(",", ":"),
            )
            for transfer, items in transfer_items for item in items
        ),
        "referenced_paths": sorted(referenced_paths),
    }
    report["snapshot_fingerprint"] = hashlib.sha256(
        json.dumps(snapshot_material, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    for transfer, items in transfer_items:
        counts = {status: 0 for status in ITEM_STATUSES}
        referenced = 0
        for item in items:
            counts[item["status"]] += 1
            if item["destination_storage_path"] in referenced_paths:
                referenced += 1
        unreferenced = len(items) - referenced
        updated_at = _timestamp(transfer.get("updated_at"))
        age_seconds = max(0.0, (observed_at - updated_at).total_seconds())
        ambiguous = counts["ambiguous"] + counts["uploading"]
        report["ambiguous_item_count"] += ambiguous
        report["referenced_item_count"] += referenced
        report["unreferenced_item_count"] += unreferenced
        expected = transfer["source_photo_count"]
        report["transfers"].append({
            "transfer_id": transfer["id"], "generation": transfer["generation"],
            "created_at": _timestamp(transfer.get("created_at")).isoformat(),
            "updated_at": updated_at.isoformat(), "age_hours": round(age_seconds / 3600, 3),
            "expected_item_count": expected, "observed_item_count": len(items),
            "snapshot_complete": len(items) == expected,
            "snapshot_consistency": "complete" if len(items) == expected else "incomplete",
            "item_identity_check": "passed", "generation_identity_check": "passed",
            "item_counts": counts, "ambiguous_or_inflight_count": ambiguous,
            "referenced_item_count": referenced, "unreferenced_item_count": unreferenced,
            "reference_check_complete": len(items) == expected,
            "unreferenced_action": "manual_review_only",
            "review_only": True,
        })
    return report



def inventory_quarantined_preview_claim_transfers(
    db: Any, *, now: datetime | None = None, limit: int = MAX_TRANSFERS
) -> dict[str, Any]:
    """Return a read-only report only when two complete SQL reads agree.

    This detects many mid-read changes but is not a transaction or a guarantee
    that the database remains unchanged after the second pass.
    """
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    first = _inventory_quarantined_preview_claim_transfers_once(
        db, now=observed_at, limit=limit
    )
    second = _inventory_quarantined_preview_claim_transfers_once(
        db, now=observed_at, limit=limit
    )
    if first["snapshot_fingerprint"] != second["snapshot_fingerprint"]:
        raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_CONCURRENT_CHANGE")
    first.pop("snapshot_fingerprint", None)
    first["consistency_check"] = "two_matching_reads"
    first["read_passes"] = 2
    return first
