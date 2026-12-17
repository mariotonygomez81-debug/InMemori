"""Leased cleanup for expired anonymous memorial previews."""
from __future__ import annotations

import logging
from typing import Any

LOG = logging.getLogger("inmemori.preview_cleanup")


class StorageRemovalFailure(RuntimeError):
    pass


BUCKET = "memorial-preview-temp"


def _rpc(db: Any, name: str, args: dict[str, Any]) -> Any:
    result = db.rpc(name, args).execute()
    if getattr(result, "error", None):
        raise RuntimeError("PREVIEW_CLEANUP_RPC_FAILED")
    return result.data


def cleanup_expired_preview_drafts(db: Any, limit: int = 100) -> int:
    """Claim rows transactionally, remove private objects, then acknowledge by lease token."""
    if not 1 <= limit <= 500:
        raise ValueError("limit must be between 1 and 500")

    claimed = _rpc(db, "claim_expired_preview_drafts", {"p_limit": limit}) or []
    removed = 0
    for draft in claimed:
        draft_id = draft.get("draft_id")
        lease_token = draft.get("lease_token")
        if not isinstance(draft_id, str) or not draft_id or not isinstance(lease_token, str) or not lease_token:
            continue
        try:
            photo_result = (
                db.table("preview_draft_photos")
                .select("storage_path")
                .eq("draft_id", draft_id)
                .execute()
            )
            if getattr(photo_result, "error", None):
                raise RuntimeError("PREVIEW_PHOTO_METADATA_READ_FAILED")
            paths = [photo["storage_path"] for photo in (photo_result.data or [])]
            if paths:
                try:
                    storage_result = db.storage.from_(BUCKET).remove(paths)
                except Exception as storage_exc:
                    raise StorageRemovalFailure("PREVIEW_STORAGE_REMOVE_FAILED") from storage_exc
                if getattr(storage_result, "error", None):
                    raise StorageRemovalFailure("PREVIEW_STORAGE_REMOVE_FAILED")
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
    for draft in (claimed_remnants_result.data or []):
        try:
            paths = [photo["storage_path"] for photo in draft.get("preview_draft_photos", [])]
            if paths:
                result = db.storage.from_(BUCKET).remove(paths)
                if getattr(result, "error", None):
                    raise RuntimeError("PREVIEW_STORAGE_REMOVE_FAILED")
                deleted = db.table("preview_draft_photos").delete().eq("draft_id", draft["id"]).execute()
                if getattr(deleted, "error", None):
                    raise RuntimeError("PREVIEW_CLAIMED_PHOTO_METADATA_DELETE_FAILED")
                removed += 1
        except Exception as exc:
            # If Storage succeeded but metadata deletion failed, retain the rows;
            # the next pass repeats the idempotent remove before confirming cleanup.
            LOG.warning("Preview cleanup deferred stage=claimed_photos error_type=%s", type(exc).__name__)
    return removed
