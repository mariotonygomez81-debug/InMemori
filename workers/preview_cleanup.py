"""Periodic cleanup for expired, unclaimed anonymous memorial previews."""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

LOG = logging.getLogger("inmemori.preview_cleanup")
BUCKET = "memorial-preview-temp"


def cleanup_expired_preview_drafts(db: Any, limit: int = 100) -> int:
    """Remove private photo objects first, then delete expired draft rows."""
    now = datetime.now(timezone.utc).isoformat()
    expired = (
        db.table("preview_drafts")
        .select("id")
        .is_("claimed_at", "null")
        .lt("expires_at", now)
        .limit(limit)
        .execute()
        .data
        or []
    )
    removed = 0
    for draft in expired:
        draft_id = draft["id"]
        try:
            photos = (
                db.table("preview_draft_photos")
                .select("storage_path")
                .eq("draft_id", draft_id)
                .execute()
                .data
                or []
            )
            paths = [photo["storage_path"] for photo in photos]
            if paths:
                db.storage.from_(BUCKET).remove(paths)
            (
                db.table("preview_drafts")
                .delete()
                .eq("id", draft_id)
                .is_("claimed_at", "null")
                .execute()
            )
            removed += 1
        except Exception:
            LOG.exception("Could not clean expired preview draft %s", draft_id)
    # A successful claim keeps its memorial row for idempotency. If the
    # temporary object removal failed during claim, retry only its leftover
    # private photos here; never delete the claimed memorial/draft.
    claimed = (
        db.table("preview_drafts")
        .select("id")
        .not_.is_("claimed_at", "null")
        .limit(limit)
        .execute()
        .data
        or []
    )
    for draft in claimed:
        try:
            photos = (
                db.table("preview_draft_photos")
                .select("storage_path")
                .eq("draft_id", draft["id"])
                .execute()
                .data
                or []
            )
            paths = [photo["storage_path"] for photo in photos]
            if paths:
                db.storage.from_(BUCKET).remove(paths)
                db.table("preview_draft_photos").delete().eq("draft_id", draft["id"]).execute()
                removed += 1
        except Exception:
            LOG.exception("Could not clean claimed preview photo remnants for %s", draft["id"])
    return removed
