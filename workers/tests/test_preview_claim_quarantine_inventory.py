import unittest
from datetime import datetime, timezone
from workers.preview_claim_quarantine_inventory import inventory_quarantined_preview_claim_transfers


class Response:
    def __init__(self, data, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, db, table):
        self.db, self.table, self.filters = db, table, {}

    def select(self, _columns):
        self.db.events.append((self.table, "select"))
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def in_(self, key, values):
        self.filters[key] = set(values)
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
        response = Response(rows[self.start:self.end + 1])
        self.db.select_count += 1
        if self.db.after_select:
            self.db.after_select(self.db, self.db.select_count)
        return response


class Database:
    def __init__(self, rows=None, read_error=False, after_select=None):
        self.rows, self.read_error, self.events = rows or {}, read_error, []
        self.after_select, self.select_count = after_select, 0
        self.ignore_transfer_filter = False

    def table(self, name):
        return Query(self, name)


class PreviewClaimQuarantineInventoryTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 18, 12, tzinfo=timezone.utc)
        self.db = Database({
            "preview_claim_transfers": [
                {"id": "00000000-0000-0000-0000-000000000001", "draft_id": "draft-a", "memorial_id": "memorial-a", "generation": 2, "status": "quarantined",
                 "source_photo_count": 2, "created_at": "2026-12-18T09:00:00+00:00",
                 "updated_at": "2026-12-18T10:00:00+00:00"},
                {"id": "00000000-0000-0000-0000-000000000002", "draft_id": "draft-b", "memorial_id": "memorial-b", "generation": 1, "status": "committed",
                 "source_photo_count": 1, "created_at": "2026-12-18T08:00:00+00:00",
                 "updated_at": "2026-12-18T08:30:00+00:00"}],
            "preview_claim_transfer_items": [
                {"transfer_id": "00000000-0000-0000-0000-000000000001", "photo_id": "photo-a", "source_storage_path": "draft/a.jpg", "mime_type": "image/jpeg", "byte_size": 100, "sort_order": 0, "status": "ambiguous", "destination_storage_path": "private/a.jpg"},
                {"transfer_id": "00000000-0000-0000-0000-000000000001", "photo_id": "photo-b", "source_storage_path": "draft/b.jpg", "mime_type": "image/jpeg", "byte_size": 200, "sort_order": 1, "status": "uploaded", "destination_storage_path": "private/b.jpg"}],
            "media_items": [{"storage_path": "private/b.jpg"}]})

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
        self.assertTrue(item["snapshot_complete"])
        self.assertEqual(item["snapshot_consistency"], "complete")
        self.assertEqual(item["item_identity_check"], "passed")
        self.assertEqual(item["generation_identity_check"], "passed")
        self.assertTrue(item["reference_check_complete"])
        self.assertEqual(item["age_hours"], 2.0)
        self.assertFalse(report["deletion_performed"])
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])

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
                         {"preview_claim_transfers", "preview_claim_transfer_items", "media_items"})
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])

    def test_concurrent_reference_change_between_reads_fails_closed(self):
        def mutate_after_first_pass(db, select_count):
            if select_count == 3:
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

    def test_duplicate_draft_generation_fails_closed(self):
        duplicate = dict(self.db.rows["preview_claim_transfers"][0])
        duplicate["id"] = "00000000-0000-0000-0000-000000000003"
        duplicate["memorial_id"] = "memorial-c"
        self.db.rows["preview_claim_transfers"].append(duplicate)
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_GENERATION_CONFLICT"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_duplicate_journal_destinations_fail_closed(self):
        self.db.rows["preview_claim_transfer_items"][1]["destination_storage_path"] = "private/a.jpg"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_DESTINATION_CONFLICT"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)


if __name__ == "__main__":
    unittest.main(verbosity=2)
