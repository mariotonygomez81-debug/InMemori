"""Leased cleanup for expired anonymous memorial previews."""
from __future__ import annotations

import logging
from pathlib import PurePosixPath
from typing import Any

LOG = logging.getLogger("inmemori.preview_cleanup")


class StorageRemovalFailure(RuntimeError):
    pass


BUCKET = "memorial-preview-temp"


def _remove_and_confirm_absent(bucket: Any, paths: list[str]) -> None:
    """Remove temporary objects and verify absence after ambiguous responses."""
    normalized: list[tuple[str, str]] = []
    for path in paths:
        parsed = PurePosixPath(path)
        if not path or parsed.is_absolute() or ".." in parsed.parts or len(parsed.parts) < 2:
            raise StorageRemovalFailure("PREVIEW_STORAGE_PATH_INVALID")
        normalized.append((str(parsed.parent), parsed.name))

    try:
        bucket.remove(paths)
    except Exception:
        # The provider may have completed deletion before the response was lost.
        # A subsequent exact-name listing, not the exception, decides the outcome.
        pass

    for folder, filename in normalized:
        try:
            listed = bucket.list(folder, {"limit": 1000, "search": filename})
        except Exception as exc:
            raise StorageRemovalFailure("PREVIEW_STORAGE_ABSENCE_UNCONFIRMED") from exc
        if getattr(listed, "error", None) or not isinstance(getattr(listed, "data", None), list):
            raise StorageRemovalFailure("PREVIEW_STORAGE_ABSENCE_UNCONFIRMED")
        if len(listed.data) >= 1000:
            raise StorageRemovalFailure("PREVIEW_STORAGE_LIST_TRUNCATED")
        for item in listed.data:
            if not isinstance(item, dict) or not isinstance(item.get("name"), str):
                raise StorageRemovalFailure("PREVIEW_STORAGE_LIST_INVALID")
            if item["name"] == filename:
                raise StorageRemovalFailure("PREVIEW_STORAGE_REMOVE_PARTIAL")


def _rpc(db: Any, name: str, args: dict[str, Any]) -> Any:
    result = db.rpc(name, args).execute()
    if getattr(result, "error", None):
        raise RuntimeError("PREVIEW_CLEANUP_RPC_FAILED")
    return result.data



def _draft_has_claim_transfer_journal(db: Any, draft_id: str) -> bool:
    """Any durable claim attempt blocks expiry deletion pending reconciliation."""
    result = (
        db.table("preview_claim_transfers")
        .select("id,status")
        .eq("draft_id", draft_id)
        .execute()
    )
    if getattr(result, "error", None):
        raise RuntimeError("PREVIEW_CLAIM_JOURNAL_READ_FAILED")
    rows = getattr(result, "data", None)
    if not isinstance(rows, list):
        raise RuntimeError("PREVIEW_CLAIM_JOURNAL_DATA_INVALID")
    for row in rows:
        if (
            not isinstance(row, dict)
            or not isinstance(row.get("id"), str) or not row["id"]
            or row.get("status") not in {"preparing", "committed", "quarantined"}
        ):
            raise RuntimeError("PREVIEW_CLAIM_JOURNAL_DATA_INVALID")
    return bool(rows)


