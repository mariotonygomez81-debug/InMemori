"""Read-only inventory of private rendered MP4 objects.

This module never uploads, downloads, updates, or removes Storage objects. It
compares a stable, bounded Storage listing with two identical SQL reference
snapshots. Even an unreferenced object is only a manual-review candidate:
Storage cannot prove that an already-issued upload request has terminated.
"""
from __future__ import annotations

import hashlib
import json
import re
from typing import Any

BUCKET = "memorial-videos"
PAGE_SIZE = 100
MAX_STORAGE_ENTRIES = 50_000
MAX_RENDER_JOBS = 100_000
MAX_DEPTH = 8
UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


def _execute(query: Any) -> list[dict[str, Any]]:
    response = query.execute()
    if getattr(response, "error", None):
        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_READ_FAILED")
    rows = getattr(response, "data", None)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_RESPONSE_INVALID")
    return rows


def _fingerprint(value: Any) -> str:
    encoded = json.dumps(value, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _read_job_snapshot(db: Any, page_size: int, max_rows: int) -> tuple[list[dict[str, Any]], str]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        page = _execute(
            db.table("render_jobs")
            .select("id,memorial_id,status,render_claim_token,generated_video_storage_path")
            .order("id")
            .range(offset, offset + page_size - 1)
        )
        rows.extend(page)
        if len(rows) > max_rows:
            raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_JOB_LIMIT_EXCEEDED")
        if len(page) < page_size:
            break
        offset += page_size

    seen_ids: set[str] = set()
    seen_paths: set[str] = set()
    normalized: list[dict[str, Any]] = []
    for row in rows:
        job_id = row.get("id")
        memorial_id = row.get("memorial_id")
        status = row.get("status")
        token = row.get("render_claim_token")
        path = row.get("generated_video_storage_path")
        if not isinstance(job_id, str) or not job_id or job_id in seen_ids:
            raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_JOB_ID_INVALID")
        if not isinstance(memorial_id, str) or not memorial_id:
            raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_MEMORIAL_ID_INVALID")
        if status not in {"pending", "processing", "completed", "failed"}:
            raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_JOB_STATUS_INVALID")
        if token is not None and (not isinstance(token, str) or not UUID_RE.fullmatch(token)):
            raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_CLAIM_TOKEN_INVALID")
        if path is not None:
            if not isinstance(path, str) or not path or path in seen_paths:
                raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_REFERENCE_INVALID")
            seen_paths.add(path)
        seen_ids.add(job_id)
        normalized.append({
            "id": job_id,
            "memorial_id": memorial_id,
            "status": status,
            "render_claim_token": token,
            "generated_video_storage_path": path,
        })
    normalized.sort(key=lambda item: item["id"])
    return normalized, _fingerprint(normalized)


def _safe_segment(name: Any) -> str:
    if (
        not isinstance(name, str)
        or not name
        or name in {".", ".."}
        or "/" in name
        or "\\" in name
        or "\x00" in name
    ):
        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_STORAGE_ENTRY_INVALID")
    return name


def _list_storage_snapshot(
    db: Any, page_size: int, max_entries: int, max_depth: int
) -> tuple[list[dict[str, Any]], str]:
    bucket = db.storage.from_(BUCKET)
    objects: list[dict[str, Any]] = []
    entry_count = 0

    def walk(prefix: str, depth: int) -> None:
        nonlocal entry_count
        offset = 0
        while True:
            response = bucket.list(
                prefix,
                {"limit": page_size, "offset": offset, "sortBy": {"column": "name", "order": "asc"}},
            )
            if getattr(response, "error", None):
                raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_STORAGE_READ_FAILED")
            entries = getattr(response, "data", None)
            if not isinstance(entries, list):
                raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_STORAGE_RESPONSE_INVALID")
            entry_count += len(entries)
            if entry_count > max_entries:
                raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_STORAGE_LIMIT_EXCEEDED")

            for entry in entries:
                if not isinstance(entry, dict):
                    raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_STORAGE_ENTRY_INVALID")
                name = _safe_segment(entry.get("name"))
                path = f"{prefix}/{name}" if prefix else name
                metadata = entry.get("metadata")
                object_id = entry.get("id")
                if name.lower().endswith(".mp4"):
                    if not isinstance(object_id, str) or not object_id:
                        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_OBJECT_ID_MISSING")
                    if metadata is not None and not isinstance(metadata, dict):
                        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_METADATA_INVALID")
                    metadata = metadata or {}
                    size = metadata.get("size")
                    if size is not None and (isinstance(size, bool) or not isinstance(size, (int, float)) or size < 0):
                        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_SIZE_INVALID")
                    objects.append({
                        "object_path": path,
                        "size_bytes": int(size) if size is not None else None,
                        "content_type": metadata.get("mimetype") or metadata.get("contentType"),
                        "created_at": entry.get("created_at"),
                        "updated_at": entry.get("updated_at"),
                    })
                elif object_id is None:
                    if depth >= max_depth:
                        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_DEPTH_LIMIT_EXCEEDED")
                    walk(path, depth + 1)
                elif metadata is not None and not isinstance(metadata, dict):
                    raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_METADATA_INVALID")

            if len(entries) < page_size:
                break
            offset += page_size

    walk("", 0)
    objects.sort(key=lambda item: item["object_path"])
    paths = [item["object_path"] for item in objects]
    if len(paths) != len(set(paths)):
        raise RuntimeError("MEMORIAL_VIDEO_INVENTORY_DUPLICATE_OBJECT")
    return objects, _fingerprint(objects)


def _classify(obj: dict[str, Any], jobs_by_id: dict[str, dict[str, Any]], references: set[str]) -> str:
    path = obj["object_path"]
    if path in references:
        return "referenced"
    parts = path.split("/")
    if len(parts) != 3 or not all(UUID_RE.fullmatch(part) for part in parts[:2]) or not parts[2].lower().endswith(".mp4"):
        return "malformed_path_manual_review"
    token = parts[2][:-4]
    if not UUID_RE.fullmatch(token):
        return "malformed_path_manual_review"
    job = jobs_by_id.get(parts[1])
    if job is None or job["memorial_id"] != parts[0]:
        return "unknown_job_manual_review"
    if job["status"] == "processing" and job["render_claim_token"] == token:
        return "active_attempt_unreferenced"
    return "unreferenced_attempt_manual_review"


def inventory_memorial_video_objects(
    db: Any,
    *,
    page_size: int = PAGE_SIZE,
    max_storage_entries: int = MAX_STORAGE_ENTRIES,
    max_render_jobs: int = MAX_RENDER_JOBS,
    max_depth: int = MAX_DEPTH,
) -> dict[str, Any]:
    """Return a bounded, double-observed inventory; never mutate SQL or Storage."""
    if not 1 <= page_size <= 500:
        raise ValueError("page_size must be between 1 and 500")
    if not 1 <= max_storage_entries <= 500_000:
        raise ValueError("max_storage_entries must be between 1 and 500000")
    if not 1 <= max_render_jobs <= 500_000:
        raise ValueError("max_render_jobs must be between 1 and 500000")
    if not 1 <= max_depth <= 12:
        raise ValueError("max_depth must be between 1 and 12")

    jobs_first, jobs_fp_first = _read_job_snapshot(db, page_size, max_render_jobs)
    objects_first, objects_fp_first = _list_storage_snapshot(
        db, page_size, max_storage_entries, max_depth
    )
    jobs_second, jobs_fp_second = _read_job_snapshot(db, page_size, max_render_jobs)
    objects_second, objects_fp_second = _list_storage_snapshot(
        db, page_size, max_storage_entries, max_depth
    )

    if jobs_fp_first != jobs_fp_second or objects_fp_first != objects_fp_second:
        return {
            "complete": False,
            "reason": "snapshot_changed",
            "bucket": BUCKET,
            "scanned_objects": 0,
            "referenced_count": 0,
            "active_attempt_count": 0,
            "review_required_count": 0,
            "objects": [],
        }

    references = {
        row["generated_video_storage_path"]
        for row in jobs_second
        if row["generated_video_storage_path"] is not None
    }
    jobs_by_id = {row["id"]: row for row in jobs_second}
    report: list[dict[str, Any]] = []
    for obj in objects_second:
        disposition = _classify(obj, jobs_by_id, references)
        report.append({**obj, "disposition": disposition})

    referenced_count = sum(item["disposition"] == "referenced" for item in report)
    active_count = sum(item["disposition"] == "active_attempt_unreferenced" for item in report)
    review_count = len(report) - referenced_count - active_count
    return {
        "complete": True,
        "reason": None,
        "bucket": BUCKET,
        "scanned_objects": len(report),
        "referenced_count": referenced_count,
        "active_attempt_count": active_count,
        "review_required_count": review_count,
        "objects": report,
        "deletion_performed": False,
        "automatic_cleanup_authorized": False,
    }
