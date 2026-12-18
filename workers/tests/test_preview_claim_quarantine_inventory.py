import unittest
from datetime import datetime, timedelta, timezone

from workers.preview_claim_quarantine_inventory import inventory_quarantined_preview_claim_transfers


class Response:
    def __init__(self, data, error=None):
        self.data, self.error = data, error


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters = {}

    def select(self, _columns):
        self.db.events.append((self.table, "select"))
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def execute(self):
        if self.db.read_error:
            return Response(None, RuntimeError("read failed"))
        rows = self.db.rows.get(self.table, [])
        rows = [row for row in rows if all(row.get(k) == v for k, v in self.filters.items())]
        return Response(rows[self.start:self.end + 1])


class Database:
    def __init__(self, rows=None, read_error=False):
        self.rows = rows or {}
        self.read_error = read_error
        self.events = []

    def table(self, name):
        return Query(self, name)


class PreviewClaimQuarantineInventoryTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 18, 12, tzinfo=timezone.utc)
        self.db = Database({
            "preview_claim_transfers": [
                {"id": "transfer-a", "generation": 2, "status": "quarantined",
                 "source_photo_count": 2, "created_at": "2026-12-18T09:00:00+00:00",
                 "updated_at": "2026-12-18T10:00:00+00:00"},
                {"id": "transfer-committed", "generation": 1, "status": "committed",
                 "source_photo_count": 1, "created_at": "2026-12-18T08:00:00+00:00",
                 "updated_at": "2026-12-18T08:30:00+00:00"},
            ],
            "preview_claim_transfer_items": [
                {"transfer_id": "transfer-a", "status": "ambiguous"},
                {"transfer_id": "transfer-a", "status": "uploaded"},
            ],
        })

    def test_reports_only_quarantined_transfer_and_item_state_counts(self):
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(report["transfer_count"], 1)
        transfer = report["transfers"][0]
        self.assertEqual(transfer["transfer_id"], "transfer-a")
        self.assertEqual(transfer["item_counts"]["ambiguous"], 1)
        self.assertEqual(transfer["ambiguous_or_inflight_count"], 1)
        self.assertTrue(transfer["snapshot_complete"])
        self.assertEqual(transfer["age_hours"], 2.0)
        self.assertFalse(report["deletion_performed"])
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])

    def test_incomplete_journal_snapshot_is_explicit(self):
        self.db.rows["preview_claim_transfers"][0]["source_photo_count"] = 3
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertFalse(report["transfers"][0]["snapshot_complete"])

    def test_read_failure_fails_closed(self):
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_READ_FAILED"):
            inventory_quarantined_preview_claim_transfers(
                Database(read_error=True), now=self.now
            )

    def test_invalid_item_state_fails_closed(self):
        self.db.rows["preview_claim_transfer_items"][0]["status"] = "deleted"
        with self.assertRaisesRegex(RuntimeError, "PREVIEW_CLAIM_QUARANTINE_ITEM_INVALID"):
            inventory_quarantined_preview_claim_transfers(self.db, now=self.now)

    def test_rejects_naive_clock_and_unbounded_limit(self):
        with self.assertRaises(ValueError):
            inventory_quarantined_preview_claim_transfers(
                self.db, now=datetime(2026, 12, 18)
            )
        with self.assertRaises(ValueError):
            inventory_quarantined_preview_claim_transfers(self.db, limit=10_001)

    def test_reads_only_journal_tables_and_never_storage_or_mutation(self):
        report = inventory_quarantined_preview_claim_transfers(self.db, now=self.now)
        self.assertEqual(
            {table for table, operation in self.db.events if operation == "select"},
            {"preview_claim_transfers", "preview_claim_transfer_items"},
        )
        self.assertFalse(report["storage_inspection_performed"])
        self.assertFalse(report["state_mutation_performed"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
