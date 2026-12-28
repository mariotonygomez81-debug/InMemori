from __future__ import annotations

import hashlib
import os
import uuid
import unittest

import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]
CHECKS = (
    "auth_identity_absent",
    "profile_pii_removed",
    "memorial_content_removed_or_anonymized",
    "order_data_retained_or_redacted",
    "support_data_retained_or_redacted",
    "storage_objects_absent",
    "preview_claim_journal_preserved",
    "audit_trail_preserved",
)


class AccountDeletionProcessorPostgreSQLTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") != "1":
            raise RuntimeError("This suite requires the disposable full migration chain.")
        cls.connection = psycopg2.connect(DATABASE_URL)

    @classmethod
    def tearDownClass(cls):
        cls.connection.close()

    def test_full_data_treatment_preserves_business_rows_and_requires_all_eight_receipts(self):
        user_id, request_id, order_id, memorial_id, ticket_id = [str(uuid.uuid4()) for _ in range(5)]
        lease = str(uuid.uuid4())
        with self.connection:
            with self.connection.cursor() as cursor:
                cursor.execute("select set_config('request.jwt.claim.role','service_role',true)")
                cursor.execute("insert into auth.users(id,email) values (%s,%s)", (user_id, f"{user_id}@erase.test"))
                cursor.execute(
                    """insert into public.orders(id,user_id,plan_id,status,amount_ars,commission_ars,shipping_data,tracking_code,tracking_carrier,tracking_url)
                       select %s,%s,id,'draft',price_ars,0,'{"recipient":"Personal Data","address":"Private"}'::jsonb,
                         'TRACK-PRIVATE','Carrier','https://carrier.example/track/123'
                       from public.plans where slug='esencial'""",
                    (order_id, user_id),
                )
                cursor.execute(
                    """insert into public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft)
                       values (%s,%s,%s,%s,'person','Private story',false,true)""",
                    (memorial_id, user_id, order_id, f"erase-{memorial_id}"),
                )
                cursor.execute(
                    """insert into public.support_tickets(id,user_id,subject,category)
                       values (%s,%s,'Personal support subject','account')""",
                    (ticket_id, user_id),
                )
                cursor.execute(
                    """insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body)
                       values (%s,%s,'user','My private phone number is 555-1234')""",
                    (ticket_id, user_id),
                )
                cursor.execute(
                    """insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body)
                       values (%s,%s,'admin','Ya respondimos tu solicitud')""",
                    (ticket_id, user_id),
                )
                cursor.execute("update public.orders set status='pending_payment' where id=%s", (order_id,))
                cursor.execute("select id from public.user_notifications where user_id=%s order by id", (user_id,))
                notification_ids = [str(row[0]) for row in cursor.fetchall()]
                self.assertEqual(len(notification_ids), 2)
                cursor.execute(
                    """insert into public.account_deletion_requests
                       (id,user_id,requester_email_sha256,consent_version,status)
                       values (%s,%s,%s,'account-erasure-v1','approved')""",
                    (request_id, user_id, "a" * 64),
                )
                cursor.execute("select run_id,user_id,status from public.begin_account_deletion_run(%s,%s)", (request_id, lease))
                run_id, returned_user, initial_status = cursor.fetchone()
                self.assertEqual(str(returned_user), user_id)
                self.assertEqual(initial_status, "inventorying")
                cursor.execute("""create table if not exists public.partner_accounts(
                    user_id uuid primary key references public.profiles(id) on delete restrict,
                    partner_code text unique, commission_rate numeric(5,4), active boolean not null default true,
                    created_at timestamptz default now(), updated_at timestamptz default now())""")
                cursor.execute("insert into public.partner_accounts(user_id,partner_code,commission_rate,active) values(%s,'test_partner',0.2,true)", (user_id,))
                cursor.execute("select public.account_deletion_partner_accounts_available()")
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select run_id,user_id,status from public.begin_account_deletion_run(%s,%s)", (request_id, lease))
                manual_run_id, manual_user, manual_status = cursor.fetchone()
                self.assertIsNone(manual_run_id)
                self.assertEqual(str(manual_user), user_id)
                self.assertEqual(manual_status, "manual_review_required")
                cursor.execute("select status from public.account_deletion_requests where id=%s", (request_id,))
                self.assertEqual(cursor.fetchone()[0], "reviewing")
                cursor.execute("select status,lease_expires_at<=clock_timestamp() from public.account_deletion_processing_runs where request_id=%s", (request_id,))
                self.assertEqual(cursor.fetchone(), ("blocked", True))
                cursor.execute("select details->>'reason_code' from public.account_deletion_request_events where request_id=%s and event_type='manual_review_required'", (request_id,))
                self.assertEqual(cursor.fetchone()[0], "active_partner_relationship_requires_manual_review")
                cursor.execute("savepoint manual_review_fence")
                with self.assertRaises(psycopg2.Error):
                    cursor.execute("select public.lock_account_deletion_run_for_processing(%s,%s)", (run_id, lease))
                cursor.execute("rollback to savepoint manual_review_fence")
                cursor.execute("release savepoint manual_review_fence")
                cursor.execute("delete from public.partner_accounts where user_id=%s", (user_id,))
                cursor.execute("update public.account_deletion_requests set status='approved' where id=%s", (request_id,))
                resume_lease = str(uuid.uuid4())

                cursor.execute(
                    "select run_id,user_id,status from public.begin_account_deletion_run(%s,%s)",
                    (request_id, resume_lease),
                )
                run_id, returned_user, status = cursor.fetchone()
                self.assertEqual(str(returned_user), user_id)
                self.assertEqual(status, "inventorying")

                manifest = [
                    ("profiles", user_id),
                    ("orders", order_id),
                    ("memorials", memorial_id),
                    ("support_tickets", ticket_id),
                ]
                manifest.extend(("user_notifications", notification_id) for notification_id in notification_ids)
                cursor.execute(
                    "select id from public.support_ticket_messages where ticket_id=%s order by created_at,id",
                    (ticket_id,),
                )
                message_ids = [str(row[0]) for row in cursor.fetchall()]
                manifest.extend(("support_ticket_messages", message_id) for message_id in message_ids)
                for table, record_id in manifest:
                    item_key = hashlib.sha256(f"database|{table}|{record_id}".encode()).hexdigest()
                    cursor.execute(
                        """select public.register_account_deletion_manifest_item(
                           %s,%s,%s,'database',%s,%s,null,null,'owner_linked_database_row')""",
                        (run_id, resume_lease, item_key, table, record_id),
                    )
                cursor.execute(
                    "select public.seal_account_deletion_manifest(%s,%s,%s,%s)",
                    (run_id, resume_lease, "b" * 64, len(manifest)),
                )
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select public.mark_account_deletion_storage_cleaned(%s,%s)", (run_id, resume_lease))
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select public.remove_account_deletion_notifications(%s,%s)", (run_id, resume_lease))
                self.assertEqual(cursor.fetchone()[0], 2)

                cursor.execute("select public.apply_account_deletion_data_treatment(%s,%s)", (run_id, resume_lease))
                result = cursor.fetchone()[0]
                self.assertTrue(result["support_retained_redacted"])
                self.assertTrue(result["orders_retained"])
                cursor.execute("select count(*) from public.user_notifications where user_id=%s", (user_id,))
                self.assertEqual(cursor.fetchone()[0], 0)
                cursor.execute("update public.orders set amount_ars=amount_ars+1 where id=%s", (order_id,))
                cursor.execute("select public.verify_account_deletion_financial_records(%s)", (request_id,))
                self.assertFalse(cursor.fetchone()[0])

                # Auth is removed only after PII is scrubbed and the memorial has been removed.
                cursor.execute("delete from auth.users where id=%s", (user_id,))
                cursor.execute("select public.mark_account_deletion_auth_removed(%s,%s)", (run_id, resume_lease))
                self.assertTrue(cursor.fetchone()[0])

                # Completion remains blocked until all eight checks have fresh receipts.
                with self.assertRaises(psycopg2.Error):
                    cursor.execute("select public.complete_account_deletion_request(%s)", (request_id,))
                self.connection.rollback()

        # Rebuild a fresh fixture and exercise the successful eight-check path.
        with self.connection:
            with self.connection.cursor() as cursor:
                cursor.execute("select set_config('request.jwt.claim.role','service_role',true)")
                cursor.execute("insert into auth.users(id,email) values (%s,%s)", (user_id, f"{user_id}@erase.test"))
                cursor.execute(
                    """insert into public.orders(id,user_id,plan_id,status,amount_ars,commission_ars)
                       select %s,%s,id,'draft',price_ars,0 from public.plans where slug='esencial'""",
                    (order_id, user_id),
                )
                cursor.execute(
                    """insert into public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft)
                       values (%s,%s,%s,%s,'person','Private story',false,true)""",
                    (memorial_id, user_id, order_id, f"erase-{memorial_id}"),
                )
                cursor.execute(
                    """insert into public.support_tickets(id,user_id,subject,category)
                       values (%s,%s,'Private support subject','account')""",
                    (ticket_id, user_id),
                )
                cursor.execute(
                    """insert into public.support_ticket_messages(ticket_id,sender_id,sender_role,body)
                       values (%s,%s,'user','Private content')""",
                    (ticket_id, user_id),
                )
                cursor.execute(
                    """insert into public.account_deletion_requests
                       (id,user_id,requester_email_sha256,consent_version,status)
                       values (%s,%s,%s,'account-erasure-v1','approved')""",
                    (request_id, user_id, "c" * 64),
                )
                cursor.execute("select run_id from public.begin_account_deletion_run(%s,%s)", (request_id, lease))
                run_id = str(cursor.fetchone()[0])
                manifest = [
                    ("profiles", user_id), ("orders", order_id), ("memorials", memorial_id),
                    ("support_tickets", ticket_id),
                ]
                cursor.execute("select id from public.support_ticket_messages where ticket_id=%s", (ticket_id,))
                message_id = str(cursor.fetchone()[0])
                manifest.append(("support_ticket_messages", message_id))
                for table, record_id in manifest:
                    item_key = hashlib.sha256(f"database|{table}|{record_id}".encode()).hexdigest()
                    cursor.execute(
                        """select public.register_account_deletion_manifest_item(
                           %s,%s,%s,'database',%s,%s,null,null,'owner_linked_database_row')""",
                        (run_id, lease, item_key, table, record_id),
                    )
                cursor.execute("select public.seal_account_deletion_manifest(%s,%s,%s,%s)",
                               (run_id, lease, "d" * 64, len(manifest)))
                cursor.execute("select public.mark_account_deletion_storage_cleaned(%s,%s)", (run_id, lease))
                cursor.execute("select public.apply_account_deletion_data_treatment(%s,%s)", (run_id, lease))
                cursor.execute("select public.verify_account_deletion_financial_records(%s)", (request_id,))
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select count(*) from public.account_deletion_financial_snapshots where request_id=%s", (request_id,))
                self.assertEqual(cursor.fetchone()[0], 1)
                cursor.execute("delete from auth.users where id=%s", (user_id,))
                cursor.execute("select public.mark_account_deletion_auth_removed(%s,%s)", (run_id, lease))
                self.assertTrue(cursor.fetchone()[0])

                for code in CHECKS:
                    evidence = hashlib.sha256(f"{request_id}|{code}|verified".encode()).hexdigest()
                    cursor.execute(
                        "select public.record_account_deletion_verification(%s,%s,'pass',%s)",
                        (request_id, code, evidence),
                    )
                cursor.execute("select public.verify_account_deletion_run(%s,%s)", (run_id, lease))
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select public.complete_account_deletion_request(%s)", (request_id,))
                self.assertTrue(cursor.fetchone()[0])

                cursor.execute("select full_name,email,phone from public.profiles where id=%s", (user_id,))
                self.assertEqual(cursor.fetchone(), (None, None, None))
                cursor.execute("select count(*) from public.orders where id=%s", (order_id,))
                self.assertEqual(cursor.fetchone()[0], 1)
                cursor.execute("select shipping_data,tracking_code,tracking_carrier,tracking_url from public.orders where id=%s", (order_id,))
                self.assertEqual(cursor.fetchone(), (None, None, None, None))
                cursor.execute("select count(*) from public.memorials where id=%s", (memorial_id,))
                self.assertEqual(cursor.fetchone()[0], 0)
                cursor.execute("select subject from public.support_tickets where id=%s", (ticket_id,))
                self.assertEqual(cursor.fetchone()[0], "[solicitud anonimizada]")
                cursor.execute("select body from public.support_ticket_messages where ticket_id=%s", (ticket_id,))
                self.assertEqual(cursor.fetchone()[0], "[contenido anonimizado por solicitud de eliminación]")
                cursor.execute("select status from public.account_deletion_requests where id=%s", (request_id,))
                self.assertEqual(cursor.fetchone()[0], "completed")

    def test_approved_request_can_be_withdrawn_only_before_processor_run_exists(self):
        first_user, first_request, second_user, second_request = [str(uuid.uuid4()) for _ in range(4)]
        with self.connection:
            with self.connection.cursor() as cursor:
                cursor.execute("select set_config('request.jwt.claim.role','service_role',true)")
                for user_id in (first_user, second_user):
                    cursor.execute("insert into auth.users(id,email) values (%s,%s)", (user_id, f"{user_id}@withdraw.test"))
                for request_id, user_id in ((first_request, first_user), (second_request, second_user)):
                    cursor.execute(
                        """insert into public.account_deletion_requests
                           (id,user_id,requester_email_sha256,consent_version,status)
                           values (%s,%s,%s,'account-erasure-v1','approved')""",
                        (request_id, user_id, hashlib.sha256(user_id.encode()).hexdigest()),
                    )

                cursor.execute("select public.withdraw_account_deletion_request(%s,%s)", (first_user, first_request))
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute("select status from public.account_deletion_requests where id=%s", (first_request,))
                self.assertEqual(cursor.fetchone()[0], "withdrawn")
                cursor.execute(
                    "select details->>'withdrawal_stage',details->>'processing_started' "
                    "from public.account_deletion_request_events where request_id=%s and event_type='withdrawn'",
                    (first_request,),
                )
                self.assertEqual(cursor.fetchone(), ("approved", "false"))
                cursor.execute("savepoint withdrawn_begin")
                with self.assertRaises(psycopg2.Error):
                    cursor.execute(
                        "select run_id from public.begin_account_deletion_run(%s,%s)",
                        (first_request, str(uuid.uuid4())),
                    )
                cursor.execute("rollback to savepoint withdrawn_begin")
                cursor.execute("release savepoint withdrawn_begin")

                cursor.execute(
                    "select run_id,status from public.begin_account_deletion_run(%s,%s)",
                    (second_request, str(uuid.uuid4())),
                )
                run_id, run_status = cursor.fetchone()
                self.assertIsNotNone(run_id)
                self.assertEqual(run_status, "inventorying")
                cursor.execute("savepoint active_run_withdraw")
                with self.assertRaises(psycopg2.Error):
                    cursor.execute(
                        "select public.withdraw_account_deletion_request(%s,%s)",
                        (second_user, second_request),
                    )
                cursor.execute("rollback to savepoint active_run_withdraw")
                cursor.execute("release savepoint active_run_withdraw")
                cursor.execute("select status from public.account_deletion_requests where id=%s", (second_request,))
                self.assertEqual(cursor.fetchone()[0], "processing")