def cleanup_expired_preview_drafts(db: Any, limit: int = 100) -> int:
    """Claim rows transactionally, remove private objects, then acknowledge by lease token."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")

    claimed = _rpc(db, "claim_expired_preview_drafts", {"p_limit": limit})
    if not isinstance(claimed, list):
        raise RuntimeError("PREVIEW_CLEANUP_CLAIM_INVALID")
    removed = 0
    for draft in claimed:
        if not isinstance(draft, dict):
            raise RuntimeError("PREVIEW_CLEANUP_CLAIM_INVALID")
        draft_id = draft.get("draft_id")
        lease_token = draft.get("lease_token")
        if not isinstance(draft_id, str) or not draft_id or not isinstance(lease_token, str) or not lease_token:
            continue
        try:
            # The cleanup lease fences new claims, but an older durable transfer
            # may still have an in-flight/ambiguous Storage destination. Preserve
            # every journal-linked draft for reconciliation before touching source photos.
            if _draft_has_claim_transfer_journal(db, draft_id):
                released = _rpc(db, "release_expired_preview_draft_cleanup", {
                    "p_draft_id": draft_id, "p_lease_token": lease_token,
                })
                if released is not True:
                    raise RuntimeError("PREVIEW_CLEANUP_LEASE_NOT_CONFIRMED")
                LOG.info("Preview cleanup deferred stage=claim_journal_review")
                continue
            photo_result = (
                db.table("preview_draft_photos")
                .select("storage_path")
                .eq("draft_id", draft_id)
                .execute()
            )
            if getattr(photo_result, "error", None):
                raise RuntimeError("PREVIEW_PHOTO_METADATA_READ_FAILED")
            photos = photo_result.data
            if not isinstance(photos, list):
                raise RuntimeError("PREVIEW_PHOTO_METADATA_INVALID")
            paths = []
            for photo in photos:
                if not isinstance(photo, dict):
                    raise RuntimeError("PREVIEW_PHOTO_METADATA_INVALID")
                path = photo.get("storage_path")
                if not isinstance(path, str) or not path:
                    raise RuntimeError("PREVIEW_PHOTO_METADATA_INVALID")
                paths.append(path)
            if paths:
                _remove_and_confirm_absent(db.storage.from_(BUCKET), paths)
            completed = _rpc(db, "complete_expired_preview_draft_cleanup", {
                "p_draft_id": draft_id, "p_lease_token": lease_token,
            })
            if completed is not True:
                raise RuntimeError("PREVIEW_CLEANUP_LEASE_NOT_CONFIRMED")
            removed += 1
        except Exception as exc:
            # If Storage failed, release with the same token; otherwise expiry safely reclaims.
            if isinstance(exc, StorageRemovalFailure):
                try:
                    _rpc(db, "release_expired_preview_draft_cleanup", {
                        "p_draft_id": draft_id, "p_lease_token": lease_token,
                    })
                except Exception:
                    pass
            LOG.warning("Preview cleanup deferred stage=expired error_type=%s", type(exc).__name__)

    # Claimed drafts are immutable/idempotent. Their source photos are remnants only;
    # deleting them cannot race the claim transaction, which marks claimed_at last.
    claimed_remnants_result = (
        db.table("preview_drafts")
        .select("id,preview_draft_photos!inner(storage_path)")
        .not_.is_("claimed_at", "null")
        .limit(limit)
        .execute()
    )
    if getattr(claimed_remnants_result, "error", None):
        raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_READ_FAILED")
    remnant_drafts = claimed_remnants_result.data
    if not isinstance(remnant_drafts, list):
        raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_INVALID")
    for draft in remnant_drafts:
        if not isinstance(draft, dict):
            raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_INVALID")
        try:
            photos = draft.get("preview_draft_photos")
            if not isinstance(photos, list):
                raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_INVALID")
            paths = []
            for photo in photos:
                if not isinstance(photo, dict):
                    raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_INVALID")
                path = photo.get("storage_path")
                if not isinstance(path, str) or not path:
                    raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_INVALID")
                paths.append(path)
            if paths:
                _remove_and_confirm_absent(db.storage.from_(BUCKET), paths)
                deleted = db.table("preview_draft_photos").delete().eq("draft_id", draft["id"]).execute()
                if getattr(deleted, "error", None) or not isinstance(getattr(deleted, "data", None), list):
                    raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_DELETE_FAILED")
                removed += 1
        except Exception as exc:
            # If Storage succeeded but metadata deletion failed, retain the rows;
            # the next pass repeats the idempotent remove before confirming cleanup.
            LOG.warning("Preview cleanup deferred stage=claimed_photos error_type=%s", type(exc).__name__)
    return removed
