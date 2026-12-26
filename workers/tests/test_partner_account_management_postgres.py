import os
import unittest
import uuid
from decimal import Decimal
import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]


class PartnerAccountManagementPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        cls.global_admin = uuid.uuid4()
        cls.operations_admin = uuid.uuid4()
        cls.user_one = uuid.uuid4()
        cls.user_two = uuid.uuid4()
        cls.admin_target = uuid.uuid4()
        with cls.db.cursor() as cur:
            users = [
                (cls.global_admin, "partner-global-admin@example.test"),
                (cls.operations_admin, "partner-operations-admin@example.test"),
                (cls.user_one, "partner-user-one@example.test"),
                (cls.user_two, "partner-user-two@example.test"),
                (cls.admin_target, "partner-admin-target@example.test"),
            ]
            cur.executemany(
                "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES (%s,%s,now(),'{}')",
                [(str(user_id), email) for user_id, email in users],
            )
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                   VALUES (%s,'admin','global','partner_global_test'),
                          (%s,'admin','operations','partner_ops_test'),
                          (%s,'admin','global','partner_target_test')""",
                (str(cls.global_admin), str(cls.operations_admin), str(cls.admin_target)),
            )
            cur.execute("UPDATE public.profiles SET role='admin' WHERE id=%s", (str(cls.admin_target),))
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            cls.plan_id = cur.fetchone()[0]

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def manage(self, partner_id, code, rate=Decimal("0.2000"), active=True, actor=None):
        with self.db.cursor() as cur:
            cur.execute("SELECT public.admin_manage_partner_account(%s,%s,%s,%s,%s)",
                        (str(actor or self.global_admin), str(partner_id), code, rate, active))
            return cur.fetchone()[0]

    def create_order(self, partner_id):
        order_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.orders(
                     id,user_id,plan_id,partner_id,status,amount_ars,commission_ars,
                     commission_rate_snapshot,mp_payment_id,mp_provider_status,paid_at
                   ) VALUES (%s,%s,%s,%s,'paid',50000,10000,0.2000,%s,'approved',now())""",
                (str(order_id), str(self.user_one), str(self.plan_id), str(partner_id), "mp-" + str(order_id)),
            )
        return order_id

    def test_create_update_suspend_reactivate_and_noop_are_audited(self):
        first = self.manage(self.user_one, "PARTNER-193-ONE")
        self.assertTrue(first["created"])
        self.assertTrue(first["changed"])
        updated = self.manage(self.user_one, "PARTNER-193-ONE-NEW", Decimal("0.2500"))
        self.assertTrue(updated["changed"])
        suspended = self.manage(self.user_one, "PARTNER-193-ONE-NEW", Decimal("0.2500"), False)
        self.assertFalse(suspended["active"])
        reactivated = self.manage(self.user_one, "PARTNER-193-ONE-NEW", Decimal("0.2500"), True)
        self.assertTrue(reactivated["active"])
        unchanged = self.manage(self.user_one, "PARTNER-193-ONE-NEW", Decimal("0.2500"), True)
        self.assertFalse(unchanged["changed"])
        with self.db.cursor() as cur:
            cur.execute("SELECT action,details->>'relationship_only' FROM public.admin_audit_events WHERE target_id=%s",
                        (str(self.user_one),))
            events = cur.fetchall()
            cur.execute("SELECT role FROM public.profiles WHERE id=%s", (str(self.user_one),))
            role = cur.fetchone()[0]
            cur.execute("SELECT partner_code,commission_rate,active FROM public.partner_accounts WHERE user_id=%s",
                        (str(self.user_one),))
            relation = cur.fetchone()
        self.assertCountEqual([row[0] for row in events], [
            "partner.account.created", "partner.account.updated",
            "partner.account.suspended", "partner.account.activated",
        ])
        self.assertTrue(all(row[1] == "true" for row in events))
        self.assertEqual(role, "user")
        self.assertEqual(relation, ("PARTNER-193-ONE-NEW", Decimal("0.2500"), True))

    def test_rejects_non_global_actors_missing_targets_and_admin_targets(self):
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_one, "PARTNER-OPS-FAIL", actor=self.operations_admin)
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_one, "PARTNER-USER-FAIL", actor=self.user_two)
        with self.assertRaises(psycopg2.Error):
            self.manage(uuid.uuid4(), "PARTNER-MISSING")
        with self.assertRaises(psycopg2.Error):
            self.manage(self.admin_target, "PARTNER-ADMIN-FAIL")

    def test_rejects_invalid_code_rate_and_duplicate_partner_code(self):
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_one, "x")
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_one, "PARTNER-INVALID-RATE", Decimal("1.0001"))
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_one, "PARTNER-INVALID-RATE", Decimal("-0.0001"))
        self.manage(self.user_one, "PARTNER-UNIQUE-CODE")
        with self.assertRaises(psycopg2.Error):
            self.manage(self.user_two, "PARTNER-UNIQUE-CODE")

    def test_suspended_partner_remains_available_for_admin_commission_settlement(self):
        self.manage(self.user_two, "000-PARTNER-193-SUSPENDED", active=True)
        order_id = self.create_order(self.user_two)
        self.manage(self.user_two, "000-PARTNER-193-SUSPENDED", active=False)
        with self.db.cursor() as cur:
            cur.execute("SELECT public.admin_list_partner_commission_dashboard(%s,0,0,0,%s)",
                        (str(self.global_admin), str(self.user_two)))
            dashboard = cur.fetchone()[0]
            cur.execute("SELECT public.admin_record_partner_commission_settlement(%s,%s,%s::uuid[],%s,NULL)",
                        (str(self.global_admin), str(self.user_two), [str(order_id)], "SUSPENDED-SETTLEMENT-193"))
            settlement = cur.fetchone()[0]
        self.assertIn(str(self.user_two), [row["id"] for row in dashboard["partners"]["items"]])
        partner = next(row for row in dashboard["partners"]["items"] if row["id"] == str(self.user_two))
        self.assertFalse(partner["active"])
        self.assertEqual([row["id"] for row in dashboard["eligibleOrders"]["items"]], [str(order_id)])
        self.assertEqual(settlement["item_count"], 1)
        self.assertEqual(settlement["total_ars"], 10000)

    def test_rpc_is_server_only(self):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT has_function_privilege('anon','public.admin_manage_partner_account(uuid,uuid,text,numeric,boolean)','EXECUTE'),
                          has_function_privilege('authenticated','public.admin_manage_partner_account(uuid,uuid,text,numeric,boolean)','EXECUTE'),
                          has_function_privilege('service_role','public.admin_manage_partner_account(uuid,uuid,text,numeric,boolean)','EXECUTE')"""
            )
            self.assertEqual(cur.fetchone(), (False, False, True))


if __name__ == "__main__":
    unittest.main()
