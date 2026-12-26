import os
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]


class PartnerCommissionSettlementPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        cls.admin_id = uuid.uuid4()
        cls.non_admin_id = uuid.uuid4()
        cls.partner_id = uuid.uuid4()
        cls.other_partner_id = uuid.uuid4()
        with cls.db.cursor() as cur:
            cur.execute(
                """INSERT INTO auth.users(id,email,raw_user_meta_data)
                   VALUES (%s,'commission-admin@example.test','{}'),
                          (%s,'commission-user@example.test','{}'),
                          (%s,'commission-partner@example.test','{}'),
                          (%s,'commission-other@example.test','{}')""",
                tuple(map(str, (cls.admin_id, cls.non_admin_id, cls.partner_id, cls.other_partner_id))),
            )
            cur.execute(
                """INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate,active)
                   VALUES (%s,%s,0.20,true),(%s,%s,0.20,true)""",
                (
                    str(cls.partner_id), "SETTLE-" + str(cls.partner_id)[:8],
                    str(cls.other_partner_id), "SETTLE-" + str(cls.other_partner_id)[:8],
                ),
            )
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                   VALUES (%s,'admin','operations','commission_test')""",
                (str(cls.admin_id),),
            )
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            cls.plan_id = cur.fetchone()[0]

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def create_order(self, partner_id=None, commission=10000, verified=True, status="paid"):
        order_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.orders(
                     id,user_id,plan_id,partner_id,status,amount_ars,commission_ars,
                     commission_rate_snapshot,mp_payment_id,mp_provider_status,paid_at
                   ) VALUES (%s,%s,%s,%s,%s,50000,%s,0.2000,%s,%s,CASE WHEN %s THEN now() ELSE NULL END)""",
                (
                    str(order_id), str(self.non_admin_id), str(self.plan_id),
                    str(partner_id or self.partner_id), status, commission,
                    "mp-" + str(order_id) if verified else None,
                    "approved" if verified else "pending",
                    verified,
                ),
            )
        return order_id

    def record(self, partner_id, order_ids, reference="BANK-TRANSFER-001", actor_id=None, notes=None):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT public.admin_record_partner_commission_settlement(%s,%s,%s::uuid[],%s,%s)""",
                (
                    str(actor_id or self.admin_id), str(partner_id),
                    [str(value) for value in order_ids], reference, notes,
                ),
            )
            return cur.fetchone()[0]

    def test_verified_orders_are_recorded_atomically_with_snapshots_and_audit(self):
        first = self.create_order(commission=10000)
        second = self.create_order(commission=7000)
        result = self.record(self.partner_id, [first, second], notes="Transferencia confirmada")
        self.assertEqual(result["item_count"], 2)
        self.assertEqual(result["total_ars"], 17000)
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT total_ars,item_count,reference,notes,created_by
                   FROM public.partner_commission_settlements WHERE id=%s""",
                (result["settlement_id"],),
            )
            settlement_row = cur.fetchone()
            self.assertEqual(settlement_row[:4], (17000, 2, "BANK-TRANSFER-001", "Transferencia confirmada"))
            self.assertEqual(str(settlement_row[4]), str(self.admin_id))
            cur.execute(
                """SELECT count(*),sum(commission_ars),count(distinct provider_payment_id)
                   FROM public.partner_commission_settlement_items WHERE settlement_id=%s""",
                (result["settlement_id"],),
            )
            self.assertEqual(cur.fetchone(), (2, 17000, 2))
            cur.execute(
                """SELECT action,target_type,target_id,details->>'total_ars'
                   FROM public.admin_audit_events WHERE target_id=%s""",
                (result["settlement_id"],),
            )
            audit_row = cur.fetchone()
            self.assertEqual(audit_row[:2], ("partner.commission.settlement_recorded", "platform"))
            self.assertEqual(str(audit_row[2]), result["settlement_id"])
            self.assertEqual(audit_row[3], "17000")
            cur.execute("SELECT public.get_partner_commission_summary(%s)", (str(self.partner_id),))
            summary = cur.fetchone()[0]
            cur.execute(
                """SELECT count(*),coalesce(sum(amount_ars),0),coalesce(sum(commission_ars),0)
                   FROM public.orders
                   WHERE partner_id=%s AND status IN ('paid','queued_render','ready_to_print','printed','shipped')
                     AND paid_at IS NOT NULL AND mp_payment_id IS NOT NULL AND mp_provider_status='approved'""",
                (str(self.partner_id),),
            )
            paid_count, paid_sales, accrued = cur.fetchone()
            cur.execute("SELECT coalesce(sum(total_ars),0) FROM public.partner_commission_settlements WHERE partner_id=%s",
                        (str(self.partner_id),))
            settled = cur.fetchone()[0]
            self.assertEqual(summary["paid_order_count"], paid_count)
            self.assertEqual(summary["paid_sales_ars"], paid_sales)
            self.assertEqual(summary["accrued_commission_ars"], accrued)
            self.assertEqual(summary["settled_commission_ars"], settled)
            self.assertEqual(summary["pending_commission_ars"], max(accrued-settled, 0))

    def test_rejects_non_admin_unverified_wrong_partner_and_already_settled_orders(self):
        order_id = self.create_order()
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [order_id], actor_id=self.non_admin_id)
        with self.assertRaises(psycopg2.Error):
            self.record(self.other_partner_id, [order_id], reference="BANK-TRANSFER-002")
        unverified = self.create_order(verified=False, status="pending_payment")
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [unverified], reference="BANK-TRANSFER-003")
        self.record(self.partner_id, [order_id], reference="BANK-TRANSFER-004")
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [order_id], reference="BANK-TRANSFER-005")

    def test_rejects_duplicate_or_missing_order_ids_and_invalid_references(self):
        order_id = self.create_order()
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [order_id, order_id], reference="BANK-TRANSFER-006")
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [uuid.uuid4()], reference="BANK-TRANSFER-007")
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [order_id], reference="  ")
        with self.assertRaises(psycopg2.Error):
            self.record(self.partner_id, [order_id], reference="X" * 121)

    def test_settlement_ledger_is_append_only_and_server_only(self):
        order_id = self.create_order()
        result = self.record(self.partner_id, [order_id], reference="BANK-TRANSFER-008")
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT has_table_privilege('anon','public.partner_commission_settlements','SELECT'),
                          has_table_privilege('authenticated','public.partner_commission_settlement_items','SELECT'),
                          has_table_privilege('service_role','public.partner_commission_settlements','SELECT'),
                          has_function_privilege('authenticated',
                            'public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text)','EXECUTE'),
                          has_function_privilege('service_role',
                            'public.admin_record_partner_commission_settlement(uuid,uuid,uuid[],text,text)','EXECUTE')"""
            )
            self.assertEqual(cur.fetchone(), (False, False, True, False, True))
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "UPDATE public.partner_commission_settlements SET notes='tampered' WHERE id=%s",
                    (result["settlement_id"],),
                )
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "DELETE FROM public.partner_commission_settlement_items WHERE order_id=%s",
                    (str(order_id),),
                )

    def test_concurrent_attempts_cannot_settle_the_same_order_twice(self):
        order_id = self.create_order()
        barrier = Barrier(2)

        def attempt(reference):
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                barrier.wait(timeout=10)
                with connection.cursor() as cur:
                    cur.execute(
                        """SELECT public.admin_record_partner_commission_settlement(%s,%s,%s::uuid[],%s,NULL)""",
                        (str(self.admin_id), str(self.partner_id), [str(order_id)], reference),
                    )
                    return "recorded"
            except psycopg2.Error:
                return "rejected"
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(attempt, ["BANK-CONCURRENT-A", "BANK-CONCURRENT-B"]))
        self.assertCountEqual(results, ["recorded", "rejected"])
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT count(*) FROM public.partner_commission_settlement_items WHERE order_id=%s",
                (str(order_id),),
            )
            self.assertEqual(cur.fetchone()[0], 1)


    def test_dashboard_rpc_paginates_all_eligible_orders_and_excludes_settled_orders(self):
        settled_order = self.create_order(commission=9000)
        self.record(self.partner_id, [settled_order], reference="DASHBOARD-SETTLED-001")
        for index in range(51):
            self.create_order(commission=1000 + index)
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,0,0,0,%s)",
                (str(self.admin_id), str(self.partner_id)),
            )
            first = cur.fetchone()[0]
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,0,50,0,%s)",
                (str(self.admin_id), str(self.partner_id)),
            )
            second = cur.fetchone()[0]
        first_orders = first["eligibleOrders"]["items"]
        second_orders = second["eligibleOrders"]["items"]
        self.assertEqual(len(first_orders), 50)
        self.assertTrue(first["eligibleOrders"]["hasMore"])
        self.assertEqual(first["eligibleOrders"]["nextOffset"], 50)
        self.assertEqual(len(second_orders), 1)
        self.assertFalse(second["eligibleOrders"]["hasMore"])
        all_ids = {item["id"] for item in first_orders + second_orders}
        self.assertEqual(len(all_ids), 51)
        self.assertNotIn(str(settled_order), all_ids)

    def test_dashboard_rpc_paginates_settlement_history_and_partner_directory(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.partner_commission_settlements")
            settlement_offset = cur.fetchone()[0]
        for index in range(52):
            order_id = self.create_order(commission=2000 + index)
            self.record(self.partner_id, [order_id], reference=f"DASHBOARD-HISTORY-{uuid.uuid4().hex[:16]}")
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,0,0,%s,%s)",
                (str(self.admin_id), settlement_offset, str(self.partner_id)),
            )
            first = cur.fetchone()[0]
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,0,0,%s,%s)",
                (str(self.admin_id), settlement_offset + 50, str(self.partner_id)),
            )
            second = cur.fetchone()[0]
            cur.execute(
                "SELECT has_function_privilege('anon','public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid)','EXECUTE'),"
                "has_function_privilege('authenticated','public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid)','EXECUTE'),"
                "has_function_privilege('service_role','public.admin_list_partner_commission_dashboard(uuid,integer,integer,integer,uuid)','EXECUTE')"
            )
            grants = cur.fetchone()
        self.assertEqual(len(first["settlements"]["items"]), 50)
        self.assertTrue(first["settlements"]["hasMore"])
        self.assertEqual(first["settlements"]["nextOffset"], settlement_offset + 50)
        self.assertEqual(len(second["settlements"]["items"]), 2)
        self.assertFalse(second["settlements"]["hasMore"])
        self.assertEqual(grants, (False, False, True))
        with self.db.cursor() as cur:
            cur.execute(
                "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES (%s,%s,'{}')",
                (str(uuid.uuid4()), "commission-page-user-" + uuid.uuid4().hex + "@example.test"),
            )
            cur.execute("SELECT count(*) FROM public.partner_accounts WHERE active=true")
            initial_count = cur.fetchone()[0]
            for index in range(51):
                user_id = uuid.uuid4()
                cur.execute(
                    "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES (%s,%s,'{}')",
                    (str(user_id), f"commission-page-{user_id}@example.test"),
                )
                cur.execute(
                    "INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate,active) VALUES (%s,%s,0.20,true)",
                    (str(user_id), "PAGE-" + user_id.hex[:12]),
                )
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,0,0,0,%s)",
                (str(self.admin_id), str(self.partner_id)),
            )
            partners_first = cur.fetchone()[0]
            cur.execute(
                "SELECT public.admin_list_partner_commission_dashboard(%s,50,0,0,%s)",
                (str(self.admin_id), str(self.partner_id)),
            )
            partners_second = cur.fetchone()[0]
        self.assertEqual(len(partners_first["partners"]["items"]), 50)
        self.assertTrue(partners_first["partners"]["hasMore"])
        self.assertEqual(partners_first["partners"]["nextOffset"], 50)
        self.assertGreaterEqual(len(partners_second["partners"]["items"]), 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
