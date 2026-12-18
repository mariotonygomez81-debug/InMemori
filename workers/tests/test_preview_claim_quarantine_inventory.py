import unittest
from datetime import datetime, timezone
from workers.preview_claim_quarantine_inventory import (
    _analyze_generation_history,
    inventory_quarantined_preview_claim_transfers,
)


class Response:
    def __init__(self, data, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, db, table):
        self.db, self.table, self.filters = db, table, {}
        self.orders = []

    def select(self, _columns):
        self.db.events.append((self.table, "select"))
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def in_(self, key, values):
        self.filters[key] = set(values)
        return self

    def order(self, key):
        self.orders.append(key)
        self.db.order_events.append((self.table, key))
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def execute(self):
        if self.db.read_error:
            return Response(None, RuntimeError("read failed"))
        rows = self.db.rows.get(self.table, [])
        rows = [row for row in rows if all(
            (row.get(k) in v if isinstance(v, set) else row.get(k) == v)
            for k, v in self.filters.items()
            if not (self.db.ignore_transfer_filter and k == "transfer_id")
        )]
        for key in reversed(self.orders):
            rows = sorted(rows, key=lambda row: row.get(key))
        response = Response(rows[self.start:self.end + 1])
        self.db.select_count += 1
        if self.db.after_select:
            self.db.after_select(self.db, self.db.select_count)
        return response


class Database:
    def __init__(self, rows=None, read_error=False, after_select=None):
        self.rows, self.read_error, self.events = rows or {}, read_error, []
        self.after_select, self.select_count = after_select, 0
        self.order_events = []
        self.ignore_transfer_filter = False

    def table(self, name):
        return Query(self, name)


class PreviewClaimQuarantineInventoryTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 18, 12, tzinfo=timezone.utc)
        self.db = Database({
            "preview_claim_transfers": [
                {"id": "00000000-0000-0000-0000-000000000001", "draft_id": "draft-a", "memorial_id": "memorial-a", "generation": 2, "status": "quarantined", "claim_token": "claim-token-a",
                 "source_photo_count": 2, "created_at": "2026-12-18T09:00:00+00:00",
                 "updated_at": "2026-12-18T10:00:00+00:00", "committed_at": None},
                {"id": "00000000-0000-0000-0000-000000000002", "draft_id": "draft-b", "memorial_id": "memorial-b", "claim_token": "claim-token-b", "generation": 1, "status": "committed",
                 "source_photo_count": 1, "created_at": "2026-12-18T08:00:00+00:00",
                 "updated_at": "2026-12-18T08:30:00+00:00", "committed_at": "2026-12-18T08:30:00+00:00"}],
            "preview_claim_transfer_items": [
                {"transfer_id": "00000000-0000-0000-0000-000000000001", "photo_id": "photo-a", "source_storage_path": "draft/a.jpg", "mime_type": "image/jpeg", "byte_size": 100, "sort_order": 0, "status": "ambiguous", "destination_storage_path": "private/a.jpg"},
                {"transfer_id": "00000000-0000-0000-0000-000000000001", "photo_id": "photo-b", "source_storage_path": "draft/b.jpg", "mime_type": "image/jpeg", "byte_size": 200, "sort_order": 1, "status": "uploaded", "destination_storage_path": "private/b.jpg"}],
            "media_items": [{"storage_path": "private/b.jpg"}],
            "preview_drafts": [{"id": "draft-a", "claim_lease_generation": 2,
                "claim_lease_token": None, "claim_lease_expires_at": None, "claimed_at": None}]})

    def test_reconciles_journal_items_against_media_references(self):
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        item = report["transfers"][0]
        self.assertEqual(report["transfer_count"], 1)
        self.assertEqual(report["consistency_check"], "two_matching_reads")
        self.assertEqual(report["read_passes"], 2)
        self.assertEqual(item["item_counts"]["ambiguous"], 1)
        self.assertEqual(item["ambiguous_or_inflight_count"], 1)
        self.assertEqual(item["referenced_item_count"], 1)
        self.assertEqual(item["unreferenced_item_count"], 1)
        self.assertTrue(item["reference_check_complete"])
        self.assertEqual(item["unreferenced_action"], "manual_review_only")
        self.assertEqual(item["draft_state"], "lease_released")
        self.assertEqual(item["items"][0]["disposition"], "manual_review_upload_may_be_inflight")
        self.assertTrue(item["items"][1]["sql_referenced"])
        self.assertEqual(item["items"][1]["disposition"], "preserve_referenced")
        self.assertTrue(item["snapshot_complete"])
        self.assertEqual(item["snapshot_consistency"], "complete")
        self.assertEqual(item["item_identity_check"], "passed")
        self.assertEqual(item["generation_identity_check"], "passed")
        self.assertEqual(item["history_count"], 1)
        self.assertEqual(item["generation_position"], "latest")
        self.assertEqual(item["generation_status_consistency"], "consistent")
        self.assertTrue(item["reference_check_complete"])
        self.assertEqual(item["age_hours"], 2.0)
        self.assertFalse(report["deletion_performed"])
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])

    def test_missing_draft_never_turns_unreferenced_destinations_into_safe_cleanup(self):
        self.db.rows["preview_drafts"] = []
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        item = report["transfers"][0]
        self.assertEqual(item["draft_state"], "draft_missing")
        self.assertEqual(item["items"][0]["disposition"], "manual_review_upload_may_be_inflight")
        self.assertEqual(item["items"][1]["disposition"], "preserve_referenced")
        self.assertFalse(report["deletion_performed"])

    def test_uploaded_but_unreferenced_destination_stays_manual_review_without_storage_proof(self):
        self.db.rows["preview_claim_transfer_items"][0]["status"] = "uploaded"
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfers"][0]["items"][0]["disposition"],
                         "manual_review_unreferenced_no_storage_proof")

    def test_incomplete_journal_snapshot_is_explicit(self):
        self.db.rows["preview_claim_transfers"][0]["source_photo_count"] = 3
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertFalse(report["transfers"][0]["snapshot_complete"])
        self.assertEqual(report["transfers"][0]["snapshot_consistency"], "incomplete")
        self.assertFalse(report["transfers"][0]["reference_check_complete"])

    def test_read_failure_in_any_table_fails_closed(self):
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_READ_FAILED"):
            inventory_quarantined_preview_claim_transfers(Database(read_error=True), now=self.now)

    def test_invalid_item_state_fails_closed(self):
        self.db.rows["preview_claim_transfer_items"][0]["status"] = "deleted"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_ITEM_INVALID"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_invalid_destination_fails_closed(self):
        self.db.rows["preview_claim_transfer_items"][0]["destination_storage_path"] = None
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_DESTINATION_INVALID"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_rejects_naive_clock_and_unbounded_limit(self):
        with self.assertRaises(ValueError):
            inventory_quarantined_preview_claim_transfers(self.db, now=datetime(2026, 12, 18))
        with self.assertRaises(ValueError):
            inventory_quarantined_preview_claim_transfers(self.db, limit=10_001)

    def test_reads_only_journal_and_media_reference_tables(self):
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual({table for table, op in self.db.events if op == "select"},
                         {"preview_claim_transfers", "preview_claim_transfer_items", "media_items", "preview_drafts"})
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])

    def test_concurrent_reference_change_between_reads_fails_closed(self):
        def mutate_after_first_pass(db, select_count):
            if select_count == 5:
                db.rows["media_items"] = [
                    {"storage_path": "private/a.jpg"},
                    {"storage_path": "private/b.jpg"},
                ]
        db = Database(self.db.rows, after_select=mutate_after_first_pass)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_CONCURRENT_CHANGE"):
            inventory_quarantined_preview_claim_transfers(db, now=self.now)

    def test_item_transfer_identity_mismatch_fails_closed(self):
        self.db.ignore_transfer_filter = True
        self.db.rows["preview_claim_transfer_items"][0]["transfer_id"] = "unexpected-transfer"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_ITEM_IDENTITY_INVALID"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_duplicate_photo_identity_or_sort_order_fails_closed(self):
        self.db.rows["preview_claim_transfer_items"][1]["photo_id"] = self.db.rows["preview_claim_transfer_items"][0]["photo_id"]
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_ITEM_IDENTITY_INVALID"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_every_paginated_inventory_query_has_stable_ordering(self):
        inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        orders = self.db.order_events
        self.assertIn(("preview_claim_transfers", "id"), orders)
        self.assertIn(("preview_claim_transfers", "draft_id"), orders)
        self.assertIn(("preview_claim_transfers", "generation"), orders)
        self.assertIn(("preview_claim_transfer_items", "sort_order"), orders)
        self.assertIn(("preview_claim_transfer_items", "photo_id"), orders)
        self.assertIn(("media_items", "storage_path"), orders)
        self.assertIn(("preview_drafts", "id"), orders)

    def test_history_requires_fencing_token(self):
        row = dict(self.db.rows["preview_claim_transfers"][0])
        row.pop("claim_token")
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_HISTORY_INVALID"):
            _analyze_generation_history([row], [row])

    def test_observed_transfer_token_must_match_historical_fence(self):
        historical = dict(self.db.rows["preview_claim_transfers"][0])
        observed = dict(historical, claim_token="different-token")
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_HISTORY_FENCE_IDENTITY_INVALID"):
            _analyze_generation_history([historical], [observed])

    def test_duplicate_draft_generation_fails_closed(self):
        duplicate = dict(self.db.rows["preview_claim_transfers"][0])
        duplicate["id"] = "00000000-0000-0000-0000-000000000003"
        duplicate["memorial_id"] = "memorial-c"
        self.db.rows["preview_claim_transfers"].append(duplicate)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_GENERATION_CONFLICT"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)


    def test_quarantined_generation_is_compared_with_older_and_newer_history(self):
        self.db.rows["preview_claim_transfers"].extend([
            {"id": "transfer-new", "draft_id": "draft-a", "memorial_id": "memorial-new", "claim_token": "claim-token-new", "generation": 3, "status": "preparing", "source_photo_count": 1, "created_at": "2026-12-18T11:00:00+00:00", "updated_at": "2026-12-18T11:00:00+00:00", "committed_at": None},
            {"id": "transfer-old", "draft_id": "draft-a", "memorial_id": "memorial-old", "generation": 1, "status": "quarantined", "claim_token": "claim-token-old", "source_photo_count": 0, "created_at": "2026-12-18T07:00:00+00:00", "updated_at": "2026-12-18T07:30:00+00:00", "committed_at": None},
        ])
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["history_count"], 3)
        self.assertEqual(row["older_generation_count"], 1)
        self.assertEqual(row["newer_generation_count"], 1)
        self.assertEqual(row["latest_generation"], 3)
        self.assertEqual(row["newer_status_counts"]["preparing"], 1)
        self.assertEqual(row["generation_position"], "historical")
        self.assertEqual(row["generation_status_consistency"], "consistent")

    def test_incompatible_committed_before_quarantine_is_reported_without_action(self):
        self.db.rows["preview_claim_transfers"].append(
            {"id": "transfer-committed-old", "draft_id": "draft-a", "memorial_id": "memorial-old", "claim_token": "claim-token-old", "generation": 1, "status": "committed", "source_photo_count": 0, "created_at": "2026-12-18T07:00:00+00:00", "updated_at": "2026-12-18T07:30:00+00:00", "committed_at": "2026-12-18T07:30:00+00:00"}
        )
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["generation_status_consistency"], "incompatible")
        self.assertIn("committed_before_quarantined_generation", row["generation_status_issues"])
        self.assertTrue(row["review_only"])
        self.db.rows["preview_claim_transfer_items"][0]["status"] = "uploaded"
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        row = report["transfers"][0]
        self.assertEqual(row["items"][0]["disposition"], "manual_review_generation_history_conflict")
        self.assertFalse(report["state_mutation_performed"])

    def test_duplicate_journal_destinations_fail_closed(self):
        self.db.rows["preview_claim_transfer_items"][1]["destination_storage_path"] = "private/a.jpg"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_DESTINATION_CONFLICT"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)


if __name__ == "__main__":
    unittest.main(verbosity=2)
