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
MAX_HISTORY_TRANSFERS = 100_000
HISTORY_DRAFT_BATCH_SIZE = 250
TRANSFER_STATUSES = {"preparing", "committed", "quarantined"}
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
        query = db.table("media_items").select("storage_path").in_("storage_path", batch).order("storage_path")
        rows = _read_all(query, limit=len(batch))
        for row in rows:
            path = row.get("storage_path")
            if not isinstance(path, str) or path not in batch:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_REFERENCE_INVALID")
            referenced.add(path)
    return referenced



def _read_transfer_history(db: Any, quarantined: list[dict[str, Any]]) -> list[dict[str, Any]]:
    draft_ids = sorted({row["draft_id"] for row in quarantined})
    history: list[dict[str, Any]] = []
    for start in range(0, len(draft_ids), HISTORY_DRAFT_BATCH_SIZE):
        batch = draft_ids[start:start + HISTORY_DRAFT_BATCH_SIZE]
        query = (
            db.table("preview_claim_transfers")
            .select("id,draft_id,memorial_id,claim_token,generation,status,source_photo_count,created_at,updated_at,committed_at")
            .in_("draft_id", batch)
            .order("draft_id")
            .order("generation")
            .order("id")
        )
        history.extend(_read_all(query, limit=MAX_HISTORY_TRANSFERS - len(history)))
        if len(history) > MAX_HISTORY_TRANSFERS:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_LIMIT_EXCEEDED")
    return history


