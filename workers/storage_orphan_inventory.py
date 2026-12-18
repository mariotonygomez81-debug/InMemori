"""Read-only, bucket-scoped inventory of Storage objects lacking DB references."""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from typing import Any

BUCKET_REFERENCES = {
    "memorial-uploads": (("media_items", "storage_path"),),
    "memorial-public": (("media_items", "public_storage_path"),),
    "memorial-preview-temp": (("preview_draft_photos", "storage_path"),),
}
PAGE_SIZE = 500
MAX_OBJECTS_PER_BUCKET = 100_000
MAX_DEPTH = 20
MIN_ORPHAN_AGE = timedelta(hours=24)


def _parse_timestamp(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)


def _read_references(db: Any, table: str, column: str) -> set[str]:
    refs: set[str] = set()
    offset = 0
    while True:
        result = db.table(table).select(column).range(offset, offset + PAGE_SIZE - 1).execute()
        if getattr(result, "error", None):
            raise RuntimeError("STORAGE_INVENTORY_METADATA_READ_FAILED")
        rows = result.data
        if not isinstance(rows, list):
            raise RuntimeError("STORAGE_INVENTORY_METADATA_INVALID")
        for row in rows:
            if not isinstance(row, dict) or column not in row:
                raise RuntimeError("STORAGE_INVENTORY_METADATA_INVALID")
            path = row[column]
            if path is None:
                continue
            if not isinstance(path, str) or not path:
                raise RuntimeError("STORAGE_INVENTORY_METADATA_INVALID")
            refs.add(path)
        if len(rows) < PAGE_SIZE:
            return refs
        offset += PAGE_SIZE


def _walk_bucket(storage: Any, bucket: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    pending = [""]
    while pending:
        prefix = pending.pop()
        offset = 0
        while True:
            result = storage.from_(bucket).list(prefix, {"limit": PAGE_SIZE, "offset": offset})
            if getattr(result, "error", None):
                raise RuntimeError("STORAGE_INVENTORY_LIST_FAILED")
            rows = result.data
            if not isinstance(rows, list):
                raise RuntimeError("STORAGE_INVENTORY_LIST_INVALID")
            for row in rows:
                if not isinstance(row, dict):
                    raise RuntimeError("STORAGE_INVENTORY_INVALID_ENTRY")
                name = row.get("name")
                if not isinstance(name, str) or not name or "/" in name or name in (".", ".."):
                    raise RuntimeError("STORAGE_INVENTORY_INVALID_ENTRY")
                path = prefix + "/" + name if prefix else name
                if row.get("id") is None:
                    if prefix.count("/") + 1 >= MAX_DEPTH:
                        raise RuntimeError("STORAGE_INVENTORY_DEPTH_LIMIT")
                    pending.append(path)
                else:
                    found.append({
                        "path": path,
                        "created_at": row.get("created_at"),
                        "updated_at": row.get("updated_at"),
                    })
                    if len(found) > MAX_OBJECTS_PER_BUCKET:
                        raise RuntimeError("STORAGE_INVENTORY_OBJECT_LIMIT")
            if len(rows) < PAGE_SIZE:
                break
            offset += PAGE_SIZE
    return found


def _latest_object_timestamp(item: dict[str, Any]) -> datetime | None:
    """Use the newest valid provider timestamp so a reappearing object is not aged by creation."""
    raw_values = [item.get("created_at"), item.get("updated_at")]
    present = [value for value in raw_values if value is not None]
    if not present:
        return None
    parsed = [_parse_timestamp(value) for value in present]
    if any(value is None for value in parsed):
        return None
    return max(parsed)


def inventory_storage_orphans(db: Any, *, now: datetime | None = None,
                               min_age: timedelta = MIN_ORPHAN_AGE) -> dict[str, Any]:
    """Return review-only candidates; fail closed on incomplete or ambiguous inventory."""
    if min_age < MIN_ORPHAN_AGE:
        raise ValueError("min_age cannot be less than 24 hours")
    observed_at = now or datetime.now(timezone.utc)
    if observed_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    observed_at = observed_at.astimezone(timezone.utc)
    report: dict[str, Any] = {
        "mode": "read_only", "deletion_performed": False, "quarantine_performed": False,
        "observed_at": observed_at.isoformat(),
        "snapshot_consistent": False,
        "consistency": "best_effort_non_snapshot_review_only",
        "minimum_age_hours": min_age.total_seconds() / 3600, "buckets": {},
    }
    for bucket, sources in BUCKET_REFERENCES.items():
        references: set[str] = set()
        for table, column in sources:
            references.update(_read_references(db, table, column))
        objects = _walk_bucket(db.storage, bucket)
        candidates, young, unknown = [], 0, 0
        for item in objects:
            if item["path"] in references:
                continue
            created = _latest_object_timestamp(item)
            if created is None:
                unknown += 1
            elif observed_at - created < min_age:
                young += 1
            else:
                candidates.append({"path": item["path"], "created_at": created.isoformat(), "review_only": True})
        report["buckets"][bucket] = {
            "objects_scanned": len(objects), "referenced": sum(1 for item in objects if item["path"] in references),
            "young_unreferenced": young, "unknown_age_unreferenced": unknown,
            "review_candidates": candidates, "candidate_count": len(candidates),
        }
    return report
