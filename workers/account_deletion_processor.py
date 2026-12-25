"""Owner-scoped, leased and evidence-backed InMemori account erasure processor.

The worker is deliberately opt-in at runtime. It only handles explicitly approved
requests, refuses active holds/in-flight uploads, and never deletes objects whose
ownership cannot be established from the account's own rows or immutable journals.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import PurePosixPath
from typing import Any

LOG = logging.getLogger("inmemori.account_deletion")

BUCKETS = (
    "memorial-uploads",
    "memorial-public",
    "memorial-preview-temp",
    "memorial-videos",
    "memorial-plates",
    "memorial-audio",
)
PAGE_SIZE = 100
MAX_ROWS = 50_000
MAX_OBJECTS_PER_BUCKET = 100_000
MAX_DEPTH = 20
MIN_ORPHAN_AGE = timedelta(hours=24)
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", re.I)
RETAINED_TABLES = {
    "profiles", "orders", "support_tickets", "support_ticket_messages",
    "order_status_events", "payment_webhook_events", "preview_claim_transfers",
    "preview_claim_transfer_items", "admin_audit_events", "account_deletion_request_events", "memorial_audio_tracks",
    "memorial_audio_storage_cleanup", "biography_ai_requests", "photo_restoration_requests",
    "memorial_publication_events", "memorial_family_link_events", "time_capsule_events", "condolence_events",
    "partner_accounts", "partner_counter_intakes", "partner_commission_settlements", "partner_commission_settlement_items",
}
TABLE_COLUMNS = {
    "profiles": ("id",),
    "memorials": ("id", "user_id", "order_id"),
    "orders": ("id", "user_id"),
    "support_tickets": ("id", "user_id"),
    "user_notifications": ("id", "user_id"),
    "support_ticket_messages": ("id", "ticket_id", "sender_id"),
    "media_items": ("id", "memorial_id", "owner_id", "storage_path", "public_storage_path", "upload_status"),
    "render_jobs": ("id", "memorial_id", "status", "generated_video_storage_path"),
    "render_storage_upload_intents": ("job_id", "storage_path", "status"),
    "time_capsules": ("id", "memorial_id"),
    "time_capsule_events": ("id", "memorial_id", "owner_id"),
    "memorial_audio_tracks": ("id", "owner_id", "memorial_id", "storage_path", "status"),
    "memorial_audio_storage_cleanup": ("id", "track_id", "storage_path"),
    "memorial_qr_plates": ("id", "memorial_id", "order_id", "stl_path", "svg_path"),
    "preview_drafts": ("id", "claimed_user_id", "claim_lease_token", "cleanup_lease_token"),
    "preview_draft_photos": ("id", "draft_id", "storage_path"),
    "preview_claim_transfers": ("id", "draft_id", "memorial_id", "user_id", "status"),
    "preview_claim_transfer_items": ("id", "transfer_id", "source_storage_path", "destination_storage_path", "status"),
    "order_status_events": ("id", "order_id", "user_id"),
    "payment_webhook_events": ("id", "order_id"),
    "memorial_publications": ("memorial_id", "owner_id"),
    "memorial_publication_events": ("id", "memorial_id", "owner_id"),
    "memorial_family_links": ("id", "requester_memorial_id", "target_memorial_id", "requested_by", "responded_by"),
    "memorial_family_link_events": ("id", "requester_memorial_id", "target_memorial_id", "actor_id"),
    "paid_photo_storage_cleanup": ("id", "media_id", "owner_id", "storage_path"),
    "admin_audit_events": ("id", "actor_id"),
    "account_deletion_request_events": ("id", "request_id", "actor_id", "event_type", "details"),
    "biography_ai_requests": ("id", "user_id", "memorial_id", "created_at"),
    "photo_restoration_requests": ("id", "user_id", "memorial_id", "media_id", "status", "consent_version", "created_at"),
    "memorial_publication_reservations": ("memorial_id", "owner_id", "attempt_id", "expires_at"),
    "condolences": ("id", "memorial_id", "author_name", "moderation_status"),
    "condolence_events": ("id", "condolence_id", "memorial_id", "actor_id", "event_type"),
    "partner_accounts": ("user_id", "partner_code", "commission_rate", "active", "created_at", "updated_at"),
    "partner_counter_intakes": ("id", "partner_id", "plan_id", "amount_ars", "customer_name", "customer_contact", "customer_note", "contact_consent", "status", "idempotency_key", "converted_order_id", "created_at"),
    "partner_commission_settlements": ("id", "partner_id", "created_by", "reference", "notes", "total_ars", "item_count", "created_at"),
    "partner_commission_settlement_items": ("id", "settlement_id", "partner_id", "order_id", "order_amount_ars", "commission_ars", "commission_rate_snapshot", "provider_payment_id", "paid_at", "created_at"),
}


class AccountDeletionBlocked(RuntimeError):
    """The request cannot safely proceed; no unverifiable deletion is attempted."""


def _sha(value: Any) -> str:
    encoded = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _execute(query: Any, label: str) -> list[dict[str, Any]]:
    response = query.execute()
    if getattr(response, "error", None):
        raise RuntimeError(f"ACCOUNT_DELETION_READ_FAILED:{label}")
    rows = getattr(response, "data", None)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise RuntimeError(f"ACCOUNT_DELETION_READ_INVALID:{label}")
    return rows


def _read_rows(db: Any, table: str, columns: tuple[str, ...], filters: list[tuple[str, str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        query = db.table(table).select(",".join(columns))
        for operator, column, value in filters:
            query = query.eq(column, value) if operator == "eq" else query.in_(column, value)
        query = query.order(columns[0])
        if len(columns) > 1:
            query = query.order(columns[1])
        query = query.range(offset, offset + PAGE_SIZE - 1)
        page = _execute(query, table)
        rows.extend(page)
        if len(rows) > MAX_ROWS:
            raise AccountDeletionBlocked(f"ACCOUNT_DELETION_ROW_LIMIT:{table}")
        if len(page) < PAGE_SIZE:
            return rows
        offset += PAGE_SIZE


def _id(row: dict[str, Any], *keys: str) -> str:
    if "job_id" in row and "storage_path" in row and "id" not in row:
        return str(row["job_id"]) + ":" + str(row["storage_path"])
    if not keys:
        keys = ("id", "memorial_id", "job_id", "user_id", "track_id", "media_id", "draft_id")
    for key in keys:
        value = row.get(key)
        if isinstance(value, str) and value:
            return value
    raise RuntimeError("ACCOUNT_DELETION_ROW_ID_INVALID")


def _read_owner_inventory(db: Any, user_id: str, request_id: str) -> dict[str, list[dict[str, Any]]]:
    data: dict[str, list[dict[str, Any]]] = {}
    data["profiles"] = _read_rows(db, "profiles", TABLE_COLUMNS["profiles"], [("eq", "id", user_id)])
    data["memorials"] = _read_rows(db, "memorials", TABLE_COLUMNS["memorials"], [("eq", "user_id", user_id)])
    data["orders"] = _read_rows(db, "orders", TABLE_COLUMNS["orders"], [("eq", "user_id", user_id)])
    data["support_tickets"] = _read_rows(db, "support_tickets", TABLE_COLUMNS["support_tickets"], [("eq", "user_id", user_id)])
    data["user_notifications"] = _read_rows(db, "user_notifications", TABLE_COLUMNS["user_notifications"], [("eq", "user_id", user_id)])
    memorial_ids = sorted({_id(x) for x in data["memorials"]})
    order_ids = sorted({_id(x) for x in data["orders"]})
    ticket_ids = sorted({_id(x) for x in data["support_tickets"]})
    data["support_ticket_messages"] = _read_rows(db, "support_ticket_messages", TABLE_COLUMNS["support_ticket_messages"], [("in", "ticket_id", ticket_ids)]) if ticket_ids else []
    data["media_items"] = _read_rows(db, "media_items", TABLE_COLUMNS["media_items"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["render_jobs"] = _read_rows(db, "render_jobs", TABLE_COLUMNS["render_jobs"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    job_ids = sorted({_id(x) for x in data["render_jobs"]})
    upload_intents_available = _rpc(db, "account_deletion_render_upload_intents_available", {})
    if upload_intents_available is True:
        data["render_storage_upload_intents"] = _read_rows(
            db, "render_storage_upload_intents", TABLE_COLUMNS["render_storage_upload_intents"], [("in", "job_id", job_ids)]
        ) if job_ids else []
    elif upload_intents_available is False:
        data["render_storage_upload_intents"] = []
    else:
        raise AccountDeletionBlocked("ACCOUNT_DELETION_RENDER_INTENT_INVENTORY_UNAVAILABLE")
    data["time_capsules"] = _read_rows(db, "time_capsules", TABLE_COLUMNS["time_capsules"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["time_capsule_events"] = _read_rows(db, "time_capsule_events", TABLE_COLUMNS["time_capsule_events"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["memorial_audio_tracks"] = _read_rows(db, "memorial_audio_tracks", TABLE_COLUMNS["memorial_audio_tracks"], [("eq", "owner_id", user_id)])
    track_ids = sorted({_id(x) for x in data["memorial_audio_tracks"]})
    data["memorial_audio_storage_cleanup"] = _read_rows(db, "memorial_audio_storage_cleanup", TABLE_COLUMNS["memorial_audio_storage_cleanup"], [("in", "track_id", track_ids)]) if track_ids else []
    data["memorial_qr_plates"] = _read_rows(db, "memorial_qr_plates", TABLE_COLUMNS["memorial_qr_plates"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["preview_drafts"] = _read_rows(db, "preview_drafts", TABLE_COLUMNS["preview_drafts"], [("eq", "claimed_user_id", user_id)])
    draft_ids = sorted({_id(x) for x in data["preview_drafts"]})
    data["preview_claim_transfers"] = _read_rows(db, "preview_claim_transfers", TABLE_COLUMNS["preview_claim_transfers"], [("eq", "user_id", user_id)])
    transfer_ids = sorted({_id(x) for x in data["preview_claim_transfers"]})
    journal_draft_ids = sorted({_id(x, "draft_id") for x in data["preview_claim_transfers"] if x.get("draft_id")})
    all_draft_ids = sorted(set(draft_ids) | set(journal_draft_ids))
    data["preview_draft_photos"] = _read_rows(db, "preview_draft_photos", TABLE_COLUMNS["preview_draft_photos"], [("in", "draft_id", all_draft_ids)]) if all_draft_ids else []
    data["preview_claim_transfer_items"] = _read_rows(db, "preview_claim_transfer_items", TABLE_COLUMNS["preview_claim_transfer_items"], [("in", "transfer_id", transfer_ids)]) if transfer_ids else []
    data["order_status_events"] = _read_rows(db, "order_status_events", TABLE_COLUMNS["order_status_events"], [("in", "order_id", order_ids)]) if order_ids else []
    data["payment_webhook_events"] = _read_rows(db, "payment_webhook_events", TABLE_COLUMNS["payment_webhook_events"], [("in", "order_id", order_ids)]) if order_ids else []
    data["memorial_publications"] = _read_rows(db, "memorial_publications", TABLE_COLUMNS["memorial_publications"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["memorial_publication_events"] = _read_rows(db, "memorial_publication_events", TABLE_COLUMNS["memorial_publication_events"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["memorial_publication_reservations"] = _read_rows(db, "memorial_publication_reservations", TABLE_COLUMNS["memorial_publication_reservations"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["biography_ai_requests"] = _read_rows(db, "biography_ai_requests", TABLE_COLUMNS["biography_ai_requests"], [("eq", "user_id", user_id)])
    data["photo_restoration_requests"] = _read_rows(db, "photo_restoration_requests", TABLE_COLUMNS["photo_restoration_requests"], [("eq", "user_id", user_id)])
    data["condolences"] = _read_rows(db, "condolences", TABLE_COLUMNS["condolences"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []
    data["condolence_events"] = _read_rows(db, "condolence_events", TABLE_COLUMNS["condolence_events"], [("in", "memorial_id", memorial_ids)]) if memorial_ids else []

    if memorial_ids:
        outgoing = _read_rows(db, "memorial_family_links", TABLE_COLUMNS["memorial_family_links"], [("in", "requester_memorial_id", memorial_ids)])
        incoming = _read_rows(db, "memorial_family_links", TABLE_COLUMNS["memorial_family_links"], [("in", "target_memorial_id", memorial_ids)])
        data["memorial_family_links"] = list({x["id"]: x for x in outgoing + incoming}.values())
        outgoing_events = _read_rows(db, "memorial_family_link_events", TABLE_COLUMNS["memorial_family_link_events"], [("in", "requester_memorial_id", memorial_ids)])
        incoming_events = _read_rows(db, "memorial_family_link_events", TABLE_COLUMNS["memorial_family_link_events"], [("in", "target_memorial_id", memorial_ids)])
        data["memorial_family_link_events"] = list({x["id"]: x for x in outgoing_events + incoming_events}.values())
    else:
        data["memorial_family_links"], data["memorial_family_link_events"] = [], []
    media_ids = sorted({_id(x) for x in data["media_items"]})
    data["paid_photo_storage_cleanup"] = _read_rows(db, "paid_photo_storage_cleanup", TABLE_COLUMNS["paid_photo_storage_cleanup"], [("in", "media_id", media_ids)]) if media_ids else []
    data["admin_audit_events"] = _read_rows(db, "admin_audit_events", TABLE_COLUMNS["admin_audit_events"], [("eq", "actor_id", user_id)])
    data["partner_counter_intakes"] = _read_rows(db, "partner_counter_intakes", TABLE_COLUMNS["partner_counter_intakes"], [("eq", "partner_id", user_id)])
    settlements = _read_rows(db, "partner_commission_settlements", TABLE_COLUMNS["partner_commission_settlements"], [("eq", "partner_id", user_id)])
    settlements += _read_rows(db, "partner_commission_settlements", TABLE_COLUMNS["partner_commission_settlements"], [("eq", "created_by", user_id)])
    data["partner_commission_settlements"] = list({row["id"]: row for row in settlements}.values())
    data["partner_commission_settlement_items"] = _read_rows(db, "partner_commission_settlement_items", TABLE_COLUMNS["partner_commission_settlement_items"], [("eq", "partner_id", user_id)])
    partner_accounts_available = _rpc(db, "account_deletion_partner_accounts_available", {})
    if partner_accounts_available is True:
        data["partner_accounts"] = _read_rows(db, "partner_accounts", TABLE_COLUMNS["partner_accounts"], [("eq", "user_id", user_id)])
    elif partner_accounts_available is False:
        data["partner_accounts"] = []
    else:
        raise AccountDeletionBlocked("ACCOUNT_DELETION_PARTNER_RELATIONSHIP_INVENTORY_UNAVAILABLE")
    data["account_deletion_request_events"] = _read_rows(db, "account_deletion_request_events", TABLE_COLUMNS["account_deletion_request_events"], [("eq", "request_id", request_id)])
    return data


def _assert_no_inflight(inventory: dict[str, list[dict[str, Any]]]) -> None:
    if any(row.get("status") in {"pending", "processing"} for row in inventory["render_jobs"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_RENDER_IN_FLIGHT")
    if any(row.get("status") in {"pending", "verified"} for row in inventory["render_storage_upload_intents"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT")
    if any(row.get("status") in {"preparing", "quarantined"} for row in inventory["preview_claim_transfers"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS")
    if any(row.get("status") in {"uploading", "ambiguous"} for row in inventory["preview_claim_transfer_items"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_PREVIEW_TRANSFER_ITEM_AMBIGUOUS")
    if any(row.get("upload_status") == "pending" for row in inventory["media_items"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_MEDIA_UPLOAD_IN_FLIGHT")
    if any(row.get("status") == "pending" for row in inventory["memorial_audio_tracks"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_AUDIO_UPLOAD_IN_FLIGHT")
    if any(row.get("claim_lease_token") or row.get("cleanup_lease_token") for row in inventory["preview_drafts"]):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_PREVIEW_DRAFT_LEASE_ACTIVE")


def _object_name(name: Any) -> str:
    if not isinstance(name, str) or not name or name in {".", ".."} or "/" in name or "\\" in name or "\x00" in name:
        raise RuntimeError("ACCOUNT_DELETION_STORAGE_ENTRY_INVALID")
    return name


def _list_bucket(db: Any, bucket_name: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    pending: list[tuple[str, int]] = [("", 0)]
    storage = db.storage.from_(bucket_name)
    while pending:
        prefix, depth = pending.pop()
        offset = 0
        while True:
            response = storage.list(prefix, {"limit": PAGE_SIZE, "offset": offset, "sortBy": {"column": "name", "order": "asc"}})
            if getattr(response, "error", None) or not isinstance(getattr(response, "data", None), list):
                raise RuntimeError(f"ACCOUNT_DELETION_STORAGE_LIST_FAILED:{bucket_name}")
            rows = response.data
            for row in rows:
                if not isinstance(row, dict):
                    raise RuntimeError("ACCOUNT_DELETION_STORAGE_ENTRY_INVALID")
                name = _object_name(row.get("name"))
                path = f"{prefix}/{name}" if prefix else name
                if row.get("id") is None:
                    if depth >= MAX_DEPTH:
                        raise RuntimeError("ACCOUNT_DELETION_STORAGE_DEPTH_LIMIT")
                    pending.append((path, depth + 1))
                else:
                    found.append({"path": path, "created_at": row.get("created_at"), "updated_at": row.get("updated_at")})
                    if len(found) > MAX_OBJECTS_PER_BUCKET:
                        raise RuntimeError(f"ACCOUNT_DELETION_STORAGE_OBJECT_LIMIT:{bucket_name}")
            if len(rows) < PAGE_SIZE:
                break
            offset += PAGE_SIZE
    found.sort(key=lambda x: x["path"])
    if len({x["path"] for x in found}) != len(found):
        raise RuntimeError("ACCOUNT_DELETION_STORAGE_DUPLICATE_PATH")
    return found


def _object_time(item: dict[str, Any]) -> datetime | None:
    values = [item.get("created_at"), item.get("updated_at")]
    values = [x for x in values if x is not None]
    if not values:
        return None
    parsed: list[datetime] = []
    for raw in values:
        if not isinstance(raw, str):
            return None
        try:
            stamp = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        parsed.append(stamp.astimezone(timezone.utc))
    return max(parsed)


def _segments(path: str) -> set[str]:
    return set(PurePosixPath(path).parts)


def _storage_references(inventory: dict[str, list[dict[str, Any]]]) -> dict[str, set[str]]:
    refs = {bucket: set() for bucket in BUCKETS}
    for row in inventory["media_items"]:
        if row.get("storage_path"):
            refs["memorial-uploads"].add(row["storage_path"])
        if row.get("public_storage_path"):
            refs["memorial-public"].add(row["public_storage_path"])
    for row in inventory["preview_draft_photos"]:
        if row.get("storage_path"):
            refs["memorial-preview-temp"].add(row["storage_path"])
    for row in inventory["render_jobs"]:
        if row.get("generated_video_storage_path"):
            refs["memorial-videos"].add(row["generated_video_storage_path"])
    for row in inventory["render_storage_upload_intents"]:
        if row.get("storage_path"):
            refs["memorial-videos"].add(row["storage_path"])
    for row in inventory["memorial_qr_plates"]:
        if row.get("stl_path"):
            refs["memorial-plates"].add(row["stl_path"])
        if row.get("svg_path"):
            refs["memorial-plates"].add(row["svg_path"])
    for row in inventory["memorial_audio_tracks"] + inventory["memorial_audio_storage_cleanup"]:
        if row.get("storage_path"):
            refs["memorial-audio"].add(row["storage_path"])
    for row in inventory["preview_claim_transfer_items"]:
        if row.get("source_storage_path"):
            refs["memorial-preview-temp"].add(row["source_storage_path"])
        if row.get("destination_storage_path"):
            refs["memorial-uploads"].add(row["destination_storage_path"])
    for row in inventory["paid_photo_storage_cleanup"]:
        if row.get("storage_path"):
            refs["memorial-uploads"].add(row["storage_path"])
    return refs


def _owner_identifiers(user_id: str, inventory: dict[str, list[dict[str, Any]]]) -> dict[str, set[str]]:
    memorials = {_id(row) for row in inventory["memorials"]}
    memorials.update(str(row.get("memorial_id")) for row in inventory["preview_claim_transfers"] if row.get("memorial_id"))
    orders = {_id(row) for row in inventory["orders"]}
    drafts = {_id(row) for row in inventory["preview_drafts"]}
    drafts.update(_id(row, "draft_id") for row in inventory["preview_claim_transfers"] if row.get("draft_id"))
    return {
        "memorials": memorials, "orders": orders, "drafts": drafts,
        "user": {user_id},
    }


def _object_is_owned(bucket: str, path: str, identifiers: dict[str, set[str]]) -> bool:
    parts = _segments(path)
    if bucket in {"memorial-uploads", "memorial-audio"}:
        return bool(parts & (identifiers["user"] | identifiers["memorials"]))
    if bucket in {"memorial-public", "memorial-videos"}:
        return bool(parts & identifiers["memorials"])
    if bucket == "memorial-preview-temp":
        return bool(parts & identifiers["drafts"])
    if bucket == "memorial-plates":
        return bool(parts & (identifiers["orders"] | identifiers["memorials"]))
    return False


def _manifest_key(kind: str, table: str | None = None, record_id: str | None = None,
                  bucket: str | None = None, path: str | None = None) -> str:
    return _sha([kind, table, record_id, bucket, path])


def _renew_lease(db: Any, run_id: str, lease: str) -> None:
    renewed = _rpc(db, "renew_account_deletion_run_lease", {
        "p_run_id": run_id, "p_lease_token": lease, "p_lease_seconds": 1800,
    })
    if renewed is not True:
        raise AccountDeletionBlocked("ACCOUNT_DELETION_RUN_LEASE_LOST")


def _rpc(db: Any, name: str, args: dict[str, Any]) -> Any:
    response = db.rpc(name, args).execute()
    if getattr(response, "error", None):
        raise RuntimeError(f"ACCOUNT_DELETION_RPC_FAILED:{name}")
    return response.data


def _register_manifest(db: Any, run_id: str, lease: str, inventory: dict[str, list[dict[str, Any]]],
                       storage_items: list[dict[str, Any]], renew: Any | None = None) -> tuple[list[dict[str, Any]], str]:
    manifest: list[dict[str, Any]] = []
    for table, rows in inventory.items():
        for row in rows:
            record_id = _id(row, "id", "memorial_id", "job_id", "user_id")
            manifest.append({"kind": "database", "table": table, "record_id": record_id})
    for item in storage_items:
        manifest.append({"kind": "storage", "bucket": item["bucket"], "path": item["path"], "reason": item["reason"]})
    manifest.sort(key=lambda x: json.dumps(x, sort_keys=True))
    for index, item in enumerate(manifest):
        if renew is not None and index % 100 == 0:
            renew()
        key = _manifest_key(item["kind"], item.get("table"), item.get("record_id"), item.get("bucket"), item.get("path"))
        if item["kind"] == "database":
            _rpc(db, "register_account_deletion_manifest_item", {
                "p_run_id": run_id, "p_lease_token": lease, "p_item_key": key, "p_item_kind": "database",
                "p_resource_table": item["table"], "p_resource_id": item["record_id"],
                "p_bucket_id": None, "p_object_path": None,
                "p_reason_code": "retained_policy_record" if item["table"] in RETAINED_TABLES else "owner_linked_database_row",
            })
            item["item_key"] = key
        else:
            _rpc(db, "register_account_deletion_manifest_item", {
                "p_run_id": run_id, "p_lease_token": lease, "p_item_key": key, "p_item_kind": "storage",
                "p_resource_table": None, "p_resource_id": None, "p_bucket_id": item["bucket"],
                "p_object_path": item["path"], "p_reason_code": item["reason"],
            })
            item["item_key"] = key
    return manifest, _sha(manifest)


def _remove_and_confirm(bucket: Any, path: str) -> None:
    parsed = PurePosixPath(path)
    if (not path or parsed.is_absolute() or ".." in parsed.parts or parsed.as_posix() != path
            or not parsed.name or "\\" in path or "\x00" in path):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_PATH_INVALID")
    folder, filename = str(parsed.parent), parsed.name
    try:
        response = bucket.remove([path])
        if getattr(response, "error", None):
            pass
    except Exception:
        # A lost provider response is reconciled by an exact-name listing below.
        pass
    try:
        listed = bucket.list(folder if folder != "." else "", {"limit": 1000, "offset": 0, "search": filename})
    except Exception as error:
        raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_ABSENCE_UNCONFIRMED") from error
    rows = getattr(listed, "data", None)
    if getattr(listed, "error", None) or not isinstance(rows, list) or len(rows) >= 1000:
        raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_ABSENCE_UNCONFIRMED")
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("name"), str):
            raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_LIST_INVALID")
        if row["name"] == filename:
            raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_REMOVE_PARTIAL")


def _storage_manifest(db: Any, inventory: dict[str, list[dict[str, Any]]], user_id: str,
                      renew: Any | None = None, known_paths: dict[str, set[str]] | None = None) -> list[dict[str, Any]]:
    references = _storage_references(inventory)
    for bucket, paths in (known_paths or {}).items():
        if bucket in references:
            references[bucket].update(paths)
    identifiers = _owner_identifiers(user_id, inventory)
    now = datetime.now(timezone.utc)
    output: list[dict[str, Any]] = []
    for bucket in BUCKETS:
        if renew is not None:
            renew()
        first = _list_bucket(db, bucket)
        if renew is not None:
            renew()
        second = _list_bucket(db, bucket)
        if _sha(first) != _sha(second):
            raise AccountDeletionBlocked(f"ACCOUNT_DELETION_STORAGE_SNAPSHOT_CHANGED:{bucket}")
        for obj in first:
            path = obj["path"]
            if path not in references[bucket] and not _object_is_owned(bucket, path, identifiers):
                continue
            reason = "owner_linked_object" if path in references[bucket] else "owner_scoped_orphan"
            if reason == "owner_scoped_orphan":
                stamp = _object_time(obj)
                if stamp is None or now - stamp < MIN_ORPHAN_AGE:
                    raise AccountDeletionBlocked(f"ACCOUNT_DELETION_ORPHAN_REQUIRES_REVIEW:{bucket}")
            output.append({"bucket": bucket, "path": path, "reason": reason})
    output.sort(key=lambda x: (x["bucket"], x["path"]))
    return output


def _assert_manifest_complete(db: Any, run_id: str) -> None:
    result = _execute(
        db.table("account_deletion_manifest_items").select("disposition")
        .eq("run_id", run_id).eq("item_kind", "storage"),
        "manifest_storage",
    )
    if any(row.get("disposition") != "removed" for row in result):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_STORAGE_MANIFEST_INCOMPLETE")


def _auth_user_absent(db: Any, user_id: str) -> bool:
    try:
        response = db.auth.admin.get_user_by_id(user_id)
        data = getattr(response, "data", None)
        user = getattr(data, "user", None) if data is not None else None
        return user is None
    except Exception as error:
        status = getattr(error, "status", None) or getattr(error, "status_code", None)
        if str(status) == "404" or "not found" in str(error).lower():
            return True
        raise RuntimeError("ACCOUNT_DELETION_AUTH_LOOKUP_FAILED") from None


def _verify_and_record(db: Any, request_id: str, run_id: str, lease: str, user_id: str,
                       before: dict[str, Any]) -> None:
    after_profile = _read_rows(db, "profiles", ("id", "full_name", "email", "phone"), [("eq", "id", user_id)])
    after_memorials = _read_rows(db, "memorials", ("id",), [("eq", "user_id", user_id)])
    after_orders = _read_rows(db, "orders", ("id", "user_id", "shipping_data", "tracking_code", "tracking_carrier", "tracking_url"), [("eq", "user_id", user_id)])
    after_tickets = _read_rows(db, "support_tickets", ("id", "subject", "user_id"), [("eq", "user_id", user_id)])
    after_notifications = _read_rows(db, "user_notifications", ("id", "user_id"), [("eq", "user_id", user_id)])
    ticket_ids = sorted({_id(row) for row in after_tickets})
    after_messages = _read_rows(db, "support_ticket_messages", ("id", "ticket_id", "body"), [("in", "ticket_id", ticket_ids)]) if ticket_ids else []
    transfer_ids = sorted({_id(row) for row in before["preview_claim_transfers"]})
    after_transfers = _read_rows(db, "preview_claim_transfers", ("id", "user_id", "status"), [("eq", "user_id", user_id)])
    after_transfer_items = _read_rows(db, "preview_claim_transfer_items", ("id", "transfer_id", "status"), [("in", "transfer_id", transfer_ids)]) if transfer_ids else []
    audit_ids = {_id(row) for row in before["admin_audit_events"]}
    after_audit = _read_rows(db, "admin_audit_events", ("id", "actor_id"), [("in", "id", sorted(audit_ids))]) if audit_ids else []
    request_event_ids = {_id(row) for row in before["account_deletion_request_events"]}
    after_request_events = _read_rows(db, "account_deletion_request_events", ("id", "request_id", "event_type"), [("in", "id", sorted(request_event_ids))]) if request_event_ids else []
    financial_preserved = _rpc(db, "verify_account_deletion_financial_records", {"p_request_id": request_id}) is True
    memorial_ids = sorted({_id(row) for row in before["memorials"]})
    child_tables = (
        ("media_items", ("id","memorial_id"), "memorial_id"),
        ("render_jobs", ("id","memorial_id"), "memorial_id"),
        ("memorial_publications", ("memorial_id","owner_id"), "memorial_id"),
        ("memorial_publication_reservations", ("memorial_id","owner_id"), "memorial_id"),
        ("time_capsules", ("id","memorial_id"), "memorial_id"),
        ("condolences", ("id","memorial_id"), "memorial_id"),
        ("memorial_qr_plates", ("id","memorial_id"), "memorial_id"),
    )
    draft_ids_before = sorted({_id(row) for row in before["preview_drafts"]})
    draft_photo_ids_before = sorted({_id(row) for row in before["preview_draft_photos"]})
    remaining_preview_drafts = _read_rows(db, "preview_drafts", ("id",), [("in","id",draft_ids_before)]) if draft_ids_before else []
    remaining_preview_photos = _read_rows(db, "preview_draft_photos", ("id",), [("in","id",draft_photo_ids_before)]) if draft_photo_ids_before else []
    paid_cleanup_ids = sorted({_id(row) for row in before["paid_photo_storage_cleanup"]})
    remaining_paid_cleanup = _read_rows(db, "paid_photo_storage_cleanup", ("id","media_id","storage_path"),
                                        [("in","id",paid_cleanup_ids)]) if paid_cleanup_ids else []
    render_job_ids = sorted({_id(row) for row in before["render_jobs"]})
    render_intents_available = _rpc(db, "account_deletion_render_upload_intents_available", {})
    if not isinstance(render_intents_available, bool):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_RENDER_INTENT_INVENTORY_UNKNOWN")
    remaining_render_upload_intents = (
        _read_rows(db, "render_storage_upload_intents", ("job_id","storage_path","status"),
                   [("in","job_id",render_job_ids)])
        if render_intents_available is True and render_job_ids else []
    )
    remaining_content: dict[str,int] = {}
    if memorial_ids:
        for table, columns, memorial_column in child_tables:
            remaining_content[table] = len(_read_rows(db, table, columns, [("in", memorial_column, memorial_ids)]))
        family_links = _read_rows(db, "memorial_family_links", ("id","requester_memorial_id","target_memorial_id"),
                                  [("in","requester_memorial_id",memorial_ids)])
        family_links += _read_rows(db, "memorial_family_links", ("id","requester_memorial_id","target_memorial_id"),
                                   [("in","target_memorial_id",memorial_ids)])
        remaining_content["memorial_family_links"] = len({row["id"] for row in family_links})
    else:
        remaining_content = {table: 0 for table, _, _ in child_tables}
        remaining_content["memorial_family_links"] = 0

    def retained_rows(table: str, columns: tuple[str, ...]) -> list[dict[str, Any]]:
        ids = sorted({_id(row) for row in before[table]})
        return _read_rows(db, table, columns, [("in", "id", ids)]) if ids else []

    after_order_events = retained_rows("order_status_events", ("id","order_id","user_id"))
    after_payment_events = retained_rows("payment_webhook_events", ("id","order_id"))
    audio_track_ids = sorted({_id(row) for row in before["memorial_audio_tracks"]})
    after_audio_tracks = _read_rows(db, "memorial_audio_tracks", ("id","owner_id","memorial_id","storage_path","status"),
                                    [("in","id",audio_track_ids)]) if audio_track_ids else []
    after_audio_cleanup = _read_rows(db, "memorial_audio_storage_cleanup", ("id","track_id","storage_path"),
                                     [("in","track_id",audio_track_ids)]) if audio_track_ids else []
    cleanup_by_track = {row["track_id"]: row for row in after_audio_cleanup}
    audio_cleanup_consistent = all(
        row.get("status") == "deleting" and row.get("id") in cleanup_by_track
        and cleanup_by_track[row["id"]].get("storage_path") == row.get("storage_path")
        for row in after_audio_tracks
    )
    after_bio = retained_rows("biography_ai_requests", ("id","user_id","memorial_id"))
    after_restoration = retained_rows("photo_restoration_requests", ("id","user_id","memorial_id","media_id"))
    after_publication_events = retained_rows("memorial_publication_events", ("id","memorial_id","owner_id"))
    after_family_events = retained_rows("memorial_family_link_events", ("id","requester_memorial_id","target_memorial_id","actor_id"))
    after_time_events = retained_rows("time_capsule_events", ("id","memorial_id","owner_id"))
    after_condolence_events = retained_rows("condolence_events", ("id","memorial_id","actor_id"))
    after_partner_intakes = retained_rows("partner_counter_intakes", ("id","partner_id"))
    after_partner_settlements = retained_rows("partner_commission_settlements", ("id","partner_id","created_by"))
    after_partner_items = retained_rows("partner_commission_settlement_items", ("id","partner_id"))
    partner_account_ids = sorted({_id(row) for row in before["partner_accounts"]})
    after_partner_accounts = _read_rows(db, "partner_accounts", ("user_id","active"), [("in","user_id",partner_account_ids)]) if partner_account_ids else []


    storage_absent = True
    identifiers = _owner_identifiers(user_id, before)
    for bucket in BUCKETS:
        for obj in _list_bucket(db, bucket):
            if obj["path"] in before.get("__storage_paths__", {}).get(bucket, set()) or _object_is_owned(bucket, obj["path"], identifiers):
                storage_absent = False
                break
        if not storage_absent:
            break

    checks: dict[str, tuple[bool, dict[str, Any]]] = {
        "auth_identity_absent": (_auth_user_absent(db, user_id), {"identity_absent": _auth_user_absent(db, user_id)}),
        "profile_pii_removed": (
            len(after_profile) == 1 and all(after_profile[0].get(key) is None for key in ("full_name", "email", "phone")),
            {"profile_rows": len(after_profile), "pii_null": bool(after_profile) and all(after_profile[0].get(key) is None for key in ("full_name", "email", "phone"))},
        ),
        "memorial_content_removed_or_anonymized": (
            not after_memorials and all(value == 0 for value in remaining_content.values())
            and not remaining_preview_drafts and not remaining_preview_photos
            and not remaining_paid_cleanup and not remaining_render_upload_intents,
            {"remaining_memorials": len(after_memorials), "remaining_content_tables": remaining_content,
             "remaining_preview_drafts": len(remaining_preview_drafts), "remaining_preview_photos": len(remaining_preview_photos),
             "remaining_paid_photo_cleanup": len(remaining_paid_cleanup),
             "remaining_render_upload_intents": len(remaining_render_upload_intents)},
        ),
        "order_data_retained_or_redacted": (
            {_id(row) for row in after_orders} == {_id(row) for row in before["orders"]}
            and financial_preserved
            and all(row.get("shipping_data") is None and row.get("tracking_code") is None
                    and row.get("tracking_carrier") is None and row.get("tracking_url") is None for row in after_orders),
            {"orders_preserved": len(after_orders), "financial_facts_unchanged": financial_preserved,
             "pii_fields_cleared": all(row.get("shipping_data") is None and row.get("tracking_code") is None
                    and row.get("tracking_carrier") is None and row.get("tracking_url") is None for row in after_orders)},
        ),
        "support_data_retained_or_redacted": (
            {_id(row) for row in after_tickets} == {_id(row) for row in before["support_tickets"]}
            and {_id(row) for row in after_messages} == {_id(row) for row in before["support_ticket_messages"]}
            and all(row.get("subject") == "[solicitud anonimizada]" for row in after_tickets)
            and all(row.get("body") == "[contenido anonimizado por solicitud de eliminación]" for row in after_messages)
            and not after_notifications,
            {"tickets_preserved": len(after_tickets), "messages_preserved": len(after_messages),
             "notifications_removed": not after_notifications},
        ),
        "storage_objects_absent": (storage_absent, {"buckets_checked": list(BUCKETS), "owned_objects_absent": storage_absent}),
        "preview_claim_journal_preserved": (
            {_id(row) for row in after_transfers} == set(transfer_ids)
            and {_id(row) for row in after_transfer_items} == {_id(row) for row in before["preview_claim_transfer_items"]},
            {"transfers_preserved": len(after_transfers), "items_preserved": len(after_transfer_items)},
        ),
        "audit_trail_preserved": (
            {_id(row) for row in after_audit} == audit_ids and all(row.get("actor_id") in (None, user_id) for row in after_audit)
            and {_id(row) for row in after_request_events} == request_event_ids
            and {_id(row) for row in after_order_events} == {_id(row) for row in before["order_status_events"]}
            and {_id(row) for row in after_payment_events} == {_id(row) for row in before["payment_webhook_events"]}
            and {_id(row) for row in after_audio_tracks} <= set(audio_track_ids)
            and audio_cleanup_consistent
            and {_id(row) for row in after_bio} == {_id(row) for row in before["biography_ai_requests"]}
            and all(row.get("user_id") is None and row.get("memorial_id") is None for row in after_bio)
            and {_id(row) for row in after_restoration} == {_id(row) for row in before["photo_restoration_requests"]}
            and all(row.get("user_id") is None and row.get("memorial_id") is None and row.get("media_id") is None for row in after_restoration)
            and {_id(row) for row in after_publication_events} == {_id(row) for row in before["memorial_publication_events"]}
            and all(row.get("owner_id") is None for row in after_publication_events)
            and {_id(row) for row in after_family_events} == {_id(row) for row in before["memorial_family_link_events"]}
            and all(row.get("actor_id") is None for row in after_family_events)
            and {_id(row) for row in after_time_events} == {_id(row) for row in before["time_capsule_events"]}
            and all(row.get("owner_id") is None for row in after_time_events)
            and {_id(row) for row in after_condolence_events} == {_id(row) for row in before["condolence_events"]}
            and all(row.get("actor_id") is None for row in after_condolence_events)
            and {_id(row) for row in after_partner_intakes} == {_id(row) for row in before["partner_counter_intakes"]}
            and {_id(row) for row in after_partner_settlements} == {_id(row) for row in before["partner_commission_settlements"]}
            and {_id(row) for row in after_partner_items} == {_id(row) for row in before["partner_commission_settlement_items"]}
            and {_id(row) for row in after_partner_accounts} == {_id(row) for row in before["partner_accounts"]}
            and all(row.get("active") is False for row in after_partner_accounts),
            {"admin_audit_events_preserved": len(after_audit), "request_events_preserved": len(after_request_events),
              "order_events_preserved": len(after_order_events), "payment_events_preserved": len(after_payment_events),
              "audio_cleanup_consistent": audio_cleanup_consistent,
             "consent_and_memorial_events_preserved": len(after_publication_events)+len(after_family_events)+len(after_time_events)+len(after_condolence_events),
             "commercial_records_preserved": len(after_partner_intakes)+len(after_partner_settlements)+len(after_partner_items)},

        ),
    }
    for code, (passed, evidence) in checks.items():
        digest = _sha({"check": code, "request_id": request_id, "evidence": evidence})
        _rpc(db, "record_account_deletion_verification", {
            "p_request_id": request_id, "p_check_code": code,
            "p_result": "pass" if passed else "fail", "p_evidence_sha256": digest,
        })
    if not all(passed for passed, _ in checks.values()):
        raise AccountDeletionBlocked("ACCOUNT_DELETION_VERIFICATION_FAILED")
    _rpc(db, "verify_account_deletion_run", {"p_run_id": run_id, "p_lease_token": lease})
    completed = _rpc(db, "complete_account_deletion_request", {"p_request_id": request_id})
    if completed is not True:
        raise RuntimeError("ACCOUNT_DELETION_COMPLETION_UNCONFIRMED")


def process_account_deletion_request(db: Any, request_id: str) -> dict[str, Any]:
    """Execute one explicitly approved request. Retries reuse the immutable manifest."""
    if not isinstance(request_id, str) or not UUID_RE.fullmatch(request_id):
        raise ValueError("request_id must be a UUID")
    lease = str(uuid.uuid4())
    begin = _rpc(db, "begin_account_deletion_run", {"p_request_id": request_id, "p_lease_token": lease})
    if not isinstance(begin, list) or not begin or not isinstance(begin[0], dict):
        raise RuntimeError("ACCOUNT_DELETION_RUN_RESPONSE_INVALID")
    run = begin[0]
    run_id, user_id, status = run.get("run_id"), run.get("user_id"), run.get("status")
    if status == "manual_review_required" and isinstance(user_id, str) and user_id:
        return {"request_id": request_id, "status": "manual_review_required", "run_id": None}
    if not all(isinstance(value, str) and value for value in (run_id, user_id, status)):
        raise RuntimeError("ACCOUNT_DELETION_RUN_RESPONSE_INVALID")
    if status == "completed":
        return {"request_id": request_id, "status": "completed", "already_completed": True}

    renew = lambda: _renew_lease(db, run_id, lease)
    renew()
    existing_rows = _execute(
        db.table("account_deletion_manifest_items")
        .select("item_key,item_kind,resource_table,resource_id,bucket_id,object_path,disposition,reason_code")
        .eq("run_id", run_id),
        "manifest_existing",
    )
    inventory = _read_owner_inventory(db, user_id, request_id)
    _assert_no_inflight(inventory)

    if status == "inventorying":
        # Register current DB rows first, then merge every previously sealed row.
        # This matters when a hold interrupts a run after some Storage removals or
        # after data treatment: the next lease must not forget an already inventoried path.
        current_manifest, _ = _register_manifest(db, run_id, lease, inventory, [], renew=renew)
        manifest_by_key = {item["item_key"]: item for item in current_manifest}
        for row in existing_rows:
            if row["item_key"] in manifest_by_key:
                continue
            if row["item_kind"] == "database":
                manifest_by_key[row["item_key"]] = {
                    "kind": "database", "table": row["resource_table"], "record_id": row["resource_id"],
                    "item_key": row["item_key"], "disposition": row["disposition"],
                }
            else:
                manifest_by_key[row["item_key"]] = {
                    "kind": "storage", "bucket": row["bucket_id"], "path": row["object_path"],
                    "reason": row["reason_code"], "item_key": row["item_key"], "disposition": row["disposition"],
                }
        # Rehydrate owner identifiers from the durable manifest after partial treatment.
        inventory["memorials"] = [{"id": item["record_id"]} for item in manifest_by_key.values()
                                  if item["kind"] == "database" and item["table"] == "memorials"]
        inventory["orders"] = [{"id": item["record_id"]} for item in manifest_by_key.values()
                               if item["kind"] == "database" and item["table"] == "orders"]
        inventory["preview_drafts"] = [{"id": item["record_id"]} for item in manifest_by_key.values()
                                       if item["kind"] == "database" and item["table"] == "preview_drafts"]
        known_paths = {bucket: {item["path"] for item in manifest_by_key.values()
                                if item["kind"] == "storage" and item["bucket"] == bucket}
                       for bucket in BUCKETS}
        discovered_storage = _storage_manifest(db, inventory, user_id, renew=renew, known_paths=known_paths)
        registered_manifest, _ = _register_manifest(db, run_id, lease, inventory, discovered_storage, renew=renew)
        for item in registered_manifest:
            manifest_by_key[item["item_key"]] = item
        manifest = sorted(manifest_by_key.values(), key=lambda x: x["item_key"])
        # Include any previously registered item in the sealed hash; retries after a lost
        # registration response must not silently forget an object from the first snapshot.
        manifest_hash = _sha([{k: v for k, v in item.items() if k != "disposition"} for item in manifest])
        _rpc(db, "seal_account_deletion_manifest", {
            "p_run_id": run_id, "p_lease_token": lease,
            "p_manifest_sha256": manifest_hash, "p_item_count": len(manifest),
        })
        status = "manifest_ready"
        existing_rows = _execute(
            db.table("account_deletion_manifest_items")
            .select("item_key,item_kind,resource_table,resource_id,bucket_id,object_path,disposition,reason_code")
            .eq("run_id", run_id),
            "manifest_sealed",
        )
    else:
        manifest = []
        for row in existing_rows:
            if row["item_kind"] == "database":
                manifest.append({
                    "kind": "database", "table": row["resource_table"], "record_id": row["resource_id"],
                    "item_key": row["item_key"], "disposition": row["disposition"],
                })
            else:
                manifest.append({
                    "kind": "storage", "bucket": row["bucket_id"], "path": row["object_path"],
                    "reason": row["reason_code"], "item_key": row["item_key"], "disposition": row["disposition"],
                })
        manifest.sort(key=lambda x: x["item_key"])

    # Reconstruct the pre-erasure record identity set from the sealed manifest.
    before: dict[str, list[dict[str, Any]]] = {table: [] for table in TABLE_COLUMNS}
    for item in manifest:
        if item["kind"] == "database":
            before.setdefault(item["table"], []).append({"id": item["record_id"]})
    # These immutable journals retain useful relationship fields and are re-read from DB.
    for table in ("preview_claim_transfers", "preview_claim_transfer_items"):
        before[table] = inventory[table]
    # Current retained business rows are still present; their manifest identities are authoritative.
    for table in ("orders", "support_tickets", "support_ticket_messages"):
        before[table] = [{"id": item["record_id"]} for item in manifest
                         if item["kind"] == "database" and item["table"] == table]
    before["admin_audit_events"] = [{"id": item["record_id"]} for item in manifest
                                    if item["kind"] == "database" and item["table"] == "admin_audit_events"]
    before["memorials"] = [{"id": item["record_id"]} for item in manifest
                           if item["kind"] == "database" and item["table"] == "memorials"]
    before["orders"] = [{"id": item["record_id"]} for item in manifest
                        if item["kind"] == "database" and item["table"] == "orders"]
    before["support_tickets"] = [{"id": item["record_id"]} for item in manifest
                                 if item["kind"] == "database" and item["table"] == "support_tickets"]
    before["support_ticket_messages"] = [{"id": item["record_id"]} for item in manifest
                                         if item["kind"] == "database" and item["table"] == "support_ticket_messages"]

    if status in {"data_treated", "auth_removed", "verified"}:
        # Re-scan after treatment to catch late/stray objects that materialized after
        # the first snapshot. Previously linked paths remain trusted references;
        # newly discovered owner-prefixed orphans still need the established grace.
        inventory["memorials"] = [{"id": item["record_id"]} for item in manifest
                                  if item["kind"] == "database" and item["table"] == "memorials"]
        inventory["orders"] = [{"id": item["record_id"]} for item in manifest
                               if item["kind"] == "database" and item["table"] == "orders"]
        inventory["preview_drafts"] = [{"id": item["record_id"]} for item in manifest
                                       if item["kind"] == "database" and item["table"] == "preview_drafts"]
        known_paths = {bucket: {item["path"] for item in manifest
                                if item["kind"] == "storage" and item["bucket"] == bucket}
                       for bucket in BUCKETS}
        late_objects = _storage_manifest(db, inventory, user_id, renew=renew, known_paths=known_paths)
        known_keys = {item["item_key"] for item in manifest}
        for late in late_objects:
            key = _manifest_key("storage", bucket=late["bucket"], path=late["path"])
            if key in known_keys:
                continue
            _renew_lease(db, run_id, lease)
            _rpc(db, "register_account_deletion_late_storage_item", {
                "p_run_id": run_id, "p_lease_token": lease, "p_item_key": key,
                "p_bucket_id": late["bucket"], "p_object_path": late["path"],
                "p_reason_code": late["reason"],
            })
            manifest.append({"kind": "storage", "bucket": late["bucket"], "path": late["path"],
                             "reason": late["reason"], "item_key": key})
            known_keys.add(key)
            if status == "verified":
                status = "auth_removed"
        manifest.sort(key=lambda x: x["item_key"])

    for item in manifest:
        if item["kind"] != "storage":
            continue
        renew()
        current = _execute(
            db.table("account_deletion_manifest_items").select("disposition")
            .eq("run_id", run_id).eq("item_key", item["item_key"]),
            "manifest_item_state",
        )
        # Repeating DELETE after an uncertain response is safe; exact absence is required.
        _remove_and_confirm(db.storage.from_(item["bucket"]), item["path"])
        if not current or current[0].get("disposition") != "removed":
            evidence = _sha({"bucket": item["bucket"], "path": item["path"], "absence_confirmed": True})
            _rpc(db, "set_account_deletion_manifest_item", {
                "p_run_id": run_id, "p_lease_token": lease, "p_item_key": item["item_key"],
                "p_disposition": "removed", "p_evidence_sha256": evidence, "p_reason_code": item["reason"],
            })

    if status == "manifest_ready":
        _rpc(db, "mark_account_deletion_storage_cleaned", {"p_run_id": run_id, "p_lease_token": lease})
        status = "storage_cleaned"
    _assert_manifest_complete(db, run_id)

    if status in {"inventorying", "manifest_ready", "storage_cleaned"}:
        renew()
        _rpc(db, "remove_account_deletion_notifications", {"p_run_id": run_id, "p_lease_token": lease})
        _rpc(db, "apply_account_deletion_data_treatment", {"p_run_id": run_id, "p_lease_token": lease})
        status = "data_treated"
        # Retained financial, support, audio and immutable journal rows remain by design.
        for item in manifest:
            if item["kind"] != "database" or item["table"] not in RETAINED_TABLES:
                continue
            _rpc(db, "set_account_deletion_manifest_item", {
                "p_run_id": run_id, "p_lease_token": lease, "p_item_key": item["item_key"],
                "p_disposition": "retained",
                "p_evidence_sha256": _sha({"table": item["table"], "record_id": item["record_id"], "retained": True}),
                "p_reason_code": "retained_business_or_immutable_journal",
            })

    if status in {"data_treated", "auth_removed"}:
        renew()
        # The profile remains as an opaque FK target for orders/support. Auth identity is removed last.
        if not _auth_user_absent(db, user_id):
            try:
                result = db.auth.admin.delete_user(user_id)
                if getattr(result, "error", None):
                    raise RuntimeError("ACCOUNT_DELETION_AUTH_DELETE_FAILED")
            except Exception:
                if not _auth_user_absent(db, user_id):
                    raise RuntimeError("ACCOUNT_DELETION_AUTH_DELETE_FAILED") from None
        if not _auth_user_absent(db, user_id):
            raise AccountDeletionBlocked("ACCOUNT_DELETION_AUTH_IDENTITY_REMAINS")
        _rpc(db, "mark_account_deletion_auth_removed", {"p_run_id": run_id, "p_lease_token": lease})

    renew()
    before["__storage_paths__"] = {
        bucket: {item["path"] for item in manifest if item["kind"] == "storage" and item["bucket"] == bucket}
        for bucket in BUCKETS
    }
    _verify_and_record(db, request_id, run_id, lease, user_id, before)
    return {
        "request_id": request_id, "run_id": run_id, "status": "completed",
        "manifest_items": len(manifest),
        "storage_objects_removed": sum(1 for item in manifest if item["kind"] == "storage"),
        "retained_database_rows": sum(1 for item in manifest if item["kind"] == "database" and item["table"] in RETAINED_TABLES),
    }


def process_approved_account_deletion_requests(db: Any, limit: int = 1) -> dict[str, int]:
    """Process a bounded number of approved requests; disabled unless the release latch is true."""
    if not 1 <= limit <= 10:
        raise ValueError("limit must be between 1 and 10")
    if os.getenv("ACCOUNT_DELETION_PROCESSOR_RELEASED", "").strip().lower() != "true":
        return {"checked": 0, "completed": 0, "blocked": 0, "disabled": 1}
    rows = _read_rows(
        db, "account_deletion_requests", ("id", "status"),
        [("in", "status", ["approved", "processing", "verification_failed"])],
    )
    counts = {"checked": 0, "completed": 0, "blocked": 0, "disabled": 0}
    for row in rows[:limit]:
        counts["checked"] += 1
        try:
            result = process_account_deletion_request(db, _id(row))
            if result.get("status") == "completed":
                counts["completed"] += 1
            elif result.get("status") == "manual_review_required":
                counts["blocked"] += 1
                LOG.warning("Account deletion request routed to explicit manual review")
        except AccountDeletionBlocked:
            counts["blocked"] += 1
            LOG.warning("Account deletion request blocked; operator review required")
        except Exception:
            counts["blocked"] += 1
            LOG.exception("Account deletion processor failed; durable lease permits safe recovery")
    return counts
