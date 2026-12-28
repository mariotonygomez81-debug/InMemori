import os
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock, patch

from workers.account_deletion_processor import (
    BUCKETS,
    AccountDeletionBlocked,
    _assert_no_inflight,
    _object_is_owned,
    _remove_and_confirm,
    _storage_manifest,
    process_account_deletion_request,
    process_approved_account_deletion_requests,
)

ROOT = Path(__file__).resolve().parents[2]
USER = "11111111-1111-4111-8111-111111111111"
MEMORIAL = "22222222-2222-4222-8222-222222222222"
ORDER = "33333333-3333-4333-8333-333333333333"
DRAFT = "44444444-4444-4444-8444-444444444444"


class Response:
    def __init__(self, data=None, error=None):
        self.data, self.error = data, error


class Bucket:
    def __init__(self, db, name):
        self.db, self.name = db, name

    def list(self, prefix, options):
        if self.db.list_error:
            return Response(error=RuntimeError("storage unavailable"))
        base = prefix + "/" if prefix else ""
        entries = {}
        for path, stamp in self.db.objects.get(self.name, {}).items():
            if not path.startswith(base):
                continue
            remainder = path[len(base):]
            if not remainder:
                continue
            name, separator, _tail = remainder.partition("/")
            entries[name] = {
                "name": name,
                "id": None if separator else "object-id",
                "created_at": None if separator else stamp,
                "updated_at": None if separator else stamp,
            }
        rows = [entries[key] for key in sorted(entries)]
        offset = options["offset"]
        return Response(rows[offset:offset + options["limit"]])

    def remove(self, paths):
        for path in paths:
            self.db.objects.get(self.name, {}).pop(path, None)
        if self.db.remove_lost_response:
            raise RuntimeError("response lost after removal")
        return Response(paths)


class Storage:
    def __init__(self, db):
        self.db = db

    def from_(self, name):
        return Bucket(self.db, name)


class Database:
    def __init__(self, objects=None, *, list_error=False, remove_lost_response=False):
        self.objects = objects or {}
        self.list_error = list_error
        self.remove_lost_response = remove_lost_response
        self.storage = Storage(self)


def empty_inventory():
    return {
        "media_items": [], "preview_draft_photos": [], "render_jobs": [],
        "render_storage_upload_intents": [], "memorial_qr_plates": [],
        "memorial_audio_tracks": [], "memorial_audio_storage_cleanup": [],
        "preview_claim_transfer_items": [], "paid_photo_storage_cleanup": [],
        "memorials": [{"id": MEMORIAL}], "orders": [{"id": ORDER}],
        "preview_drafts": [{"id": DRAFT}],
        "preview_claim_transfers": [{"id": "55555555-5555-4555-8555-555555555555",
                                     "draft_id": DRAFT, "memorial_id": MEMORIAL, "user_id": USER}],
    }


