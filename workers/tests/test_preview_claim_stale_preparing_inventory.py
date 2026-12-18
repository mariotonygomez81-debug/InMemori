import copy
import unittest
from datetime import datetime, timezone

from workers.preview_claim_quarantine_inventory import inventory_stale_preparing_preview_claim_transfers


class Response:
    def __init__(self, data, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, db, table):
        self.db, self.table, self.filters, self.orders = db, table, {}, []

    def select(self, _columns): return self
    def eq(self, key, value): self.filters[key] = value; return self
    def in_(self, key, values): self.filters[key] = set(values); return self
    def order(self, key): self.orders.append(key); return self
    def range(self, start, end): self.start, self.end = start, end; return self

    def execute(self):
        if self.db.read_error:
            return Response(None, RuntimeError("read failed"))
        rows = self.db.rows.get(self.table, [])
        rows = [row for row in rows if all(
            row.get(key) in value if isinstance(value, set) else row.get(key) == value
            for key, value in self.filters.items()
        )]
        for key in reversed(self.orders):
            rows = sorted(rows, key=lambda row: row.get(key))
        result = Response(copy.deepcopy(rows[self.start:self.end + 1]))
        self.db.select_count += 1
        if self.db.after_select:
            self.db.after_select(self.db, self.db.select_count)
        return result


class Database:
    def __init__(self, rows, read_error=False, after_select=None):
        self.rows, self.read_error = rows, read_error
        self.after_select, self.select_count = after_select, 0

    def table(self, name): return Query(self, name)


class StalePreparingTransferInventoryTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 18, 12, tzinfo=timezone.utc)
        self.transfer = {
            "id": "transfer-a", "draft_id": "draft-a", "claim_token": "token-a",
            "generation": 4, "status": "preparing", "source_photo_count": 1,
            "memorial_id": "memorial-a", "created_at": "2026-12-18T11:20:00+00:00",
            "committed_at": None, "updated_at": "2026-12-18T11:30:00+00:00",
        }
        self.draft = {
            "id": "draft-a", "claim_lease_token": "token-a", "claim_lease_generation": 4,
            "claim_lease_expires_at": "2026-12-18T11:45:00+00:00",
        }
        self.db = Database({
            "preview_claim_transfers": [self.transfer],
            "preview_drafts": [self.draft],
            "preview_claim_transfer_items": [{
                "transfer_id": "transfer-a", "photo_id": "photo-a",
                "source_storage_path": "draft/a.jpg", "destination_storage_path": "private/a.jpg",
                "mime_type": "image/jpeg", "byte_size": 100, "sort_order": 0, "status": "uploading",
            }],
            "media_items": [],
        })

    def test_expired_matching_lease_is_reported_for_manual_review_only(self):
        self.draft["claim_lease_expires_at"] = "2026-12-18T11:45:00+00:00"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["lease_state"], "lease_expired")
        self.assertEqual(row["recommended_disposition"], "manual_review_before_recovery")
        self.assertTrue(row["snapshot_complete"])
        self.assertEqual(row["items"][0]["disposition"], "manual_review_upload_may_be_inflight")
        self.assertTrue(row["review_only"])
        self.assertFalse(report["recovery_performed"])
        self.assertFalse(report["state_mutation_performed"])
        self.assertFalse(report["storage_inspection_performed"])
        self.assertEqual(report["read_passes"], 2)

    def test_active_lease_is_not_misclassified_as_recoverable(self):
        self.draft["claim_lease_expires_at"] = "2026-12-18T12:05:00+00:00"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["lease_state"], "lease_still_active")
        self.assertEqual(report["transfers"][0]["recommended_disposition"], "wait_for_lease_expiry")

    def test_newer_draft_generation_marks_old_transfer_superseded(self):
        self.draft["claim_lease_generation"] = 5
        self.draft["claim_lease_token"] = "token-b"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["lease_state"], "superseded_generation")

    def test_missing_draft_is_reported_without_assuming_recovery_safety(self):
        self.db.rows["preview_drafts"] = []
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["lease_state"], "draft_missing")
        self.assertEqual(report["transfers"][0]["recommended_disposition"], "manual_review_before_recovery")

    def test_sql_referenced_destination_is_preserved_even_when_lease_expired(self):
        self.db.rows["media_items"] = [{"storage_path": "private/a.jpg"}]
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["items"][0]["disposition"], "preserve_referenced")

    def test_uploaded_unreferenced_destination_remains_manual_review(self):
        self.db.rows["preview_claim_transfer_items"][0]["status"] = "uploaded"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["items"][0]["disposition"],
                         "manual_review_unreferenced_no_storage_proof")

    def test_claimed_draft_is_explicitly_manual_review_not_a_recoverable_lease(self):
        self.draft["claimed_at"] = "2026-12-18T11:50:00+00:00"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["lease_state"], "draft_claimed")
        self.assertEqual(row["recommended_disposition"], "manual_review_before_recovery")
        self.assertEqual(row["items"][0]["disposition"], "manual_review_upload_may_be_inflight")
        self.assertFalse(report["recovery_performed"])

    def test_invalid_claimed_at_fails_closed(self):
        self.draft["claimed_at"] = "not-a-timestamp"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_TIMESTAMP_INVALID"):
            inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)

    def test_missing_draft_with_newer_journal_generation_is_historical_manual_review(self):
        self.db.rows["preview_drafts"] = []
        self.db.rows["preview_claim_transfers"].append({
            "id": "transfer-b", "draft_id": "draft-a", "claim_token": "token-b",
            "generation": 5, "status": "quarantined", "source_photo_count": 1,
            "memorial_id": "memorial-b", "created_at": "2026-12-18T11:40:00+00:00",
            "committed_at": None, "updated_at": "2026-12-18T11:41:00+00:00",
        })
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["lease_state"], "draft_missing")
        self.assertEqual(row["generation_position"], "historical")
        self.assertEqual(row["generation_status_consistency"], "incompatible")
        self.assertEqual(row["items"][0]["disposition"], "manual_review_upload_may_be_inflight")
        self.assertFalse(report["recovery_performed"])

    def test_newer_transfer_history_is_in_fingerprint_and_report(self):
        self.db.rows["preview_claim_transfers"].append({
            "id": "transfer-b", "draft_id": "draft-a", "claim_token": "token-b",
            "generation": 5, "status": "quarantined", "source_photo_count": 1,
            "memorial_id": "memorial-b", "created_at": "2026-12-18T11:40:00+00:00",
            "committed_at": None, "updated_at": "2026-12-18T11:41:00+00:00",
        })
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["generation_position"], "historical")
        self.assertEqual(row["generation_status_consistency"], "incompatible")
        self.assertIn("superseded_preparing_generation", row["generation_status_issues"])

    def test_invalid_history_timestamp_fails_closed(self):
        self.db.rows["preview_claim_transfers"][0]["updated_at"] = "not-a-timestamp"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_TIMESTAMP_INVALID"):
            inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)

    def test_history_updated_before_created_fails_closed(self):
        self.db.rows["preview_claim_transfers"][0]["created_at"] = "2026-12-18T11:45:00+00:00"
        self.db.rows["preview_claim_transfers"][0]["updated_at"] = "2026-12-18T11:30:00+00:00"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_HISTORY_CHRONOLOGY_INVALID"):
            inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)

    def test_committed_at_outside_transfer_lifetime_fails_closed(self):
        self.db.rows["preview_claim_transfers"].append({
            "id": "transfer-b", "draft_id": "draft-a", "claim_token": "token-b",
            "generation": 5, "status": "committed", "source_photo_count": 1,
            "memorial_id": "memorial-b", "created_at": "2026-12-18T11:40:00+00:00",
            "committed_at": "2026-12-18T11:45:00+00:00", "updated_at": "2026-12-18T11:41:00+00:00",
        })
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_HISTORY_CHRONOLOGY_INVALID"):
            inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)

    def test_item_or_reference_changes_between_passes_fail_closed(self):
        def change_after_first_pass(db, count):
            if count == 4:
                db.rows["preview_claim_transfer_items"][0]["status"] = "ambiguous"
        db = Database({
            "preview_claim_transfers": [{**self.transfer, "source_photo_count": 1}],
            "preview_drafts": [dict(self.draft)],
            "preview_claim_transfer_items": [{
                "transfer_id": "transfer-a", "photo_id": "photo-a",
                "source_storage_path": "draft/a.jpg", "destination_storage_path": "private/a.jpg",
                "mime_type": "image/jpeg", "byte_size": 100, "sort_order": 0, "status": "uploading",
            }],
            "media_items": [],
        }, after_select=change_after_first_pass)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_STALE_TRANSFER_CONCURRENT_CHANGE"):
            inventory_stale_preparing_preview_claim_transfers(db, now=self.now)

    def test_recent_preparing_transfer_is_not_in_stale_report(self):
        self.transfer["updated_at"] = "2026-12-18T11:59:00+00:00"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["stale_preparing_count"], 0)

    def test_lease_token_mismatch_and_missing_expiry_are_distinct(self):
        self.draft["claim_lease_token"] = "different-token"
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["lease_state"], "lease_token_mismatch")
        self.draft["claim_lease_token"] = "token-a"
        self.draft["claim_lease_expires_at"] = None
        report = inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["lease_state"], "lease_expiry_missing")

    def test_change_between_complete_reads_fails_closed(self):
        def change_after_first_pass(db, count):
            if count == 2:
                db.rows["preview_drafts"][0]["claim_lease_generation"] = 5
        db = Database({"preview_claim_transfers": [dict(self.transfer)], "preview_drafts": [dict(self.draft)]}, after_select=change_after_first_pass)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_STALE_TRANSFER_CONCURRENT_CHANGE"):
            inventory_stale_preparing_preview_claim_transfers(db, now=self.now)

    def test_read_errors_and_invalid_generation_fail_closed(self):
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_READ_FAILED"):
            inventory_stale_preparing_preview_claim_transfers(Database({}, read_error=True), now=self.now)
        self.draft["claim_lease_generation"] = True
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_STALE_DRAFT_INVALID"):
            inventory_stale_preparing_preview_claim_transfers(self.db, now=self.now)

if __name__ == "__main__":
    unittest.main(verbosity=2)