def _analyze_generation_history(history: list[dict[str, Any]], quarantined: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    by_draft: dict[str, list[dict[str, Any]]] = {}
    seen_ids: set[str] = set()
    seen_memorials: set[str] = set()
    seen_generations: set[tuple[str, int]] = set()
    for row in history:
        transfer_id, draft_id = row.get("id"), row.get("draft_id")
        memorial_id, claim_token = row.get("memorial_id"), row.get("claim_token")
        generation, status = row.get("generation"), row.get("status")
        if (
            not isinstance(transfer_id, str) or not transfer_id
            or not isinstance(draft_id, str) or not draft_id
            or not isinstance(memorial_id, str) or not memorial_id
            or not isinstance(claim_token, str) or not claim_token
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 1
            or status not in TRANSFER_STATUSES
        ):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_INVALID")
        created_at = _timestamp(row.get("created_at"))
        updated_at = _timestamp(row.get("updated_at"))
        committed_at = row.get("committed_at")
        if updated_at < created_at:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_CHRONOLOGY_INVALID")
        if (status == "committed") != (committed_at is not None):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_STATE_INVALID")
        if committed_at is not None:
            committed_time = _timestamp(committed_at)
            if committed_time < created_at or committed_time > updated_at:
                raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_CHRONOLOGY_INVALID")
        key = (draft_id, generation)
        if transfer_id in seen_ids or memorial_id in seen_memorials or key in seen_generations:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_IDENTITY_CONFLICT")
        seen_ids.add(transfer_id)
        seen_memorials.add(memorial_id)
        seen_generations.add(key)
        by_draft.setdefault(draft_id, []).append(row)

    result: dict[str, dict[str, Any]] = {}
    for rows in by_draft.values():
        ordered = sorted(rows, key=lambda row: row["generation"])
        committed = [row for row in ordered if row["status"] == "committed"]
        for row in ordered:
            generation = row["generation"]
            older = [candidate for candidate in ordered if candidate["generation"] < generation]
            newer = [candidate for candidate in ordered if candidate["generation"] > generation]
            issues: list[str] = []
            if len(committed) > 1:
                issues.append("multiple_committed_generations")
            if row["status"] == "preparing" and newer:
                issues.append("superseded_preparing_generation")
            if row["status"] == "quarantined" and any(candidate["status"] == "committed" for candidate in older):
                issues.append("committed_before_quarantined_generation")
            result[row["id"]] = {
                "history_count": len(ordered),
                "older_generation_count": len(older),
                "newer_generation_count": len(newer),
                "latest_generation": ordered[-1]["generation"],
                "generation_position": "latest" if not newer else "historical",
                "generation_status_consistency": "incompatible" if issues else "consistent",
                "generation_status_issues": issues,
                "older_status_counts": {status: sum(candidate["status"] == status for candidate in older) for status in TRANSFER_STATUSES},
                "newer_status_counts": {status: sum(candidate["status"] == status for candidate in newer) for status in TRANSFER_STATUSES},
            }
    history_by_id = {row["id"]: row for row in history}
    for row in quarantined:
        historical = history_by_id.get(row["id"])
        if historical is None:
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_MISSING")
        if historical.get("claim_token") != row.get("claim_token"):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_HISTORY_FENCE_IDENTITY_INVALID")
    return result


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
        .select("id,draft_id,memorial_id,generation,status,claim_token,source_photo_count,created_at,updated_at")
        .eq("status", "quarantined")
        .order("id")
    )
    transfers = _read_all(transfer_query, limit=limit)
    draft_ids = sorted({row.get("draft_id") for row in transfers if isinstance(row.get("draft_id"), str)})
    current_drafts: list[dict[str, Any]] = []
    if draft_ids:
        draft_query = (
            db.table("preview_drafts")
            .select("id,claim_lease_generation,claim_lease_token,claim_lease_expires_at,claimed_at")
            .in_("id", draft_ids)
            .order("id")
        )
        current_drafts = _read_all(draft_query, limit=len(draft_ids))
    drafts_by_id: dict[str, dict[str, Any]] = {}
    for draft in current_drafts:
        draft_id = draft.get("id")
        generation = draft.get("claim_lease_generation")
        token = draft.get("claim_lease_token")
        expiry = draft.get("claim_lease_expires_at")
        claimed_at = draft.get("claimed_at")
        if (
            not isinstance(draft_id, str) or not draft_id or draft_id in drafts_by_id
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 0
            or (token is not None and (not isinstance(token, str) or not token))
        ):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_DRAFT_INVALID")
        if expiry is not None:
            _timestamp(expiry)
        if claimed_at is not None:
            _timestamp(claimed_at)
        drafts_by_id[draft_id] = draft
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
            or not isinstance(transfer.get("claim_token"), str) or not transfer["claim_token"]
            or transfer.get("status") != "quarantined"
        ):
            raise RuntimeError("PREVIEW_CLAIM_QUARANTINE_TRANSFER_INVALID")
        items_query = (
            db.table("preview_claim_transfer_items")
            .select("transfer_id,photo_id,source_storage_path,destination_storage_path,mime_type,byte_size,sort_order,status")
            .eq("transfer_id", transfer_id)
            .order("sort_order")
            .order("photo_id")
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
    history = _read_transfer_history(db, transfers)
    generation_analysis = _analyze_generation_history(history, transfers)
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
        "transfer_history": sorted(json.dumps(row, sort_keys=True, separators=(",", ":")) for row in history),
        "current_drafts": sorted(json.dumps(row, sort_keys=True, separators=(",", ":")) for row in current_drafts),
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
        draft = drafts_by_id.get(transfer["draft_id"])
        draft_state = "draft_missing"
        draft_generation = None
        if draft is not None:
            draft_generation = draft["claim_lease_generation"]
            lease_token = draft.get("claim_lease_token")
            lease_expiry_raw = draft.get("claim_lease_expires_at")
            lease_expiry = _timestamp(lease_expiry_raw) if lease_expiry_raw is not None else None
            if draft.get("claimed_at") is not None:
                draft_state = "draft_claimed"
            elif draft_generation > transfer["generation"]:
                draft_state = "superseded_generation"
            elif draft_generation < transfer["generation"]:
                draft_state = "draft_generation_behind"
            elif lease_token is None and lease_expiry is None:
                draft_state = "lease_released"
            elif lease_token != transfer.get("claim_token"):
                draft_state = "lease_token_mismatch"
            elif lease_expiry is None:
                draft_state = "lease_expiry_missing"
            elif lease_expiry <= observed_at:
                draft_state = "lease_expired"
            else:
                draft_state = "lease_still_active"
        item_report = []
        for item in items:
            path = item["destination_storage_path"]
            is_referenced = path in referenced_paths
            if is_referenced:
                disposition = "preserve_referenced"
            elif len(items) != expected:
                disposition = "manual_review_incomplete_snapshot"
            elif item["status"] in {"uploading", "ambiguous"}:
                disposition = "manual_review_upload_may_be_inflight"
            elif generation_analysis[transfer["id"]]["generation_status_consistency"] == "incompatible":
                disposition = "manual_review_generation_history_conflict"
            elif draft_state == "draft_missing":
                disposition = "manual_review_draft_missing"
            elif draft_state in {"superseded_generation", "draft_generation_behind"} or generation_analysis[transfer["id"]]["generation_position"] == "historical":
                disposition = "manual_review_old_generation"
            else:
                disposition = "manual_review_unreferenced_no_storage_proof"
            item_report.append({
                "sort_order": item["sort_order"],
                "item_status": item["status"], "sql_referenced": is_referenced,
                "disposition": disposition,
            })
        report["transfers"].append({
            "transfer_id": transfer["id"], "generation": transfer["generation"],
            "draft_state": draft_state, "draft_generation": draft_generation,
            "items": item_report,
            "created_at": _timestamp(transfer.get("created_at")).isoformat(),
            "updated_at": updated_at.isoformat(), "age_hours": round(age_seconds / 3600, 3),
            "expected_item_count": expected, "observed_item_count": len(items),
            "snapshot_complete": len(items) == expected,
            "snapshot_consistency": "complete" if len(items) == expected else "incomplete",
            "item_identity_check": "passed", "generation_identity_check": "passed",
            **generation_analysis[transfer["id"]],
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


STALE_PREPARING_LEASE_SECONDS = 15 * 60
STALE_PREPARING_DRAFT_BATCH_SIZE = 250


def _inventory_stale_preparing_preview_claim_transfers_once(
    db: Any, *, now: datetime, limit: int, stale_after_seconds: int
) -> dict[str, Any]:
    """Inspect stale preparing rows and their draft lease metadata; never mutate."""
    if not 1 <= limit <= MAX_TRANSFERS:
        raise ValueError("limit must be between 1 and 10000")
    if isinstance(stale_after_seconds, bool) or stale_after_seconds < 1:
        raise ValueError("stale_after_seconds must be positive")
    observed_at = now.astimezone(timezone.utc)
    query = (
        db.table("preview_claim_transfers")
        .select("id,draft_id,claim_token,generation,status,source_photo_count,updated_at")
        .eq("status", "preparing")
        .order("draft_id")
        .order("generation")
        .order("id")
    )
    candidates = _read_all(query, limit=limit)
    stale: list[dict[str, Any]] = []
    for row in candidates:
        transfer_id, draft_id = row.get("id"), row.get("draft_id")
        generation, token = row.get("generation"), row.get("claim_token")
        if (
            not isinstance(transfer_id, str) or not transfer_id
            or not isinstance(draft_id, str) or not draft_id
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 1
            or not isinstance(token, str) or not token
            or row.get("status") != "preparing"
        ):
            raise RuntimeError("PREVIEW_CLAIM_STALE_TRANSFER_INVALID")
        updated_at = _timestamp(row.get("updated_at"))
        age_seconds = max(0.0, (observed_at - updated_at).total_seconds())
        if age_seconds >= stale_after_seconds:
            stale.append(row)

    draft_ids = sorted({row["draft_id"] for row in stale})
    drafts: list[dict[str, Any]] = []
    for start in range(0, len(draft_ids), STALE_PREPARING_DRAFT_BATCH_SIZE):
        batch = draft_ids[start:start + STALE_PREPARING_DRAFT_BATCH_SIZE]
        draft_query = (
            db.table("preview_drafts")
            .select("id,claim_lease_token,claim_lease_generation,claim_lease_expires_at,claimed_at")
            .in_("id", batch)
            .order("id")
        )
        drafts.extend(_read_all(draft_query, limit=len(batch)))
    by_id: dict[str, dict[str, Any]] = {}
    for draft in drafts:
        draft_id = draft.get("id")
        generation = draft.get("claim_lease_generation")
        if (
            not isinstance(draft_id, str) or not draft_id
            or isinstance(generation, bool) or not isinstance(generation, int) or generation < 0
            or draft_id in by_id
        ):
            raise RuntimeError("PREVIEW_CLAIM_STALE_DRAFT_INVALID")
        token = draft.get("claim_lease_token")
        expiry = draft.get("claim_lease_expires_at")
        if token is not None and (not isinstance(token, str) or not token):
            raise RuntimeError("PREVIEW_CLAIM_STALE_DRAFT_INVALID")
        if expiry is not None:
            _timestamp(expiry)
        claimed_at = draft.get("claimed_at")
        if claimed_at is not None:
            _timestamp(claimed_at)
        by_id[draft_id] = draft

    transfer_items: dict[str, list[dict[str, Any]]] = {}
    all_paths: list[str] = []
    for row in stale:
        expected = row.get("source_photo_count")
        if isinstance(expected, bool) or not isinstance(expected, int) or not 0 <= expected <= 3:
            raise RuntimeError("PREVIEW_CLAIM_STALE_TRANSFER_INVALID")
        items_query = (
            db.table("preview_claim_transfer_items")
            .select("transfer_id,photo_id,source_storage_path,destination_storage_path,mime_type,byte_size,sort_order,status")
            .eq("transfer_id", row["id"])
            .order("sort_order")
            .order("photo_id")
        )
        items = _read_all(items_query, limit=3)
        if len(items) > 3:
            raise RuntimeError("PREVIEW_CLAIM_STALE_ITEM_LIMIT_EXCEEDED")
        seen_photos: set[str] = set()
        seen_orders: set[int] = set()
        for item in items:
            photo_id, path = item.get("photo_id"), item.get("destination_storage_path")
            status = item.get("status")
            order = item.get("sort_order")
            if (
                item.get("transfer_id") != row["id"]
                or not isinstance(photo_id, str) or not photo_id or photo_id in seen_photos
                or not isinstance(item.get("source_storage_path"), str) or not item["source_storage_path"]
                or not isinstance(path, str) or not path
                or status not in ITEM_STATUSES
                or item.get("mime_type") not in {"image/jpeg", "image/png", "image/webp"}
                or isinstance(item.get("byte_size"), bool) or not isinstance(item.get("byte_size"), int)
                or not 1 <= item["byte_size"] <= 5_242_880
                or isinstance(order, bool) or not isinstance(order, int) or not 0 <= order <= 2
                or order in seen_orders
            ):
                raise RuntimeError("PREVIEW_CLAIM_STALE_ITEM_INVALID")
            seen_photos.add(photo_id)
            seen_orders.add(order)
            all_paths.append(path)
        transfer_items[row["id"]] = items
    if len(all_paths) > MAX_ITEMS or len(set(all_paths)) != len(all_paths):
        raise RuntimeError("PREVIEW_CLAIM_STALE_DESTINATION_CONFLICT")
    referenced_paths = _read_referenced_destinations(db, all_paths)
    history = _read_transfer_history(db, stale)
    generation_analysis = _analyze_generation_history(history, stale)

    report_rows: list[dict[str, Any]] = []
    fingerprint_transfers: list[str] = []
    fingerprint_drafts: list[str] = []
    for row in stale:
        draft = by_id.get(row["draft_id"])
        updated_at = _timestamp(row["updated_at"])
        age_seconds = max(0.0, (observed_at - updated_at).total_seconds())
        state = "draft_missing"
        draft_generation = None
        lease_expiry = None
        if draft is not None:
            draft_generation = draft["claim_lease_generation"]
            lease_token = draft.get("claim_lease_token")
            lease_expiry_raw = draft.get("claim_lease_expires_at")
            lease_expiry = _timestamp(lease_expiry_raw) if lease_expiry_raw is not None else None
            if draft.get("claimed_at") is not None:
                state = "draft_claimed"
            elif draft_generation > row["generation"]:
                state = "superseded_generation"
            elif draft_generation < row["generation"]:
                state = "draft_generation_behind"
            elif lease_token is None and lease_expiry is None:
                state = "lease_released"
            elif lease_token != row["claim_token"]:
                state = "lease_token_mismatch"
            elif lease_expiry is None:
                state = "lease_expiry_missing"
            elif lease_expiry <= observed_at:
                state = "lease_expired"
            else:
                state = "lease_still_active"
            fingerprint_drafts.append(json.dumps({
                "id": draft["id"], "generation": draft_generation,
                "lease_token": lease_token, "lease_expires_at": lease_expiry_raw,
                "claimed_at": claimed_at,
            }, sort_keys=True, separators=(",", ":")))
        fingerprint_transfers.append(json.dumps(row, sort_keys=True, separators=(",", ":")))
        items = transfer_items[row["id"]]
        fingerprint_items = [
            json.dumps(item, sort_keys=True, separators=(",", ":")) for item in items
        ]
        destination_report = []
        for item in items:
            is_referenced = item["destination_storage_path"] in referenced_paths
            if is_referenced:
                disposition = "preserve_referenced"
            elif item["status"] in {"uploading", "ambiguous"}:
                disposition = "manual_review_upload_may_be_inflight"
            elif len(items) != row["source_photo_count"]:
                disposition = "manual_review_incomplete_snapshot"
            elif state == "draft_missing":
                disposition = "manual_review_draft_missing"
            elif (
                generation_analysis[row["id"]]["generation_status_consistency"] == "incompatible"
                or generation_analysis[row["id"]]["generation_position"] == "historical"
            ):
                disposition = "manual_review_generation_history_conflict"
            elif state in {"superseded_generation", "draft_generation_behind"}:
                disposition = "manual_review_old_generation"
            else:
                disposition = "manual_review_unreferenced_no_storage_proof"
            destination_report.append({
                "sort_order": item["sort_order"], "item_status": item["status"],
                "sql_referenced": is_referenced, "disposition": disposition,
            })
        report_rows.append({
            "transfer_id": row["id"], "draft_id": row["draft_id"],
            "expected_item_count": row["source_photo_count"],
            "observed_item_count": len(items),
            "snapshot_complete": len(items) == row["source_photo_count"],
            "items": destination_report,
            "generation": row["generation"], "updated_at": updated_at.isoformat(),
            "age_minutes": round(age_seconds / 60, 2),
            "draft_generation": draft_generation, "lease_expires_at": lease_expiry.isoformat() if lease_expiry else None,
            "lease_state": state,
            **generation_analysis[row["id"]],
            "recommended_disposition": (
                "wait_for_lease_expiry" if state == "lease_still_active"
                else "manual_review_before_recovery"
            ),
            "recovery_performed": False, "review_only": True,
        })
    fingerprint = {
        "transfers": sorted(fingerprint_transfers),
        "draft_leases": sorted(fingerprint_drafts),
        "items": sorted(
            json.dumps(
                {"transfer_id": transfer_id, "item": item},
                sort_keys=True, separators=(",", ":"),
            )
            for transfer_id, items in transfer_items.items() for item in items
        ),
        "referenced_paths": sorted(referenced_paths),
        "transfer_history": sorted(
            json.dumps(row, sort_keys=True, separators=(",", ":")) for row in history
        ),
    }
    return {
        "mode": "read_only", "state_mutation_performed": False,
        "storage_inspection_performed": False, "recovery_performed": False,
        "observed_at": observed_at.isoformat(), "stale_after_seconds": stale_after_seconds,
        "stale_preparing_count": len(report_rows), "transfers": report_rows,
        "snapshot_fingerprint": hashlib.sha256(
            json.dumps(fingerprint, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest(),
    }


def inventory_stale_preparing_preview_claim_transfers(
    db: Any, *, now: datetime | None = None, limit: int = MAX_TRANSFERS,
    stale_after_seconds: int = STALE_PREPARING_LEASE_SECONDS,
) -> dict[str, Any]:
    """Read-only two-pass inventory of preparing transfers past the lease window.

    A report is diagnostic only. It does not quarantine, renew, release, or
    otherwise recover a transfer; runtime recovery requires a separately
    authorized, fenced operation.
    """
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    if isinstance(stale_after_seconds, bool) or stale_after_seconds < 1:
        raise ValueError("stale_after_seconds must be positive")
    first = _inventory_stale_preparing_preview_claim_transfers_once(
        db, now=observed_at, limit=limit, stale_after_seconds=stale_after_seconds
    )
    second = _inventory_stale_preparing_preview_claim_transfers_once(
        db, now=observed_at, limit=limit, stale_after_seconds=stale_after_seconds
    )
    if first["snapshot_fingerprint"] != second["snapshot_fingerprint"]:
        raise RuntimeError("PREVIEW_CLAIM_STALE_TRANSFER_CONCURRENT_CHANGE")
    first.pop("snapshot_fingerprint", None)
    first["consistency_check"] = "two_matching_reads"
    first["read_passes"] = 2
    return first