class AccountDeletionProcessorTests(unittest.TestCase):
    def test_inventory_scopes_objects_across_all_six_buckets(self):
        old = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        objects = {
            "memorial-uploads": {f"{USER}/{MEMORIAL}/photo.jpg": old, "unrelated/user/photo.jpg": old},
            "memorial-public": {f"{MEMORIAL}/media.jpg": old},
            "memorial-preview-temp": {f"{DRAFT}/source.jpg": old},
            "memorial-videos": {f"{MEMORIAL}/job/attempt.mp4": old},
            "memorial-plates": {f"{ORDER}/{MEMORIAL}/v1/plate.stl": old},
            "memorial-audio": {f"{USER}/{MEMORIAL}/audio/attempt.mp3": old},
        }
        db = Database(objects)
        items = _storage_manifest(db, empty_inventory(), USER)
        self.assertEqual({item["bucket"] for item in items}, set(BUCKETS))
        self.assertEqual(len(items), 6)
        self.assertNotIn("unrelated/user/photo.jpg", {item["path"] for item in items})

    def test_exact_owner_reference_is_removed_even_if_path_is_not_conventional(self):
        old = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        inventory = empty_inventory()
        inventory["media_items"] = [{"storage_path": "legacy/path/without-owner-prefix.jpg"}]
        db = Database({"memorial-uploads": {"legacy/path/without-owner-prefix.jpg": old}})
        items = _storage_manifest(db, inventory, USER)
        self.assertEqual([item["path"] for item in items], ["legacy/path/without-owner-prefix.jpg"])
        self.assertEqual(items[0]["reason"], "owner_linked_object")

    def test_owner_scoped_orphan_requires_known_age_and_existing_grace_period(self):
        db = Database({"memorial-uploads": {f"{USER}/orphan.jpg": None}})
        with self.assertRaisesRegex(AccountDeletionBlocked, "ORPHAN_REQUIRES_REVIEW"):
            _storage_manifest(db, empty_inventory(), USER)

    def test_storage_listing_failure_fails_closed(self):
        with self.assertRaisesRegex(RuntimeError, "STORAGE_LIST_FAILED"):
            _storage_manifest(Database(list_error=True), empty_inventory(), USER)

    def test_exact_remove_confirmation_handles_lost_provider_response(self):
        path = f"{USER}/{MEMORIAL}/photo.jpg"
        db = Database({"memorial-uploads": {path: "2026-01-01T00:00:00Z"}}, remove_lost_response=True)
        _remove_and_confirm(db.storage.from_("memorial-uploads"), path)
        self.assertNotIn(path, db.objects["memorial-uploads"])

    def test_active_upload_or_ambiguous_transfer_blocks_before_storage_mutation(self):
        inventory = empty_inventory()
        inventory["render_jobs"] = [{"status": "processing"}]
        with self.assertRaisesRegex(AccountDeletionBlocked, "RENDER_IN_FLIGHT"):
            _assert_no_inflight(inventory)
        inventory["render_jobs"] = []
        inventory["preview_claim_transfers"][0]["status"] = "quarantined"
        with self.assertRaisesRegex(AccountDeletionBlocked, "PREVIEW_TRANSFER_AMBIGUOUS"):
            _assert_no_inflight(inventory)

    def test_release_latch_closed_performs_no_database_access(self):
        class NoAccess:
            def __getattr__(self, _name):
                raise AssertionError("database access must not occur while latch is closed")
        with patch.dict(os.environ, {"ACCOUNT_DELETION_PROCESSOR_RELEASED": "false"}):
            self.assertEqual(
                process_approved_account_deletion_requests(NoAccess()),
                {"checked": 0, "completed": 0, "blocked": 0, "disabled": 1},
            )


    def test_processor_orchestrates_storage_treatment_auth_removal_and_verification_in_order(self):
        from workers.account_deletion_processor import TABLE_COLUMNS

        inventory = {table: [] for table in TABLE_COLUMNS}
        events = []
        db = Database()
        query = Mock()
        query.select.return_value = query
        query.eq.return_value = query
        query.order.return_value = query
        query.range.return_value = query
        db.table = Mock(return_value=query)
        db.auth = type("Auth", (), {})()
        db.auth.admin = type("Admin", (), {})()
        db.auth.admin.delete_user = Mock(side_effect=lambda user_id: events.append("auth.delete_user") or Response())
        run_id = "66666666-6666-4666-8666-666666666666"

        def rpc(_db, name, _args):
            events.append(name)
            if name == "begin_account_deletion_run":
                return [{"run_id": run_id, "user_id": USER, "status": "inventorying"}]
            return True

        def verify(*_args):
            events.append("verification_receipts")

        with (
            patch("workers.account_deletion_processor._rpc", side_effect=rpc),
            patch("workers.account_deletion_processor._execute", return_value=[]),
            patch("workers.account_deletion_processor._read_owner_inventory", return_value=inventory),
            patch("workers.account_deletion_processor._storage_manifest", return_value=[]),
            patch("workers.account_deletion_processor._register_manifest", return_value=([], "a" * 64)),
            patch("workers.account_deletion_processor._auth_user_absent", side_effect=[False, True]),
            patch("workers.account_deletion_processor._verify_and_record", side_effect=verify),
        ):
            result = process_account_deletion_request(db, "77777777-7777-4777-8777-777777777777")

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["manifest_items"], 0)
        self.assertLess(events.index("mark_account_deletion_storage_cleaned"), events.index("apply_account_deletion_data_treatment"))
        self.assertLess(events.index("apply_account_deletion_data_treatment"), events.index("auth.delete_user"))
        self.assertLess(events.index("auth.delete_user"), events.index("mark_account_deletion_auth_removed"))
        self.assertLess(events.index("mark_account_deletion_auth_removed"), events.index("verification_receipts"))
        db.auth.admin.delete_user.assert_called_once_with(USER)

    def test_manual_review_result_never_enters_destructive_processing(self):
        db = Database()
        calls = []

        def rpc(_db, name, _args):
            calls.append(name)
            return [{"run_id": None, "user_id": USER, "status": "manual_review_required"}]

        with patch("workers.account_deletion_processor._rpc", side_effect=rpc):
            result = process_account_deletion_request(db, "88888888-8888-4888-8888-888888888888")

        self.assertEqual(result["status"], "manual_review_required")
        self.assertEqual(calls, ["begin_account_deletion_run"])

    def test_sql_contract_preserves_journals_and_requires_verified_manifest(self):
        migration = (ROOT / "supabase/migrations/066_account_deletion_processor_manifest_and_treatment.sql").read_text()
        worker = (ROOT / "workers/account_deletion_processor.py").read_text()
        self.assertIn("drop constraint if exists profiles_id_fkey", migration)
        self.assertIn("drop constraint if exists memorial_audio_tracks_memorial_id_fkey", migration)
        self.assertIn("on delete set null", migration)
        self.assertIn("preview_claim_transfers", migration)
        self.assertIn("ACCOUNT_DELETION_MANIFEST_UNRESOLVED", migration)
        self.assertIn("ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED", migration)
        self.assertIn("account_deletion_redactions", migration)
        self.assertIn("storage_cleaned", migration)
        self.assertIn("renew_account_deletion_run_lease", migration)
        self.assertIn("register_account_deletion_late_storage_item", migration)
        self.assertIn("account_deletion_render_upload_intents_available", migration)
        self.assertIn("ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE", migration)
        self.assertIn("account_deletion_request_events", migration)
        self.assertIn("account_deletion_financial_snapshots", migration)
        self.assertIn("verify_account_deletion_financial_records", migration)
        self.assertIn("enqueue_memorial_audio_cleanup", migration)
        self.assertIn("memorial_audio_storage_cleanup", worker)
        self.assertIn("biography_ai_requests", migration)
        self.assertIn("photo_restoration_requests", migration)
        self.assertIn("memorial_family_link_events", migration)
        self.assertIn("time_capsule_events", migration)
        self.assertIn("condolence_events", migration)
        self.assertIn("partner_commission_settlements", migration)
        self.assertIn("account_deletion_partner_accounts_available", migration)
        self.assertNotIn("delete from public.preview_claim_transfers", migration)
        self.assertNotIn("delete from public.preview_claim_transfer_items", migration)
