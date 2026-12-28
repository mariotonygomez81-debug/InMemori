import os
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]


class PartnerCommissionExceptionAdjustmentPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        cls.admin_id = uuid.uuid4()
        cls.non_admin_id = uuid.uuid4()
        cls.partner_id = uuid.uuid4()
        with cls.db.cursor() as cur:
            cur.execute(
                """INSERT INTO auth.users(id,email,raw_user_meta_data)
                   VALUES (%s,'exception-admin@example.test','{}'),
                          (%s,'exception-user@example.test','{}'),
                          (%s,'exception-partner@example.test','{}')""",
                tuple(map(str, (cls.admin_id, cls.non_admin_id, cls.partner_id))),
            )
            cur.execute(
                """INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate,active)
                   VALUES (%s,%s,0.20,true)""",
                (str(cls.partner_id), "EXC-" + cls.partner_id.hex[:10]),
            )
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                   VALUES (%s,'admin','operations','commission_exception_test')""",
                (str(cls.admin_id),),
            )
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            cls.plan_id = cur.fetchone()[0]

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def create_order(self, commission=10000):
        order_id = uuid.uuid4()
        payment_id = "mp-" + order_id.hex
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.orders(
                     id,user_id,plan_id,partner_id,status,amount_ars,commission_ars,
                     commission_rate_snapshot,mp_payment_id,mp_provider_status,paid_at
                   ) VALUES (%s,%s,%s,%s,'paid',50000,%s,0.2000,%s,'approved',now())""",
                (str(order_id), str(self.non_admin_id), str(self.plan_id),
                 str(self.partner_id), commission, payment_id),
            )
        return order_id, payment_id

    def settle(self, order_id, reference=None):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT public.admin_record_partner_commission_settlement(%s,%s,%s::uuid[],%s,NULL)""",
                (str(self.admin_id), str(self.partner_id), [str(order_id)],
                 reference or "BANK-" + uuid.uuid4().hex[:16]),
            )
            return cur.fetchone()[0]

    def apply_exception(self, order_id, payment_id, status="refunded", event_id=None):
        provider_event_id = event_id or "evt-" + uuid.uuid4().hex
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT public.apply_verified_mercadopago_payment(
                     %s,%s,%s,%s,50000,'ARS',repeat('a',64))""",
                (provider_event_id, payment_id, str(order_id), status),
            )
            return cur.fetchone()[0], provider_event_id

    def case_for_event(self, event_id):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT c.id,c.order_id,c.partner_id,c.settlement_id,c.settled_commission_ars,c.provider_status
                   FROM public.partner_commission_exception_cases c
                   JOIN public.payment_webhook_events e ON e.id=c.payment_event_id
                   WHERE e.provider_event_id=%s""",
                (event_id,),
            )
            return cur.fetchone()

    def review(self, case_id, decision="adjustment_recorded", amount=3000,
               reason_code="partial_refund", reference="MP-REF-001", reason="Conciliación externa verificada",
               actor_id=None):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT public.admin_review_partner_commission_exception_case(
                     %s,%s,%s,%s,%s,%s,%s)""",
                (str(actor_id or self.admin_id), str(case_id), decision, amount,
                 reason_code, reference, reason),
            )
            return cur.fetchone()[0]

    def test_post_settlement_refund_event_creates_one_immutable_case(self):
        order_id, payment_id = self.create_order()
        settlement = self.settle(order_id)
        result, event_id = self.apply_exception(order_id, payment_id, "refunded")
        duplicate, _ = self.apply_exception(order_id, payment_id, "refunded", event_id)
        self.assertEqual(result["result"], "payment_exception")
        self.assertEqual(duplicate["result"], "duplicate")
        case = self.case_for_event(event_id)
        self.assertIsNotNone(case)
        self.assertEqual(str(case[1]), str(order_id))
        self.assertEqual(str(case[2]), str(self.partner_id))
        self.assertEqual(str(case[3]), settlement["settlement_id"])
        self.assertEqual(case[4:], (10000, "refunded"))

    def test_exception_before_settlement_creates_no_case_and_order_cannot_be_settled(self):
        order_id, payment_id = self.create_order()
        self.apply_exception(order_id, payment_id, "partially_refunded")
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT count(*) FROM public.partner_commission_exception_cases WHERE order_id=%s",
                (str(order_id),),
            )
            self.assertEqual(cur.fetchone()[0], 0)
        with self.assertRaises(psycopg2.Error):
            self.settle(order_id)

    def test_adjustment_review_is_separate_and_preserves_original_settlement(self):
        order_id, payment_id = self.create_order()
        settlement = self.settle(order_id)
        _, event_id = self.apply_exception(order_id, payment_id, "partially_refunded")
        case = self.case_for_event(event_id)
        result = self.review(case[0], amount=2500, reason_code="partial_refund")
        self.assertEqual(result["decision"], "adjustment_recorded")
        self.assertEqual(result["adjustment_ars"], 2500)
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT total_ars FROM public.partner_commission_settlements WHERE id=%s""",
                (settlement["settlement_id"],),
            )
            self.assertEqual(cur.fetchone()[0], 10000)
            cur.execute(
                """SELECT commission_ars FROM public.partner_commission_settlement_items WHERE order_id=%s""",
                (str(order_id),),
            )
            self.assertEqual(cur.fetchone()[0], 10000)
            cur.execute("SELECT commission_ars FROM public.orders WHERE id=%s", (str(order_id),))
            self.assertEqual(cur.fetchone()[0], 10000)
            cur.execute(
                """SELECT adjustment_ars,reason_code,reference FROM public.partner_commission_exception_adjustments
                   WHERE case_id=%s""",
                (str(case[0]),),
            )
            self.assertEqual(cur.fetchone(), (2500, "partial_refund", "MP-REF-001"))

    def test_no_adjustment_decision_requires_reason_and_writes_no_adjustment_row(self):
        order_id, payment_id = self.create_order()
        self.settle(order_id)
        _, event_id = self.apply_exception(order_id, payment_id, "charged_back")
        case = self.case_for_event(event_id)
        result = self.review(
            case[0], decision="no_adjustment_required", amount=None, reason_code=None,
            reference=None, reason="La disputa fue resuelta sin reversión de comisión",
        )
        self.assertEqual(result["decision"], "no_adjustment_required")
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.partner_commission_exception_adjustments WHERE case_id=%s", (str(case[0]),))
            self.assertEqual(cur.fetchone()[0], 0)

    def test_cumulative_adjustments_are_capped_and_each_case_can_be_reviewed_once(self):
        order_id, payment_id = self.create_order()
        self.settle(order_id)
        _, first_event = self.apply_exception(order_id, payment_id, "partially_refunded")
        _, second_event = self.apply_exception(order_id, payment_id, "charged_back")
        first_case = self.case_for_event(first_event)
        second_case = self.case_for_event(second_event)
        self.review(first_case[0], amount=7000, reference="MP-ADJ-7000")
        with self.assertRaises(psycopg2.Error):
            self.review(second_case[0], amount=4000, reference="MP-ADJ-4000")
        with self.assertRaises(psycopg2.Error):
            self.review(first_case[0], amount=1000, reference="MP-ADJ-DUPLICATE")

    def test_non_admin_is_rejected_and_review_tables_are_private_append_only(self):
        order_id, payment_id = self.create_order()
        self.settle(order_id)
        _, event_id = self.apply_exception(order_id, payment_id, "refunded")
        case = self.case_for_event(event_id)
        with self.assertRaises(psycopg2.Error):
            self.review(case[0], actor_id=self.non_admin_id)
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT has_table_privilege('anon','public.partner_commission_exception_cases','SELECT'),
                          has_table_privilege('authenticated','public.partner_commission_exception_adjustments','SELECT'),
                          has_function_privilege('authenticated',
                            'public.admin_review_partner_commission_exception_case(uuid,uuid,text,integer,text,text,text)','EXECUTE'),
                          has_function_privilege('service_role',
                            'public.admin_review_partner_commission_exception_case(uuid,uuid,text,integer,text,text,text)','EXECUTE')"""
            )
            self.assertEqual(cur.fetchone(), (False, False, False, True))
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "UPDATE public.partner_commission_exception_cases SET provider_status='approved' WHERE id=%s",
                    (str(case[0]),),
                )

    def test_concurrent_adjustments_cannot_exceed_the_order_commission_snapshot(self):
        order_id, payment_id = self.create_order()
        self.settle(order_id)
        _, first_event = self.apply_exception(order_id, payment_id, "partially_refunded")
        _, second_event = self.apply_exception(order_id, payment_id, "charged_back")
        first_case = self.case_for_event(first_event)
        second_case = self.case_for_event(second_event)
        barrier = Barrier(2)

        def attempt(case_id, reference):
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                barrier.wait(timeout=10)
                with connection.cursor() as cur:
                    cur.execute(
                        """SELECT public.admin_review_partner_commission_exception_case(
                             %s,%s,'adjustment_recorded',6000,'chargeback',%s,'Concurrent external adjustment')""",
                        (str(self.admin_id), str(case_id), reference),
                    )
                    return "recorded"
            except psycopg2.Error:
                return "rejected"
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(
                lambda pair: attempt(*pair),
                [(first_case[0], "MP-CONCURRENT-A"), (second_case[0], "MP-CONCURRENT-B")],
            ))
        self.assertCountEqual(outcomes, ["recorded", "rejected"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
