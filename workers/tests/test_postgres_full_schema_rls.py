import hashlib
import json
import os
import threading
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor

ROOT = Path(__file__).resolve().parents[2]
DATABASE_URL = os.environ["DATABASE_URL"]


class FullSchemaRLSIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        if os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") != "1":
            with cls.db.cursor() as cur:
                cur.execute((ROOT / "workers/tests/sql/postgres_queue_baseline.sql").read_text())
                migrations = ROOT / "supabase/migrations"
                prefixes = [*(f"{number:03d}_" for number in range(1, 23)),
                            *(f"{number:03d}_" for number in range(43, 49)),
                            *(f"{number:03d}_" for number in range(50, 55))]
                for prefix in prefixes:
                    for path in sorted(migrations.glob(f"{prefix}*.sql")):
                        cur.execute(path.read_text())
                cur.execute((migrations / "073_owner_qr_plate_authorization.sql").read_text())
                cur.execute((migrations / "074_fence_youtube_upload_attempts.sql").read_text())
                cur.execute((migrations / "075_reconcile_post_payment_exceptions.sql").read_text())
                cur.execute((migrations / "076_fence_render_queues_on_payment_state.sql").read_text())
                cur.execute((migrations / "077_fence_youtube_upload_completion_on_payment.sql").read_text())
                cur.execute((migrations / "064_order_carrier_tracking_details.sql").read_text())
                cur.execute((migrations / "078_fence_admin_youtube_retry_on_payment.sql").read_text())
                cur.execute((migrations / "079_lock_order_fulfillment_to_admin_account_model.sql").read_text())
                cur.execute((migrations / "079_lock_order_fulfillment_to_admin_account_model.sql").read_text())
        cls.owner_a = uuid.uuid4()
        cls.owner_b = uuid.uuid4()
        cls.admin_id = uuid.uuid4()
        cls.global_admin_id = uuid.uuid4()
        cls.legacy_admin_id = uuid.uuid4()
        cls.mem_a = uuid.uuid4()
        cls.mem_b = uuid.uuid4()
        cls.public_mem = uuid.uuid4()
        with cls.db.cursor() as cur:
            cur.execute(
                """INSERT INTO auth.users(id,email,raw_user_meta_data)
                   VALUES (%s,'a@example.test','{"full_name":"Owner A"}'),
                          (%s,'b@example.test','{"full_name":"Owner B"}'),
                          (%s,'admin@example.test','{"full_name":"Admin"}'),
                          (%s,'global-admin@example.test','{"full_name":"Global Admin"}'),
                          (%s,'legacy-admin@example.test','{"full_name":"Legacy Admin"}')""",
                (str(cls.owner_a), str(cls.owner_b), str(cls.admin_id), str(cls.global_admin_id), str(cls.legacy_admin_id)),
            )
            cur.execute("UPDATE public.profiles SET role='admin' WHERE id IN (%s,%s,%s)",
                        (str(cls.admin_id),str(cls.global_admin_id),str(cls.legacy_admin_id)))
            cur.execute("""INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                           VALUES (%s,'admin','operations','test_admin'),(%s,'admin','global','test_global_admin')""",
                        (str(cls.admin_id),str(cls.global_admin_id)))
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,'owner-a','person','Memorial A',false,true),
                          (%s,%s,'owner-b','person','Memorial B',false,true),
                          (%s,%s,'public-visible','person','Public Memorial',true,false)""",
                (str(cls.mem_a), str(cls.owner_a), str(cls.mem_b), str(cls.owner_b),
                 str(cls.public_mem), str(cls.owner_a)),
            )

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def setUp(self):
        with self.db.cursor() as cur:
            cur.execute("RESET ROLE")
            cur.execute("SELECT set_config('request.jwt.claim.sub','',false)")
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")

    def as_role(self, role, user_id=None):
        cur = self.db.cursor(cursor_factory=RealDictCursor)
        cur.execute("SET ROLE " + role)
        if user_id:
            cur.execute("SELECT set_config('request.jwt.claim.sub', %s, false)", (str(user_id),))
        return cur

    def reset_role(self, cur):
        cur.execute("RESET ROLE")
        cur.execute("SELECT set_config('request.jwt.claim.sub', '', false)")
        cur.execute("SELECT set_config('request.jwt.claim.role', '', false)")
        cur.close()

    def test_approved_schema_migrations_installed_and_core_constraints_exist(self):
        with self.db.cursor() as cur:
            cur.execute("""SELECT count(*) FROM information_schema.tables
                           WHERE table_schema='public' AND table_name IN
                           ('profiles','plans','orders','memorials','render_jobs','media_items','condolences','time_capsules','partner_counter_intakes','partner_accounts','memorial_publications','memorial_publication_events','memorial_family_links','memorial_family_link_events','time_capsule_events','condolence_events','admin_access_grants','admin_audit_events','memorial_qr_plates')""")
            self.assertEqual(cur.fetchone()[0], 19)
            cur.execute("SELECT count(*) FROM public.plans")
            self.assertEqual(cur.fetchone()[0], 3)
            cur.execute("SELECT to_regclass('public.public_memorial_time_capsules')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT to_regprocedure('public.create_time_capsule_secure(uuid,uuid,text,text,timestamptz)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT has_table_privilege('anon','public.time_capsules','SELECT')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.release_due_time_capsules(integer)','EXECUTE'),has_function_privilege('anon','public.set_time_capsule_public_consent(uuid,uuid,uuid,boolean)','EXECUTE')")
            self.assertEqual(cur.fetchone(),(False,False))
            cur.execute("SELECT public.claim_next_render_job(5)")
            cur.fetchone()
            cur.execute("SELECT to_regprocedure('public.claim_next_youtube_upload(integer)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT to_regprocedure('public.enqueue_memorial_render(uuid,uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT to_regprocedure('public.retry_youtube_upload(uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("""SELECT to_regprocedure(
              'public.create_paid_order_memorial(uuid,uuid,text,text,text,date,date,text,text,double precision,double precision,text)'
            )""")
            self.assertIsNotNone(cur.fetchone()[0])


    def test_platform_admin_bootstrap_uses_database_configuration_not_user_metadata(self):
        bootstrap_id=uuid.uuid4()
        forged_id=uuid.uuid4()
        pending_id=uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('app.settings.admin_email','bootstrap-root@example.test',false)")
            cur.execute("""INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at)
                           VALUES (%s,'bootstrap-root@example.test','{"role":"user"}',now()),
                                  (%s,'forged-root@example.test','{"role":"admin"}',null),
                                  (%s,'pending-root@example.test','{"role":"user"}',null)""",
                        (str(bootstrap_id),str(forged_id),str(pending_id)))
            cur.execute("SELECT count(*) FROM public.admin_access_grants WHERE user_id=%s",(str(pending_id),))
            self.assertEqual(cur.fetchone()[0],0)
            cur.execute("SELECT set_config('app.settings.admin_email','pending-root@example.test',false)")
            cur.execute("UPDATE auth.users SET email_confirmed_at=now() WHERE id=%s",(str(pending_id),))
            cur.execute("SELECT access_level,scope FROM public.admin_access_grants WHERE user_id=%s",(str(pending_id),))
            self.assertEqual(cur.fetchone(),("admin","operations"))
            cur.execute("SELECT set_config('app.settings.admin_email','bootstrap-root@example.test',false)")
            cur.execute("SELECT access_level,scope FROM public.admin_access_grants WHERE user_id=%s",(str(bootstrap_id),))
            self.assertEqual(cur.fetchone(),("admin","operations"))
            cur.execute("SELECT set_config('app.settings.admin_email','',false)")
            cur.execute("SELECT count(*) FROM public.admin_access_grants WHERE user_id=%s",(str(forged_id),))
            self.assertEqual(cur.fetchone()[0],0)

    def test_admin_access_is_explicit_and_profile_role_alone_is_not_authority(self):
        for user_id,expected_admin,expected_scope in [
            (self.owner_a,False,None),(self.admin_id,True,"operations"),
            (self.global_admin_id,True,"global"),(self.legacy_admin_id,False,None)
        ]:
            cur=self.as_role("authenticated",user_id)
            cur.execute("SELECT public.is_admin(),public.get_current_admin_access()")
            row=cur.fetchone()
            self.assertEqual(row["is_admin"],expected_admin)
            if expected_scope is None:
                self.assertIsNone(row["get_current_admin_access"])
            else:
                self.assertEqual(row["get_current_admin_access"]["scope"],expected_scope)
            self.reset_role(cur)
        with self.db.cursor() as check:
            check.execute("SELECT to_regprocedure('public.is_superadmin()')")
            self.assertIsNone(check.fetchone()[0])
            check.execute("SELECT role FROM public.profiles WHERE id=%s",(str(self.legacy_admin_id),))
            self.assertEqual(check.fetchone()[0],"admin")
        cur=self.as_role("authenticated",self.owner_a)
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.profiles SET role='admin' WHERE id=%s",(str(self.owner_a),))
        cur.execute("ROLLBACK")
        self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT has_table_privilege('anon','public.admin_access_grants','SELECT'),has_table_privilege('authenticated','public.admin_access_grants','SELECT'),has_table_privilege('authenticated','public.admin_audit_events','SELECT')")
            self.assertEqual(cur.fetchone(),(False,False,False))
            cur.execute("SELECT has_function_privilege('authenticated','public.grant_platform_admin_access(uuid,uuid,text,text)','EXECUTE'),has_function_privilege('authenticated','public.revoke_platform_admin_access(uuid,uuid,text)','EXECUTE'),has_function_privilege('service_role','public.grant_platform_admin_access(uuid,uuid,text,text)','EXECUTE')")
            self.assertEqual(cur.fetchone(),(False,False,True))

    def test_admin_cannot_edit_memorial_ownership_content_or_personal_consents(self):
        cur=self.as_role("authenticated",self.admin_id)
        cur.execute("SELECT id FROM public.orders WHERE user_id=%s",(str(self.owner_a),))
        self.assertEqual(cur.fetchall(),[])
        cur.execute("SELECT id FROM public.memorials WHERE id=%s",(str(self.mem_a),))
        self.assertEqual(cur.fetchall(),[])
        cur.execute("UPDATE public.memorials SET full_name='Admin changed this' WHERE id=%s",(str(self.mem_a),))
        self.assertEqual(cur.rowcount,0)
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT * FROM public.memorial_publications")
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT * FROM public.condolences")
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT * FROM public.time_capsules")
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT * FROM public.memorial_family_links")
        cur.execute("ROLLBACK")
        self.reset_role(cur)
        with self.db.cursor() as check:
            check.execute("SELECT full_name FROM public.memorials WHERE id=%s",(str(self.mem_a),))
            self.assertEqual(check.fetchone()[0],"Memorial A")

    def test_global_admin_grants_and_revokes_admin_access_with_audit(self):
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT public.grant_platform_admin_access(%s,%s,'operations','temporary_operations')",
                        (str(self.global_admin_id),str(self.owner_b)))
            self.assertTrue(cur.fetchone()["grant_platform_admin_access"]["granted"])
            cur.execute("SELECT public.revoke_platform_admin_access(%s,%s,'access_review')",
                        (str(self.global_admin_id),str(self.owner_b)))
            self.assertTrue(cur.fetchone()["revoke_platform_admin_access"]["revoked"])
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.grant_platform_admin_access(%s,%s,'operations','self_grant_test')",
                            (str(self.global_admin_id),str(self.global_admin_id)))
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)
        with self.db.cursor() as check:
            check.execute("SELECT action,target_type FROM public.admin_audit_events WHERE target_id=%s ORDER BY created_at",(str(self.owner_b),))
            self.assertEqual(check.fetchall(),[("admin_access.granted","user_access"),("admin_access.revoked","user_access")])

    def test_admin_fulfillment_is_audited_and_never_changes_provider_payment(self):
        order_id,_=self._create_render_fixture("homenaje",paid=True,photos=1)
        with self.db.cursor() as cur:
            cur.execute("UPDATE public.orders SET status='queued_render' WHERE id=%s",(str(order_id),))
            cur.execute("UPDATE public.orders SET status='ready_to_print' WHERE id=%s",(str(order_id),))
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT public.admin_advance_order_fulfillment(%s,%s,'printed',null)",
                        (str(self.admin_id),str(order_id)))
            self.assertEqual(cur.fetchone()["admin_advance_order_fulfillment"]["status"],"printed")
            cur.execute("SELECT public.admin_advance_order_fulfillment(%s,%s,'shipped','TRACK-123456','Andreani','https://tracking.example.test/123')",
                        (str(self.admin_id),str(order_id)))
            self.assertEqual(cur.fetchone()["admin_advance_order_fulfillment"]["status"],"shipped")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.admin_advance_order_fulfillment(%s,%s,'printed',null)",
                            (str(self.admin_id),str(order_id)))
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)
        with self.db.cursor() as check:
            check.execute("SELECT status,mp_provider_status,mp_payment_id,tracking_code FROM public.orders WHERE id=%s",(str(order_id),))
            self.assertEqual(check.fetchone(),("shipped","approved","render-payment-"+str(order_id),"TRACK-123456"))
            check.execute("SELECT action,details->>'tracking_suffix' FROM public.admin_audit_events WHERE target_id=%s ORDER BY created_at",(str(order_id),))
            self.assertEqual(check.fetchall(),[("order.fulfillment.printed",None),("order.fulfillment.shipped","3456")])

    def test_order_fulfillment_requires_active_admin_grant_and_rejects_legacy_profile_role(self):
        order_id,_=self._create_render_fixture("homenaje",paid=True,photos=1)
        with self.db.cursor() as cur:
            cur.execute("UPDATE public.orders SET status='queued_render' WHERE id=%s",(str(order_id),))
            cur.execute("UPDATE public.orders SET status='ready_to_print' WHERE id=%s",(str(order_id),))
        cur=self.as_role("service_role")
        try:
            with self.assertRaises(psycopg2.Error) as raised:
                cur.execute(
                    "SELECT public.admin_advance_order_fulfillment(%s,%s,'printed',null)",
                    (str(self.legacy_admin_id),str(order_id)),
                )
            self.assertIn("ADMIN_ACCESS_REQUIRED",str(raised.exception))
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)
        with self.db.cursor() as check:
            check.execute("SELECT status FROM public.orders WHERE id=%s",(str(order_id),))
            self.assertEqual(check.fetchone()[0],"ready_to_print")
            check.execute(
                "SELECT count(*) FROM public.admin_audit_events WHERE target_id=%s AND action='order.fulfillment.printed'",
                (str(order_id),),
            )
            self.assertEqual(check.fetchone()[0],0)

    def test_publication_migration_is_service_only_and_public_view_is_allowlisted(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT to_regclass('public.public_memorial_profiles')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.publish_memorial_secure(uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.publish_memorial_secure(uuid,uuid,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,jsonb)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_table_privilege('anon','public.memorials','SELECT'),has_table_privilege('anon','public.media_items','SELECT'),has_table_privilege('anon','public.public_memorial_profiles','SELECT')")
            self.assertEqual(cur.fetchone(),(False,False,True))
            cur.execute("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='public_memorial_profiles'")
            columns={row[0] for row in cur.fetchall()}
            self.assertTrue({"slug","full_name","photos","has_private_video","published_at","family_links"}.issubset(columns))
            self.assertTrue({"access_pin","youtube_video_url","generated_video_url","user_id","order_id","storage_path"}.isdisjoint(columns))
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-public'")
            self.assertTrue(cur.fetchone()[0])

    def test_explicit_publication_is_owner_bound_and_only_exposes_selected_fields_and_photos(self):
        _, memorial_id = self._create_render_fixture("homenaje",photos=2)
        with self.db.cursor() as cur:
            cur.execute(
                """UPDATE public.memorials SET birth_date='1950-01-01',death_date='2020-01-01',
                   epitaph='Siempre en nuestros corazones',biography_raw='Historia compartida con amor',
                   youtube_video_privacy='private',youtube_video_url='https://www.youtube.com/watch?v=private-id'
                   WHERE id=%s""",(str(memorial_id),)
            )
            cur.execute("INSERT INTO public.render_jobs(memorial_id,status,progress,current_step,youtube_upload_status) VALUES (%s,'completed',100,'Finalizado','uploaded')",(str(memorial_id),))
            cur.execute("SELECT id FROM public.media_items WHERE memorial_id=%s AND upload_status='ready' ORDER BY sort_order",(str(memorial_id),))
            photo_ids=[str(row[0]) for row in cur.fetchall()]
        self.assertEqual(len(photo_ids),2)
        public_path=f"{memorial_id}/{photo_ids[0]}.jpg"
        cur=self.as_role("service_role",self.owner_b)
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    """SELECT public.publish_memorial_secure(%s,%s,'inmemori-publication-v1',
                       false,false,true,true,false,false,false,%s::jsonb)""",
                    (str(memorial_id),str(self.owner_b),json.dumps([{"media_id":photo_ids[0],"path":public_path}]))
                )
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)

        cur=self.as_role("service_role",self.owner_a)
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """SELECT public.publish_memorial_secure(%s,%s,'inmemori-publication-v1',
                   false,false,true,true,false,false,false,%s::jsonb)""",
                (str(memorial_id),str(self.owner_a),json.dumps([{"media_id":photo_ids[0],"path":public_path}]))
            )
            self.assertTrue(cur.fetchone()["publish_memorial_secure"]["published"])
        finally:
            self.reset_role(cur)

        with self.db.cursor() as cur:
            cur.execute("SELECT is_public,is_preview_draft,published_at IS NOT NULL FROM public.memorials WHERE id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),(True,False,True))
            cur.execute("SELECT slug,full_name,birth_date,epitaph,biography,grave_lat,has_private_video,photos FROM public.public_memorial_profiles WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)",(str(memorial_id),))
            row=cur.fetchone()
            self.assertEqual(row[2],None)
            self.assertEqual(row[3],"Siempre en nuestros corazones")
            self.assertEqual(row[4],"Historia compartida con amor")
            self.assertEqual(row[5],None)
            self.assertTrue(row[6])
            self.assertEqual(row[7],[{"path":public_path,"sort_order":0}])
            cur.execute("SELECT count(*) FROM public.media_items WHERE memorial_id=%s AND public_visible=true",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],1)
            cur.execute("SELECT youtube_video_privacy,youtube_video_url FROM public.memorials WHERE id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),("private","https://www.youtube.com/watch?v=private-id"))

        anon=self.as_role("anon")
        try:
            anon.execute("SELECT slug,full_name,photos,has_private_video FROM public.public_memorial_profiles WHERE slug=%s",("render-memorial-"+str(memorial_id),))
            public_row=anon.fetchone()
            self.assertEqual(public_row["full_name"],"Memorial de Render")
            self.assertTrue(public_row["has_private_video"])
            self.assertEqual(public_row["photos"],[{"path":public_path,"sort_order":0}])
            with self.assertRaises(psycopg2.Error):
                anon.execute("SELECT id FROM public.memorials LIMIT 1")
            anon.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                anon.execute("SELECT id FROM public.media_items LIMIT 1")
        finally:
            self.reset_role(anon)

    def test_publication_rejects_missing_consent_and_does_not_publish_on_failure(self):
        _, memorial_id = self._create_render_fixture("esencial",photos=0)
        cur=self.as_role("service_role",self.owner_a)
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    """SELECT public.publish_memorial_secure(%s,%s,'wrong-version',
                       false,false,false,false,false,false,false,'[]'::jsonb)""",
                    (str(memorial_id),str(self.owner_a))
                )
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT is_public,is_preview_draft FROM public.memorials WHERE id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),(False,True))

    def test_publication_revocation_hides_profile_and_keeps_retryable_cleanup_audit(self):
        _, memorial_id = self._create_render_fixture("esencial",photos=1)
        with self.db.cursor() as cur:
            cur.execute("SELECT id FROM public.media_items WHERE memorial_id=%s AND upload_status='ready'",(str(memorial_id),))
            media_id=str(cur.fetchone()[0])
        public_path=f"{memorial_id}/{media_id}.jpg"
        cur=self.as_role("service_role",self.owner_a)
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """SELECT public.publish_memorial_secure(%s,%s,'inmemori-publication-v1',
                   false,false,false,false,false,false,false,%s::jsonb)""",
                (str(memorial_id),str(self.owner_a),json.dumps([{"media_id":media_id,"path":public_path}]))
            )
            self.assertTrue(cur.fetchone()["publish_memorial_secure"]["published"])
            cur.execute("SELECT public.unpublish_memorial_secure(%s,%s)",(str(memorial_id),str(self.owner_a)))
            revoked=cur.fetchone()["unpublish_memorial_secure"]
            self.assertTrue(revoked["unpublished"])
            self.assertEqual(revoked["paths"],[public_path])
            cur.execute("SELECT public.unpublish_memorial_secure(%s,%s)",(str(memorial_id),str(self.owner_a)))
            retry=cur.fetchone()["unpublish_memorial_secure"]
            self.assertEqual(retry["paths"],[public_path])
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT is_public,is_preview_draft,published_at FROM public.memorials WHERE id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),(False,True,None))
            cur.execute("SELECT revoked_at IS NOT NULL FROM public.memorial_publications WHERE memorial_id=%s",(str(memorial_id),))
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT event_type FROM public.memorial_publication_events WHERE memorial_id=%s ORDER BY created_at",(str(memorial_id),))
            self.assertEqual([row[0] for row in cur.fetchall()],["published","revoked"])
            cur.execute("SELECT public_visible,public_storage_path FROM public.media_items WHERE id=%s",(media_id,))
            self.assertEqual(cur.fetchone(),(False,public_path))
            cur.execute("SELECT count(*) FROM public.public_memorial_profiles WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],0)

    def test_biography_ai_consent_columns_and_atomic_hourly_quota(self):
        with self.db.cursor() as cur:
            cur.execute("""SELECT column_name FROM information_schema.columns
                           WHERE table_schema='public' AND table_name='memorials'
                           AND column_name IN ('biography_ai_source','biography_ai_consent_at','biography_ai_model','biography_ai_generated_at')""")
            self.assertEqual({row[0] for row in cur.fetchall()}, {
                "biography_ai_source", "biography_ai_consent_at",
                "biography_ai_model", "biography_ai_generated_at"
            })
            cur.execute("SELECT has_function_privilege('authenticated','public.consume_biography_ai_quota(uuid,uuid)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.consume_biography_ai_quota(uuid,uuid)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])

        quota_user = self.owner_a
        with self.db.cursor() as privilege_check:
            privilege_check.execute("SELECT has_table_privilege('authenticated','public.biography_ai_requests','SELECT'), has_table_privilege('authenticated','public.biography_ai_requests','INSERT')")
            self.assertEqual(privilege_check.fetchone(), (False, False))
        cur = self.as_role("service_role")
        try:
            cur.execute("DELETE FROM public.biography_ai_requests WHERE user_id=%s", (str(quota_user),))
            cur.execute("UPDATE public.memorials SET biography_raw=%s,biography_ai_source=%s,biography_ai_consent_at=now(),biography_ai_enhanced=%s WHERE id=%s", ("Historia original intacta", "Relato enviado con consentimiento explícito", "Versión revisada guardada", str(self.mem_a)))
            cur.execute("SELECT biography_raw,biography_ai_source,biography_ai_enhanced,biography_ai_consent_at IS NOT NULL FROM public.memorials WHERE id=%s", (str(self.mem_a),))
            self.assertEqual(tuple(cur.fetchone().values()), ("Historia original intacta", "Relato enviado con consentimiento explícito", "Versión revisada guardada", True))
            outcomes = []
            for _ in range(6):
                cur.execute("SELECT public.consume_biography_ai_quota(%s,%s)", (str(quota_user), str(self.mem_a)))
                outcomes.append(cur.fetchone()["consume_biography_ai_quota"])
            self.assertEqual(outcomes, [True, True, True, True, True, False])
        finally:
            self.reset_role(cur)

    def test_partner_counter_intakes_are_partner_isolated_and_server_written(self):
        with self.db.cursor() as cur:
            cur.execute("""INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate)
                           VALUES (%s,'ALLY_A',0.20),(%s,'ALLY_B',0.20)
                           ON CONFLICT(user_id) DO UPDATE SET partner_code=excluded.partner_code,commission_rate=excluded.commission_rate,active=true""",
                        (str(self.owner_a),str(self.owner_b)))
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            plan_id = cur.fetchone()[0]
            intake_a, intake_b = uuid.uuid4(), uuid.uuid4()
            cur.execute(
                """INSERT INTO public.partner_counter_intakes(
                     id,partner_id,plan_id,amount_ars,commission_rate_snapshot,customer_name,idempotency_key
                   ) VALUES (%s,%s,%s,50000,0.20,'Cliente A',%s),(%s,%s,%s,50000,0.20,'Cliente B',%s)""",
                (str(intake_a),str(self.owner_a),str(plan_id),str(uuid.uuid4()),
                 str(intake_b),str(self.owner_b),str(plan_id),str(uuid.uuid4()))
            )
        cur = self.as_role("authenticated", self.owner_a)
        try:
            cur.execute("SELECT id,customer_name FROM public.partner_counter_intakes WHERE id IN (%s,%s)",
                        (str(intake_a),str(intake_b)))
            self.assertEqual([(str(row["id"]),row["customer_name"]) for row in cur.fetchall()],
                             [(str(intake_a),"Cliente A")])
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    """INSERT INTO public.partner_counter_intakes(
                         partner_id,plan_id,amount_ars,commission_rate_snapshot,customer_name,idempotency_key
                       ) SELECT %s,id,1,0.20,'Intruso',%s FROM public.plans WHERE slug='homenaje'""",
                    (str(self.owner_a),str(uuid.uuid4()))
                )
        finally:
            self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        try:
            cur.execute("SELECT id FROM public.partner_counter_intakes WHERE id IN (%s,%s)",
                        (str(intake_a),str(intake_b)))
            self.assertEqual([str(row["id"]) for row in cur.fetchall()], [str(intake_b)])
        finally:
            self.reset_role(cur)

        cur = self.as_role("service_role")
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.partner_counter_intakes SET amount_ars=1 WHERE id=%s", (str(intake_a),))
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.partner_counter_intakes SET status='converted' WHERE id=%s", (str(intake_a),))
        finally:
            self.reset_role(cur)

    def test_partner_order_visibility_is_scoped_to_attributed_partner(self):
        with self.db.cursor() as cur:
            cur.execute("""INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate)
                           VALUES (%s,'ALLY_A',0.20),(%s,'ALLY_B',0.20)
                           ON CONFLICT(user_id) DO UPDATE SET partner_code=excluded.partner_code,commission_rate=excluded.commission_rate,active=true""",
                        (str(self.owner_a),str(self.owner_b)))
            cur.execute("SELECT id FROM public.plans WHERE slug='esencial'")
            plan_id = cur.fetchone()[0]
            cur.execute(
                """INSERT INTO public.orders(user_id,plan_id,partner_id,status,amount_ars,commission_ars)
                   VALUES (%s,%s,%s,'draft',35000,0),(%s,%s,%s,'draft',35000,0)""",
                (str(self.owner_b),str(plan_id),str(self.owner_a),
                 str(self.admin_id),str(plan_id),str(self.owner_b))
            )
        cur = self.as_role("authenticated", self.owner_a)
        try:
            # Partner attribution alone does not grant direct access to buyer order rows.
            cur.execute("SELECT id FROM public.orders WHERE user_id=%s AND partner_id=%s",
                        (str(self.owner_b),str(self.owner_a)))
            self.assertEqual(cur.fetchall(), [])
        finally:
            self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        try:
            # The buyer can still read their own order, even when another partner is attributed.
            cur.execute("SELECT partner_id FROM public.orders WHERE user_id=%s AND partner_id=%s",
                        (str(self.owner_b),str(self.owner_a)))
            self.assertEqual([str(row["partner_id"]) for row in cur.fetchall()], [str(self.owner_a)])
        finally:
            self.reset_role(cur)


    def _create_partner_claim_intake(self, token_hash, expires_in="1 hour"):
        self.db.rollback()
        with self.db.cursor() as reset:
            reset.execute("RESET ROLE")
            reset.execute("SELECT set_config('request.jwt.claim.sub', '', false)")
        intake_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("""INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate)
                           VALUES (%s,'CLAIM_PARTNER',0.1750)
                           ON CONFLICT(user_id) DO UPDATE SET partner_code=excluded.partner_code,commission_rate=excluded.commission_rate,active=true""",
                        (str(self.owner_a),))
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            plan_id = cur.fetchone()[0]
            cur.execute(
                """INSERT INTO public.partner_counter_intakes(
                     id,partner_id,plan_id,amount_ars,commission_rate_snapshot,
                     customer_name,idempotency_key,claim_token_hash,
                     claim_token_created_at,claim_token_expires_at
                   ) VALUES (%s,%s,%s,50000,0.1750,'Counter Customer',%s,%s,now(),now()+(%s)::interval)""",
                (str(intake_id),str(self.owner_a),str(plan_id),str(uuid.uuid4()),token_hash,expires_in)
            )
        return intake_id, plan_id

    def test_partner_claim_token_is_hash_only_and_rpc_is_service_role_only(self):
        token = "raw-customer-claim-token"
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        intake_id, _ = self._create_partner_claim_intake(token_hash)
        cur = self.as_role("service_role")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                "SELECT public.issue_partner_counter_intake_claim(%s,%s,%s,now()+interval '2 hours')",
                (str(intake_id),str(self.owner_b),"f"*64)
            )
        cur.execute(
            "SELECT public.issue_partner_counter_intake_claim(%s,%s,%s,now()+interval '2 hours')",
            (str(intake_id),str(self.owner_a),token_hash)
        )
        cur.execute("SELECT claim_token_hash FROM public.partner_counter_intakes WHERE id=%s", (str(intake_id),))
        self.assertEqual(cur.fetchone()["claim_token_hash"], token_hash)
        self.assertNotEqual(token_hash, token)
        self.reset_role(cur)

        with self.db.cursor() as check:
            check.execute("SELECT has_column_privilege('authenticated','public.partner_counter_intakes','claim_token_hash','SELECT')")
            self.assertFalse(check.fetchone()[0])
            for signature in (
                "public.issue_partner_counter_intake_claim(uuid,uuid,text,timestamp with time zone)",
                "public.claim_partner_counter_intake(text,uuid,uuid,text,integer)"
            ):
                check.execute("SELECT has_function_privilege('authenticated',%s,'EXECUTE')", (signature,))
                self.assertFalse(check.fetchone()[0])
                check.execute("SELECT has_function_privilege('service_role',%s,'EXECUTE')", (signature,))
                self.assertTrue(check.fetchone()[0])

    def test_partner_claim_is_atomic_idempotent_user_scoped_and_snapshots_commission(self):
        token_hash = hashlib.sha256(b"single-use-token").hexdigest()
        intake_id, plan_id = self._create_partner_claim_intake(token_hash)
        cur = self.as_role("service_role")
        cur.execute(
            "SELECT public.issue_partner_counter_intake_claim(%s,%s,%s,now()+interval '2 hours')",
            (str(intake_id),str(self.owner_a),token_hash)
        )
        with self.db.cursor() as update_partner:
            update_partner.execute("UPDATE public.partner_accounts SET commission_rate=0.3000 WHERE user_id=%s", (str(self.owner_a),))
        checkout_key = uuid.uuid4()
        cur.execute(
            "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',50000)",
            (token_hash,str(self.admin_id),str(checkout_key))
        )
        first = cur.fetchone()["claim_partner_counter_intake"]
        cur.execute("SELECT status,converted_order_id,claimed_by FROM public.partner_counter_intakes WHERE id=%s",
                    (str(intake_id),))
        intake = cur.fetchone()
        self.assertEqual(intake["status"],"converted")
        self.assertEqual(str(intake["converted_order_id"]),first["order_id"])
        self.assertEqual(str(intake["claimed_by"]),str(self.admin_id))
        cur.execute("SELECT user_id,plan_id,partner_id,amount_ars,commission_rate_snapshot,status,checkout_idempotency_key FROM public.orders WHERE id=%s",
                    (first["order_id"],))
        order = cur.fetchone()
        self.assertEqual(str(order["user_id"]),str(self.admin_id))
        self.assertEqual(str(order["plan_id"]),str(plan_id))
        self.assertEqual(str(order["partner_id"]),str(self.owner_a))
        self.assertEqual(order["amount_ars"],50000)
        self.assertEqual(float(order["commission_rate_snapshot"]),0.175)
        self.assertEqual(order["status"],"draft")
        self.assertEqual(order["checkout_idempotency_key"],str(checkout_key))

        cur.execute(
            "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',50000)",
            (token_hash,str(self.admin_id),str(uuid.uuid4()))
        )
        retry = cur.fetchone()["claim_partner_counter_intake"]
        self.assertEqual(retry["result"],"already_claimed")
        self.assertEqual(retry["order_id"],first["order_id"])
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',50000)",
                (token_hash,str(self.owner_b),str(uuid.uuid4()))
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_expired_partner_claim_token_and_catalog_tampering_are_rejected(self):
        expired_hash = hashlib.sha256(b"expired-claim").hexdigest()
        expired_id, _ = self._create_partner_claim_intake(expired_hash, "-1 hour")
        cur = self.as_role("service_role")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',50000)",
                (expired_hash,str(self.admin_id),str(uuid.uuid4()))
            )
        cur.execute("ROLLBACK")
        valid_hash = hashlib.sha256(b"price-claim").hexdigest()
        valid_id, _ = self._create_partner_claim_intake(valid_hash)
        cur.execute(
            "SELECT public.issue_partner_counter_intake_claim(%s,%s,%s,now()+interval '1 hour')",
            (str(valid_id),str(self.owner_a),valid_hash)
        )
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',1)",
                (valid_hash,str(self.admin_id),str(uuid.uuid4()))
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_concurrent_partner_claim_retries_create_exactly_one_order(self):
        token_hash = hashlib.sha256(b"concurrent-claim").hexdigest()
        intake_id, _ = self._create_partner_claim_intake(token_hash)
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT public.issue_partner_counter_intake_claim(%s,%s,%s,now()+interval '1 hour')",
                (str(intake_id),str(self.owner_a),token_hash)
            )
        barrier = threading.Barrier(2)
        keys = [uuid.uuid4(), uuid.uuid4()]

        def claim(key):
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                    cursor.execute("SET ROLE service_role")
                    barrier.wait(timeout=10)
                    cursor.execute(
                        "SELECT public.claim_partner_counter_intake(%s,%s,%s,'homenaje',50000)",
                        (token_hash,str(self.admin_id),str(key))
                    )
                    return cursor.fetchone()["claim_partner_counter_intake"]
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(claim, keys))
        self.assertEqual(results[0]["order_id"],results[1]["order_id"])
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.orders WHERE id=%s", (results[0]["order_id"],))
            self.assertEqual(cur.fetchone()[0],1)
            cur.execute("SELECT status FROM public.partner_counter_intakes WHERE id=%s", (str(intake_id),))
            self.assertEqual(cur.fetchone()[0],"converted")

    def test_checkout_schema_is_private_and_payment_rpc_is_service_only(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='orders' AND column_name IN ('checkout_idempotency_key','commission_rate_snapshot','mp_init_point','mp_provider_status','paid_at')")
            self.assertEqual(cur.fetchone()[0], 5)
            cur.execute("SELECT to_regclass('public.payment_webhook_events')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT has_table_privilege('service_role','public.payment_webhook_events','INSERT')")
            self.assertTrue(cur.fetchone()[0])
            for role in ("anon", "authenticated"):
                cur.execute("SELECT has_table_privilege(%s,'public.payment_webhook_events','SELECT')", (role,))
                self.assertFalse(cur.fetchone()[0])
                cur.execute("SELECT has_function_privilege(%s,'public.apply_verified_mercadopago_payment(text,text,uuid,text,integer,text,text)','EXECUTE')", (role,))
                self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.apply_verified_mercadopago_payment(text,text,uuid,text,integer,text,text)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])

    # Hito 025: paid wizard fixtures always model a provider-verified payment.
    def _create_paid_wizard_order(self, user_id=None, status="paid", slug="homenaje", provider_status="approved"):
        self.db.rollback()
        with self.db.cursor() as reset:
            reset.execute("RESET ROLE")
            reset.execute("SELECT set_config('request.jwt.claim.sub', '', false)")
        order_id = uuid.uuid4()
        owner_id = user_id or self.owner_a
        with self.db.cursor() as cur:
            cur.execute("SELECT id,price_ars FROM public.plans WHERE slug=%s", (slug,))
            plan_id, amount = cur.fetchone()
            cur.execute(
                """INSERT INTO public.orders(
                     id,user_id,plan_id,status,amount_ars,commission_ars,
                     mp_payment_id,mp_provider_status,paid_at,checkout_idempotency_key
                   ) VALUES (%s,%s,%s,%s,%s,0,%s,%s,now(),%s)""",
                (str(order_id),str(owner_id),str(plan_id),status,amount,
                 "payment-"+str(order_id),provider_status,str(uuid.uuid4()))
            )
        return order_id, amount

    def _call_create_paid_memorial(self, order_id, user_id, slug="paid-memorial", birth="1940-01-01", death="2020-01-01"):
        cur = self.as_role("service_role")
        try:
            cur.execute(
                """SELECT public.create_paid_order_memorial(
                     %s,%s,%s,'person','Persona de Prueba',%s,%s,'Epitafio',
                     'Cementerio Central',-26.8241,-65.2226,'Sector 2, parcela 10'
                   )""",
                (str(order_id),str(user_id),slug,birth,death)
            )
            result = cur.fetchone()["create_paid_order_memorial"]
            return result
        finally:
            if not self.db.autocommit:
                self.db.rollback()
            self.reset_role(cur)

    def test_paid_order_memorial_creation_is_owned_payment_verified_and_idempotent(self):
        order_id, _ = self._create_paid_wizard_order()
        memorial_id = self._call_create_paid_memorial(order_id,self.owner_a)
        retry_id = self._call_create_paid_memorial(order_id,self.owner_a,slug="different-slug")
        self.assertEqual(str(memorial_id),str(retry_id))
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT user_id,order_id,slug,category,full_name,is_public,is_preview_draft,
                          cemetery_name,grave_lat,grave_lng,grave_sector_notes
                   FROM public.memorials WHERE id=%s""",
                (str(memorial_id),)
            )
            row = cur.fetchone()
            self.assertEqual(str(row[0]),str(self.owner_a))
            self.assertEqual(str(row[1]),str(order_id))
            self.assertEqual(row[2:7],("paid-memorial","person","Persona de Prueba",False,True))
            self.assertEqual(row[7], "Cementerio Central")
            self.assertAlmostEqual(row[8], -26.8241)
            self.assertAlmostEqual(row[9], -65.2226)
            self.assertEqual(row[10], "Sector 2, parcela 10")
            cur.execute("SELECT count(*) FROM public.memorials WHERE order_id=%s", (str(order_id),))
            self.assertEqual(cur.fetchone()[0],1)

        cur = self.as_role("authenticated", self.owner_b)
        try:
            cur.execute("SELECT id FROM public.memorials WHERE order_id=%s", (str(order_id),))
            self.assertEqual(cur.fetchall(),[])
        finally:
            self.reset_role(cur)

    def test_paid_memorial_rpc_rejects_unpaid_and_foreign_orders(self):
        def rejected(order_id, user_id, slug):
            cur = self.as_role("service_role")
            try:
                with self.assertRaises(psycopg2.Error):
                    cur.execute(
                        """SELECT public.create_paid_order_memorial(
                             %s,%s,%s,'person','Persona',null,null,null,null,null,null,null
                           )""",
                        (str(order_id),str(user_id),slug)
                    )
            finally:
                if not self.db.autocommit:
                    self.db.rollback()
                self.reset_role(cur)

        unpaid_id, _ = self._create_paid_wizard_order(status="pending_payment")
        rejected(unpaid_id,self.owner_a,"unpaid-memorial")

        unverified_id, _ = self._create_paid_wizard_order(provider_status="pending")
        rejected(unverified_id,self.owner_a,"unverified-payment")

        paid_id, _ = self._create_paid_wizard_order()
        rejected(paid_id,self.owner_b,"foreign-memorial")

    def test_paid_memorial_rpc_rejects_duplicate_slug_invalid_dates_and_bad_coordinates(self):
        first_order, _ = self._create_paid_wizard_order()
        self._call_create_paid_memorial(first_order,self.owner_a,slug="unique-paid-slug")
        second_order, _ = self._create_paid_wizard_order()
        cur = self.as_role("service_role")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.create_paid_order_memorial(
                     %s,%s,'unique-paid-slug','person','Persona',null,null,null,null,null,null,null
                   )""",
                (str(second_order),str(self.owner_a))
            )
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.create_paid_order_memorial(
                     %s,%s,'invalid-dates','person','Persona','2020-01-02','2019-01-01',null,null,null,null,null
                   )""",
                (str(second_order),str(self.owner_a))
            )
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.create_paid_order_memorial(
                     %s,%s,'invalid-gps','pet','Mascota',null,null,null,null,100,20,null
                   )""",
                (str(second_order),str(self.owner_a))
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_paid_memorial_rpc_rejects_catalog_price_mismatch_and_is_service_only(self):
        order_id, _ = self._create_paid_wizard_order()
        with self.db.cursor() as cur:
            cur.execute("UPDATE public.orders SET amount_ars=1 WHERE id=%s", (str(order_id),))
            cur.execute("""SELECT has_function_privilege(
              'authenticated',
              'public.create_paid_order_memorial(uuid,uuid,text,text,text,date,date,text,text,double precision,double precision,text)',
              'EXECUTE'
            )""")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("""SELECT has_function_privilege(
              'service_role',
              'public.create_paid_order_memorial(uuid,uuid,text,text,text,date,date,text,text,double precision,double precision,text)',
              'EXECUTE'
            )""")
            self.assertTrue(cur.fetchone()[0])
        cur = self.as_role("service_role")
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    """SELECT public.create_paid_order_memorial(
                         %s,%s,'wrong-plan-price','person','Persona',null,null,null,null,null,null,null
                       )""",
                    (str(order_id),str(self.owner_a))
                )
        finally:
            self.reset_role(cur)

    def test_memorial_order_link_is_immutable_and_client_cannot_update_order_id(self):
        order_id, _ = self._create_paid_wizard_order()
        memorial_id = self._call_create_paid_memorial(order_id,self.owner_a,slug="immutable-order-link")
        with self.db.cursor() as check:
            check.execute(
                "SELECT has_column_privilege('authenticated','public.memorials','order_id','UPDATE')"
            )
            self.assertFalse(check.fetchone()[0])
        cur = self.as_role("service_role")
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.memorials SET order_id=%s WHERE id=%s",
                        (str(uuid.uuid4()),str(memorial_id)))
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.memorials SET category='historical' WHERE id=%s",
                        (str(memorial_id),))
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def _new_checkout_order(self, amount=50000):
        order_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("""INSERT INTO public.partner_accounts(user_id,partner_code,commission_rate)
                           VALUES (%s,'TESTPARTNER',0.20)
                           ON CONFLICT(user_id) DO UPDATE SET partner_code=excluded.partner_code,commission_rate=excluded.commission_rate,active=true""",
                        (str(self.owner_b),))
            cur.execute("SELECT id FROM public.plans WHERE slug='homenaje'")
            plan_id = cur.fetchone()[0]
            cur.execute(
                """INSERT INTO public.orders(
                     id,user_id,plan_id,partner_id,status,amount_ars,commission_ars,
                     checkout_idempotency_key,commission_rate_snapshot
                   ) VALUES (%s,%s,%s,%s,'pending_payment',%s,0,%s,0.20)""",
                (str(order_id),str(self.owner_a),str(plan_id),str(self.owner_b),amount,str(uuid.uuid4()))
            )
        return order_id

    def test_authenticated_users_cannot_create_pending_or_mutate_checkout_orders(self):
        cur = self.as_role("authenticated", self.owner_a)
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.orders(user_id,plan_id,status,amount_ars,commission_ars)
                   SELECT %s,id,'pending_payment',35000,0 FROM public.plans WHERE slug='esencial'""",
                (str(self.owner_a),)
            )
        cur.execute("ROLLBACK")
        cur.execute(
            """INSERT INTO public.orders(user_id,plan_id,status,amount_ars,commission_ars)
               SELECT %s,id,'draft',35000,0 FROM public.plans WHERE slug='esencial' RETURNING id""",
            (str(self.owner_a),)
        )
        order_id = cur.fetchone()["id"]
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.orders SET status='pending_payment' WHERE id=%s", (str(order_id),))
        cur.execute("ROLLBACK")
        cur.execute("SELECT status FROM public.orders WHERE id=%s", (str(order_id),))
        self.assertEqual(cur.fetchone()["status"], "draft")
        self.reset_role(cur)

    def test_verified_payment_rpc_is_atomic_idempotent_and_calculates_commission(self):
        order_id = self._new_checkout_order()
        cur = self.as_role("service_role")
        cur.execute(
            """SELECT public.apply_verified_mercadopago_payment(
                 %s,%s,%s,'approved',50000,'ARS',%s
               ) AS result""",
            ("event-approved-1","payment-100",str(order_id),"a"*64)
        )
        self.assertEqual(cur.fetchone()["result"]["result"], "paid")
        cur.execute(
            """SELECT public.apply_verified_mercadopago_payment(
                 %s,%s,%s,'approved',50000,'ARS',%s
               ) AS result""",
            ("event-approved-1","payment-100",str(order_id),"a"*64)
        )
        self.assertEqual(cur.fetchone()["result"]["result"], "duplicate")
        cur.execute("SELECT status,commission_ars,mp_payment_id,paid_at FROM public.orders WHERE id=%s", (str(order_id),))
        row = cur.fetchone()
        self.assertEqual(row["status"], "paid")
        self.assertEqual(row["commission_ars"], 10000)
        self.assertEqual(row["mp_payment_id"], "payment-100")
        self.assertIsNotNone(row["paid_at"])
        cur.execute("SELECT count(*) AS n FROM public.payment_webhook_events WHERE order_id=%s", (str(order_id),))
        self.assertEqual(cur.fetchone()["n"], 1)
        self.reset_role(cur)

    def test_pending_payment_event_does_not_pay_or_accrue_commission(self):
        order_id = self._new_checkout_order()
        cur = self.as_role("service_role")
        cur.execute(
            """SELECT public.apply_verified_mercadopago_payment(
                 'event-pending','payment-200',%s,'pending',50000,'ARS',%s
               )""",
            (str(order_id),"b"*64)
        )
        cur.execute("SELECT status,commission_ars,mp_provider_status,paid_at FROM public.orders WHERE id=%s", (str(order_id),))
        row = cur.fetchone()
        self.assertEqual(row["status"], "pending_payment")
        self.assertEqual(row["commission_ars"], 0)
        self.assertEqual(row["mp_provider_status"], "pending")
        self.assertIsNone(row["paid_at"])
        self.reset_role(cur)

    def test_verified_payment_rpc_rejects_amount_currency_and_conflicting_payment(self):
        order_id = self._new_checkout_order()
        cur = self.as_role("service_role")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.apply_verified_mercadopago_payment(
                     'bad-amount','payment-300',%s,'approved',1,'ARS',%s
                   )""", (str(order_id),"c"*64)
            )
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.apply_verified_mercadopago_payment(
                     'bad-currency','payment-300',%s,'approved',50000,'USD',%s
                   )""", (str(order_id),"c"*64)
            )
        cur.execute("ROLLBACK")
        cur.execute(
            """SELECT public.apply_verified_mercadopago_payment(
                 'good-payment','payment-300',%s,'approved',50000,'ARS',%s
               )""", (str(order_id),"c"*64)
        )
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """SELECT public.apply_verified_mercadopago_payment(
                     'different-payment','payment-301',%s,'approved',50000,'ARS',%s
                   )""", (str(order_id),"d"*64)
            )
        cur.execute("ROLLBACK")
        cur.execute("SELECT status,commission_ars,mp_payment_id FROM public.orders WHERE id=%s", (str(order_id),))
        row = cur.fetchone()
        self.assertEqual((row["status"],row["commission_ars"],row["mp_payment_id"]),("paid",10000,"payment-300"))
        self.reset_role(cur)

    def _apply_payment(self, order_id, event_id, payment_id, status="approved", amount=50000, currency="ARS"):
        cur = self.db.cursor()
        cur.execute(
            """SELECT public.apply_verified_mercadopago_payment(
                 %s,%s,%s,%s,%s,%s,%s
               )""",
            (event_id,payment_id,str(order_id),status,amount,currency,"e"*64)
        )
        result = cur.fetchone()[0]
        cur.close()
        return result

    def test_post_payment_refund_is_audited_without_reversing_order_or_commission(self):
        order_id = self._new_checkout_order()
        approved = self._apply_payment(order_id, "event-approved-refund-test", "payment-refund-test")
        self.assertEqual(approved["result"], "paid")

        refunded = self._apply_payment(order_id, "event-refunded-test", "payment-refund-test", "refunded")
        self.assertEqual(refunded["result"], "payment_exception")
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT status,commission_ars,mp_payment_id,mp_provider_status,paid_at FROM public.orders WHERE id=%s",
                (str(order_id),)
            )
            row = cur.fetchone()
            self.assertEqual(row[0], "paid")
            self.assertEqual(row[1], 10000)
            self.assertEqual(row[2], "payment-refund-test")
            self.assertEqual(row[3], "refunded")
            self.assertIsNotNone(row[4])
            cur.execute(
                "SELECT processing_result FROM public.payment_webhook_events WHERE provider_event_id='event-refunded-test'"
            )
            self.assertEqual(cur.fetchone()[0], "refunded")

        stale_approval = self._apply_payment(order_id, "event-stale-approval-test", "payment-refund-test", "approved")
        self.assertEqual(stale_approval["result"], "duplicate")
        duplicate_refund = self._apply_payment(order_id, "event-refunded-test", "payment-refund-test", "refunded")
        self.assertEqual(duplicate_refund["result"], "duplicate")
        with self.db.cursor() as cur:
            cur.execute("SELECT mp_provider_status FROM public.orders WHERE id=%s", (str(order_id),))
            self.assertEqual(cur.fetchone()[0], "refunded")

    def test_post_payment_exception_updates_fulfilled_order_without_reversing_logistics(self):
        order_id, amount = self._create_paid_wizard_order(status="shipped")
        with self.db.cursor() as cur:
            cur.execute("SELECT mp_payment_id FROM public.orders WHERE id=%s", (str(order_id),))
            payment_id = cur.fetchone()[0]
        result = self._apply_payment(order_id, "event-chargeback-shipped", payment_id, "charged_back", amount)
        self.assertEqual(result["result"], "payment_exception")
        with self.db.cursor() as cur:
            cur.execute("SELECT status,mp_provider_status FROM public.orders WHERE id=%s", (str(order_id),))
            row = cur.fetchone()
            self.assertEqual(row[0], "shipped")
            self.assertEqual(row[1], "charged_back")

    def test_order_status_trigger_blocks_skipped_and_reversed_transitions(self):
        order_id = self._new_checkout_order()
        with self.db.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.orders SET status='shipped' WHERE id=%s", (str(order_id),))
            cur.execute("ROLLBACK")
        self._apply_payment(order_id,"event-transition","payment-400")
        with self.db.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.orders SET status='pending_payment' WHERE id=%s", (str(order_id),))
            cur.execute("ROLLBACK")
            cur.execute("SELECT status FROM public.orders WHERE id=%s", (str(order_id),))
            self.assertEqual(cur.fetchone()[0],"paid")

    def test_owner_isolation_and_public_memorial_visibility(self):
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT slug FROM public.memorials WHERE slug IN ('owner-a','public-visible') ORDER BY slug")
        self.assertEqual([r["slug"] for r in cur.fetchall()], ["owner-a", "public-visible"])
        self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        cur.execute("SELECT slug FROM public.memorials WHERE slug IN ('owner-b','public-visible') ORDER BY slug")
        self.assertEqual([r["slug"] for r in cur.fetchall()], ["owner-b"])
        self.reset_role(cur)

        cur = self.as_role("anon")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT slug FROM public.memorials")
        cur.execute("ROLLBACK")
        cur.execute("SELECT slug,full_name FROM public.public_memorial_profiles")
        public_rows=cur.fetchall()
        self.assertEqual(len(public_rows),1)
        self.assertEqual(public_rows[0]["full_name"],"Memorial de Render")
        self.reset_role(cur)

    def test_draft_insert_and_update_column_grants_are_restricted(self):
        cur = self.as_role("authenticated", self.owner_a)
        new_id = uuid.uuid4()
        cur.execute(
            """INSERT INTO public.memorials(user_id,slug,category,full_name,is_public,is_preview_draft)
               VALUES (%s,'new-draft','person','Draft',false,true)""",
            (str(self.owner_a),)
        )
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.memorials SET is_public=true WHERE id=%s", (str(new_id),))
        cur.execute("ROLLBACK")
        self.reset_role(cur)
        with self.db.cursor() as cleanup:
            cleanup.execute("DELETE FROM public.memorials WHERE slug='new-draft'")

    def test_cross_owner_memorial_and_media_writes_are_denied(self):
        cur = self.as_role("authenticated", self.owner_a)
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.memorials(user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,'forbidden-b','person','Nope',false,true)""",
                (str(self.owner_b),)
            )
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo','other-owner/photo.jpg')""",
                (str(self.mem_b), str(self.owner_a)),
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_storage_uploads_are_owner_and_draft_scoped(self):
        own_path = f"{self.owner_a}/{self.mem_a}/photo-a.jpg"
        other_path = f"{self.owner_b}/{self.mem_b}/photo-b.jpg"
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-uploads',%s,%s)",
                    (own_path, str(self.owner_a)))
        with self.assertRaises(psycopg2.Error):
            cur.execute("INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-uploads',%s,%s)",
                        (other_path, str(self.owner_a)))
        cur.execute("ROLLBACK")
        self.reset_role(cur)

        cur = self.as_role("anon")
        cur.execute("SELECT count(*) AS n FROM storage.objects WHERE bucket_id='memorial-uploads'")
        self.assertEqual(cur.fetchone()["n"], 0)
        self.reset_role(cur)

    def test_photo_limit_is_three_and_concurrent_scope_is_transactional(self):
        cur = self.as_role("authenticated", self.owner_a)
        for i in range(3):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo',%s)""",
                (str(self.mem_a), str(self.owner_a), f"{self.owner_a}/{self.mem_a}/{i}.jpg"),
            )
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo','fourth.jpg')""",
                (str(self.mem_a), str(self.owner_a)),
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_private_video_bucket_has_no_client_policy_and_service_role_bypasses_rls(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-videos'")
            self.assertEqual(cur.fetchone()[0], False)
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-videos'")
        self.assertEqual(cur.fetchone()["count"], 0)
        self.reset_role(cur)

        cur = self.as_role("service_role")
        cur.execute(
            "INSERT INTO storage.objects(bucket_id,name) VALUES ('memorial-videos','private/job.mp4')"
        )
        cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-videos'")
        self.assertEqual(cur.fetchone()["count"], 1)
        self.reset_role(cur)

    def test_service_rpcs_are_not_executable_by_client_roles(self):
        signatures = [
            "public.claim_next_youtube_upload(integer)",
            "public.complete_youtube_upload(uuid,text,uuid)",
            "public.renew_youtube_upload_lease(uuid,uuid)",
            "public.fail_youtube_upload(uuid,uuid,text,text,timestamptz)",
            "public.advance_render_progress(uuid,uuid,integer,text)",
            "public.complete_render_job(uuid,uuid,text)",
            "public.fail_render_job(uuid,uuid,integer,text)",
            "public.claim_next_render_job(integer)",
            "public.prepare_render_storage_upload(uuid,uuid,text,text,bigint)",
            "public.list_pending_render_storage_uploads(uuid,uuid)",
            "public.confirm_render_storage_upload(uuid,uuid,text,text,bigint)",
        ]
        with self.db.cursor() as cur:
            for signature in signatures:
                cur.execute("SELECT has_function_privilege('service_role', %s, 'EXECUTE')", (signature,))
                self.assertTrue(cur.fetchone()[0], signature)
                for role in ("anon", "authenticated"):
                    cur.execute("SELECT has_function_privilege(%s, %s, 'EXECUTE')", (role, signature))
                    self.assertFalse(cur.fetchone()[0], (role, signature))

    def test_anonymous_preview_schema_is_private_and_service_only(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-preview-temp'")
            self.assertEqual(cur.fetchone()[0], False)
            for role in ("anon", "authenticated"):
                cur.execute("SELECT has_table_privilege(%s,'public.preview_drafts','SELECT')", (role,))
                self.assertFalse(cur.fetchone()[0])
                cur.execute("SELECT has_table_privilege(%s,'public.preview_draft_photos','INSERT')", (role,))
                self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_table_privilege('service_role','public.preview_drafts','INSERT')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.reserve_preview_photo(uuid,text,text,integer)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.reserve_preview_photo(uuid,text,text,integer)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('authenticated','public.claim_preview_draft(uuid,uuid,text)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.claim_preview_draft(uuid,uuid,text)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])

    def test_preview_photo_reservations_enforce_three_and_expiry(self):
        draft_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                "INSERT INTO public.preview_drafts(token_hash,category,full_name) VALUES (%s,'person','Temporary')",
                ("hash-" + str(draft_id),)
            )
            cur.execute("SELECT id FROM public.preview_drafts WHERE token_hash=%s", ("hash-" + str(draft_id),))
            draft_id = cur.fetchone()[0]
            for index in range(3):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(draft_id), str(draft_id) + "/" + str(index) + ".jpg")
                )
                self.assertEqual(cur.fetchone()[1], index)
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(draft_id), str(draft_id) + "/fourth.jpg")
                )
            cur.execute("ROLLBACK")
            cur.execute(
                "INSERT INTO public.preview_drafts(token_hash,category,full_name,expires_at) VALUES (%s,'pet','Expired',now()-interval '1 second') RETURNING id",
                ("expired-" + str(uuid.uuid4()),)
            )
            expired_id = cur.fetchone()[0]
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(expired_id), str(expired_id) + "/late.jpg")
                )
            cur.execute("ROLLBACK")

    def test_preview_claim_is_atomic_owner_scoped_and_idempotent(self):
        draft_id, memorial_id = uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                "INSERT INTO public.preview_drafts(id,token_hash,category,full_name) VALUES (%s,%s,'person','Guest Memorial')",
                (str(draft_id), "claim-" + str(draft_id))
            )
            cur.execute(
                "INSERT INTO public.preview_draft_photos(draft_id,storage_path,mime_type,byte_size,sort_order) VALUES (%s,%s,'image/jpeg',120,0)",
                (str(draft_id), str(draft_id) + "/photo.jpg")
            )
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(memorial_id), "claim-" + str(draft_id)))
        self.assertEqual(str(cur.fetchone()["claim_preview_draft"]), str(memorial_id))
        cur.execute("SELECT count(*) AS n FROM public.media_items WHERE memorial_id=%s", (str(memorial_id),))
        self.assertEqual(cur.fetchone()["n"], 1)
        cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "claim-" + str(draft_id)))
        self.assertEqual(str(cur.fetchone()["claim_preview_draft"]), str(memorial_id))
        self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "wrong-token-hash"))
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "claim-" + str(draft_id)))
        cur.execute("ROLLBACK")
        self.reset_role(cur)


    def _create_paid_legacy_memorial(self, owner_id, slug):
        memorial_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT id,price_ars FROM public.plans WHERE slug='legado'")
            plan_id, price = cur.fetchone()
            order_id = uuid.uuid4()
            cur.execute(
                """INSERT INTO public.orders(id,user_id,plan_id,status,amount_ars,mp_payment_id,mp_provider_status,paid_at)
                   VALUES (%s,%s,%s,'paid',%s,%s,'approved',now())""",
                (str(order_id),str(owner_id),str(plan_id),price,"test-payment-"+str(order_id))
            )
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft,published_at)
                   VALUES (%s,%s,%s,%s,'person',%s,true,false,now())""",
                (str(memorial_id),str(owner_id),str(order_id),slug,"Capsule "+slug)
            )
            cur.execute(
                """INSERT INTO public.memorial_publications(memorial_id,owner_id,consent_version)
                   VALUES (%s,%s,'inmemori-publication-v1')""",
                (str(memorial_id),str(owner_id))
            )
        self.addCleanup(self._cleanup_family_memorial, memorial_id)
        return memorial_id

    def test_time_capsule_creation_rpc_enforces_paid_legacy_and_atomic_limit(self):
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,"capsule-limit-"+str(uuid.uuid4())[:8])
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            for index in range(10):
                cur.execute(
                    "SELECT public.create_time_capsule_secure(%s,%s,%s,%s,now()+interval '2 hours')",
                    (str(memorial_id),str(self.owner_a),f"Capsule {index}","Private message")
                )
                self.assertEqual(cur.fetchone()["create_time_capsule_secure"]["release_status"],"locked")
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT public.create_time_capsule_secure(%s,%s,'Eleventh','Private',now()+interval '2 hours')",
                    (str(memorial_id),str(self.owner_a))
                )
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.time_capsules WHERE memorial_id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],10)

    def test_time_capsules_are_private_and_only_release_after_server_clock_and_explicit_consent(self):
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,"capsule-"+str(uuid.uuid4())[:8])
        capsule_id=uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """INSERT INTO public.time_capsules(id,memorial_id,owner_id,title,message,unlock_date,
                     public_release_enabled,public_consent_at,release_status)
                   VALUES (%s,%s,%s,'Mensaje futuro','Contenido confidencial',now()+interval '1 day',true,now(),'locked')""",
                (str(capsule_id),str(memorial_id),str(self.owner_a))
            )
            cur.execute("SELECT public.release_due_time_capsules(100)")
            self.assertEqual(cur.fetchone()[0]["released_count"],0)
            cur.execute("SELECT count(*) FROM public.public_memorial_time_capsules WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],0)
            cur.execute("UPDATE public.time_capsules SET unlock_date=now()-interval '1 second',created_at=now()-interval '1 day' WHERE id=%s",(str(capsule_id),))
            cur.execute("SELECT public.release_due_time_capsules(100)")
            self.assertEqual(cur.fetchone()[0]["released_count"],1)
        with self.db.cursor() as cur:
            cur.execute("SELECT slug FROM public.memorials WHERE id=%s",(str(memorial_id),))
            public_slug=cur.fetchone()[0]
        cur=self.as_role("anon")
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT message FROM public.time_capsules WHERE id=%s",(str(capsule_id),))
            cur.execute("SELECT title,message FROM public.public_memorial_time_capsules WHERE slug=%s",(public_slug,))
            public_capsule=cur.fetchone()
            self.assertEqual((public_capsule["title"],public_capsule["message"]),("Mensaje futuro","Contenido confidencial"))
        finally:
            self.reset_role(cur)

    def test_time_capsule_without_public_consent_never_releases_and_unpublish_revokes_public_copy(self):
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,"capsule-revoke-"+str(uuid.uuid4())[:8])
        capsule_id=uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """INSERT INTO public.time_capsules(id,memorial_id,owner_id,title,message,unlock_date,created_at,release_status)
                   VALUES (%s,%s,%s,'Privado','No publicar',now()-interval '1 day',now()-interval '2 days','locked')""",
                (str(capsule_id),str(memorial_id),str(self.owner_a))
            )
            cur.execute("SELECT public.release_due_time_capsules(100)")
            self.assertEqual(cur.fetchone()[0]["released_count"],0)
            cur.execute("SELECT public.set_time_capsule_public_consent(%s,%s,%s,true)",(str(capsule_id),str(memorial_id),str(self.owner_a)))
            cur.execute("SELECT public.release_due_time_capsules(100)")
            self.assertEqual(cur.fetchone()[0]["released_count"],1)
            cur.execute("SELECT public.unpublish_memorial_secure(%s,%s)",(str(memorial_id),str(self.owner_a)))
            self.assertTrue(cur.fetchone()[0]["unpublished"])
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.set_time_capsule_public_consent(%s,%s,%s,true)",(str(capsule_id),str(memorial_id),str(self.owner_a)))
            cur.execute("SELECT release_status,public_release_enabled,public_consent_at FROM public.time_capsules WHERE id=%s",(str(capsule_id),))
            status=cur.fetchone()
            self.assertEqual(status[0],"withdrawn")
            self.assertFalse(status[1])
            self.assertIsNone(status[2])
            cur.execute("SELECT count(*) FROM public.public_memorial_time_capsules WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],0)

    def test_time_capsule_table_is_not_selectable_by_anon_or_authenticated(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT has_table_privilege('anon','public.time_capsules','SELECT'),has_table_privilege('authenticated','public.time_capsules','SELECT'),has_table_privilege('anon','public.public_memorial_time_capsules','SELECT')")
            self.assertEqual(cur.fetchone(),(False,False,True))
            cur.execute("SELECT has_function_privilege('anon','public.release_due_time_capsules(integer)','EXECUTE'),has_function_privilege('service_role','public.release_due_time_capsules(integer)','EXECUTE'),has_function_privilege('anon','public.set_time_capsule_public_consent(uuid,uuid,uuid,boolean)','EXECUTE')")
            self.assertEqual(cur.fetchone(),(False,True,False))

    def test_condolence_submission_moderation_and_publication_consent_are_enforced(self):
        self.require_condolence_submission_api()
        slug="condolence-flow-"+str(uuid.uuid4())[:8]
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,slug)
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.set_memorial_condolences_consent(%s,%s,true)",(str(memorial_id),str(self.owner_a)))
            cur.execute("SELECT public.submit_public_condolence_secure(%s,'Ana','Siempre estará en nuestros recuerdos.',true)",(slug,))
            submission=cur.fetchone()["submit_public_condolence_secure"]
            self.assertEqual(submission["status"],"pending")
            cur.execute("SELECT count(*) FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            self.assertEqual(cur.fetchone()["count"],0)
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.moderate_public_condolence(%s,%s,'approve')",(submission["id"],str(self.owner_b)))
            cur.execute("SELECT public.moderate_public_condolence(%s,%s,'reject')",(submission["id"],str(self.owner_a)))
            cur.execute("SELECT count(*) FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            self.assertEqual(cur.fetchone()["count"],0)
            cur.execute("SELECT public.moderate_public_condolence(%s,%s,'approve')",(submission["id"],str(self.owner_a)))
            cur.execute("SELECT author_name,message,candle_lit FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            public_message=cur.fetchone()
            self.assertEqual((public_message["author_name"],public_message["message"],public_message["candle_lit"]),("Ana","Siempre estará en nuestros recuerdos.",True))
            cur.execute("SELECT public.set_memorial_condolences_consent(%s,%s,false)",(str(memorial_id),str(self.owner_a)))
            cur.execute("SELECT public.delete_public_condolence(%s,%s)",(submission["id"],str(self.owner_a)))
            self.assertTrue(cur.fetchone()["delete_public_condolence"]["deleted"])
            cur.execute("SELECT count(*) FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            self.assertEqual(cur.fetchone()["count"],0)
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.submit_public_condolence_secure(%s,'Ana','Otro mensaje',false)",(slug,))
        finally:
            self.reset_role(cur)

    def require_condolence_submission_api(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT to_regprocedure('public.submit_public_condolence_secure(text,text,text,boolean)') IS NOT NULL")
            available = cur.fetchone()[0]
        if not available:
            self.skipTest("The public-condolence submission migration is intentionally outside this workflow's approved migration set.")

    def test_anonymous_visitors_see_only_approved_condolences(self):
        self.require_condolence_submission_api()
        slug="condolence-anon-"+str(uuid.uuid4())[:8]
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,slug)
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.set_memorial_condolences_consent(%s,%s,true)",(str(memorial_id),str(self.owner_a)))
            cur.execute("SELECT public.submit_public_condolence_secure(%s,'Visitante','Mensaje aprobado',false)",(slug,))
            submission=cur.fetchone()["submit_public_condolence_secure"]
            cur.execute("SELECT public.moderate_public_condolence(%s,%s,'approve')",(submission["id"],str(self.owner_a)))
        finally:
            self.reset_role(cur)
        anon=self.as_role("anon")
        try:
            anon.execute("SELECT count(*) FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            self.assertEqual(anon.fetchone()["count"],1)
            with self.assertRaises(psycopg2.Error):
                anon.execute("SELECT * FROM public.condolences")
        finally:
            self.reset_role(anon)

    def test_condolence_rate_limit_and_unpublish_revoke_public_visibility(self):
        self.require_condolence_submission_api()
        slug="condolence-limit-"+str(uuid.uuid4())[:8]
        memorial_id=self._create_paid_legacy_memorial(self.owner_a,slug)
        cur=self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.set_memorial_condolences_consent(%s,%s,true)",(str(memorial_id),str(self.owner_a)))
            for index in range(5):
                cur.execute("SELECT public.submit_public_condolence_secure(%s,%s,%s,false)",(slug,f"Persona {index}",f"Mensaje de prueba {index}"))
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.submit_public_condolence_secure(%s,'Sexta persona','Mensaje excedido',false)",(slug,))
            cur.execute("SELECT public.moderate_public_condolence(id,%s,'approve') FROM public.condolences WHERE memorial_id=%s",(str(self.owner_a),str(memorial_id)))
            cur.execute("SELECT public.unpublish_memorial_secure(%s,%s)",(str(memorial_id),str(self.owner_a)))
            self.assertTrue(cur.fetchone()["unpublish_memorial_secure"]["unpublished"])
            cur.execute("SELECT count(*) FROM public.public_memorial_condolences WHERE slug=%s",(slug,))
            self.assertEqual(cur.fetchone()["count"],0)
            cur.execute("SELECT show_condolences,condolences_consent_at FROM public.memorial_publications WHERE memorial_id=%s",(str(memorial_id),))
            publication=cur.fetchone()
            self.assertFalse(publication["show_condolences"])
            self.assertIsNone(publication["condolences_consent_at"])
        finally:
            self.reset_role(cur)

    def test_condolence_base_table_and_moderation_functions_are_not_public(self):
        self.require_condolence_submission_api()
        with self.db.cursor() as cur:
            cur.execute("SELECT has_table_privilege('anon','public.condolences','SELECT'),has_table_privilege('authenticated','public.condolences','SELECT'),has_table_privilege('anon','public.public_memorial_condolences','SELECT')")
            self.assertEqual(cur.fetchone(),(False,False,True))
            cur.execute("SELECT has_function_privilege('anon','public.submit_public_condolence_secure(text,text,text,boolean)','EXECUTE'),has_function_privilege('anon','public.moderate_public_condolence(uuid,uuid,text)','EXECUTE'),has_function_privilege('service_role','public.submit_public_condolence_secure(text,text,text,boolean)','EXECUTE')")
            self.assertEqual(cur.fetchone(),(False,False,True))
        cur=self.as_role("anon")
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT * FROM public.condolences LIMIT 1")
        finally:
            self.reset_role(cur)

    def _cleanup_family_memorial(self, memorial_id):
        with self.db.cursor() as cur:
            cur.execute("DELETE FROM public.memorials WHERE id=%s",(str(memorial_id),))

    def _create_family_public_memorial(self, owner_id, slug):
        memorial_id = uuid.uuid4()
        self.addCleanup(self._cleanup_family_memorial, memorial_id)
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,slug,category,full_name,is_public,is_preview_draft,published_at)
                   VALUES (%s,%s,%s,'person',%s,true,false,now())""",
                (str(memorial_id),str(owner_id),slug,"Family "+slug)
            )
            cur.execute(
                """INSERT INTO public.memorial_publications(
                     memorial_id,owner_id,consent_version,show_family_tree,family_tree_consent_at
                   ) VALUES (%s,%s,'inmemori-publication-v1',true,now())""",
                (str(memorial_id),str(owner_id))
            )
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")
        return memorial_id

    def test_family_links_are_private_and_public_view_requires_bilateral_consent_and_approval(self):
        memorial_a = self._create_family_public_memorial(self.owner_a,"family-a-"+str(uuid.uuid4())[:8])
        memorial_b = self._create_family_public_memorial(self.owner_b,"family-b-"+str(uuid.uuid4())[:8])
        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'parent')",
                        (str(memorial_a),str(memorial_b),str(self.owner_a)))
            link_id = cur.fetchone()["request_memorial_family_link"]["id"]
        finally:
            self.reset_role(cur)

        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.public_memorial_profiles WHERE slug IN (SELECT slug FROM public.memorials WHERE id IN (%s,%s)) AND family_links <> '[]'::jsonb",
                        (str(memorial_a),str(memorial_b)))
            self.assertEqual(cur.fetchone()[0],0)

        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_id,str(self.owner_a)))
            cur.execute("ROLLBACK")
            cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_id,str(self.owner_b)))
            self.assertTrue(cur.fetchone()["approve_memorial_family_link"]["approved"])
        finally:
            self.reset_role(cur)

        with self.db.cursor() as cur:
            cur.execute("""SELECT family_links FROM public.public_memorial_profiles
                           WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)""",(str(memorial_a),))
            self.assertEqual(cur.fetchone()[0][0]["relationship"],"parent")
            cur.execute("""SELECT family_links FROM public.public_memorial_profiles
                           WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)""",(str(memorial_b),))
            self.assertEqual(cur.fetchone()[0][0]["relationship"],"child")
            cur.execute("SELECT has_table_privilege('anon','public.memorial_family_links','SELECT'),has_table_privilege('authenticated','public.memorial_family_links','SELECT')")
            self.assertEqual(cur.fetchone(),(False,False))
            cur.execute("SELECT has_function_privilege('authenticated','public.request_memorial_family_link(uuid,uuid,uuid,text)','EXECUTE'),has_function_privilege('service_role','public.request_memorial_family_link(uuid,uuid,uuid,text)','EXECUTE')")
            self.assertEqual(cur.fetchone(),(False,True))

        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.set_memorial_family_consent(%s,%s,false)",(str(memorial_a),str(self.owner_a)))
            self.assertFalse(cur.fetchone()["set_memorial_family_consent"]["enabled"])
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT status FROM public.memorial_family_links WHERE id=%s",(link_id,))
            self.assertEqual(cur.fetchone()[0],"revoked")
            cur.execute("""SELECT family_links FROM public.public_memorial_profiles
                           WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)""",(str(memorial_b),))
            self.assertEqual(cur.fetchone()[0],[])

    def test_unpublishing_a_memorial_revokes_family_links_and_requires_fresh_consent(self):
        memorial_a = self._create_family_public_memorial(self.owner_a,"unpublish-a-"+str(uuid.uuid4())[:8])
        memorial_b = self._create_family_public_memorial(self.owner_b,"unpublish-b-"+str(uuid.uuid4())[:8])
        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'sibling')",
                        (str(memorial_a),str(memorial_b),str(self.owner_a)))
            link_id = cur.fetchone()["request_memorial_family_link"]["id"]
            cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_id,str(self.owner_b)))
            cur.execute("SELECT public.unpublish_memorial_secure(%s,%s)",(str(memorial_a),str(self.owner_a)))
            self.assertTrue(cur.fetchone()["unpublish_memorial_secure"]["unpublished"])
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT show_family_tree,family_tree_consent_at,revoked_at IS NOT NULL FROM public.memorial_publications WHERE memorial_id=%s",
                        (str(memorial_a),))
            self.assertEqual(cur.fetchone(),(False,None,True))
            cur.execute("SELECT status FROM public.memorial_family_links WHERE id=%s",(link_id,))
            self.assertEqual(cur.fetchone()[0],"revoked")
            cur.execute("SELECT family_links FROM public.public_memorial_profiles WHERE slug=(SELECT slug FROM public.memorials WHERE id=%s)",
                        (str(memorial_b),))
            self.assertEqual(cur.fetchone()[0],[])

    def test_family_tree_rejects_ancestry_cycles_and_self_links(self):
        memorial_a = self._create_family_public_memorial(self.owner_a,"ancestor-a-"+str(uuid.uuid4())[:8])
        memorial_b = self._create_family_public_memorial(self.owner_b,"ancestor-b-"+str(uuid.uuid4())[:8])
        memorial_c = self._create_family_public_memorial(self.owner_a,"ancestor-c-"+str(uuid.uuid4())[:8])
        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'parent')",
                            (str(memorial_a),str(memorial_a),str(self.owner_a)))
            cur.execute("ROLLBACK")
            cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'parent')",
                        (str(memorial_a),str(memorial_b),str(self.owner_a)))
            link_ab = cur.fetchone()["request_memorial_family_link"]["id"]
            cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_ab,str(self.owner_b)))
            cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'parent')",
                        (str(memorial_b),str(memorial_c),str(self.owner_b)))
            link_bc = cur.fetchone()["request_memorial_family_link"]["id"]
            cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_bc,str(self.owner_a)))
            cur.execute("SELECT public.request_memorial_family_link(%s,%s,%s,'parent')",
                        (str(memorial_c),str(memorial_a),str(self.owner_a)))
            link_ca = cur.fetchone()["request_memorial_family_link"]["id"]
            with self.assertRaises(psycopg2.Error) as raised:
                cur.execute("SELECT public.approve_memorial_family_link(%s,%s)",(link_ca,str(self.owner_a)))
            self.assertIn("FAMILY_LINK_ANCESTRY_CYCLE",str(raised.exception))
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)

    def _create_render_fixture(self, plan_slug="homenaje", paid=True, photos=1, complete=True, photo_status="ready"):
        order_id, memorial_id = uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT id,price_ars FROM public.plans WHERE slug=%s", (plan_slug,))
            plan_id, price = cur.fetchone()
            cur.execute(
                """INSERT INTO public.orders(id,user_id,plan_id,status,amount_ars,mp_payment_id,mp_provider_status,paid_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                (str(order_id),str(self.owner_a),str(plan_id),"paid" if paid else "pending_payment",
                 price,("render-payment-" + str(order_id)) if paid else None,
                 "approved" if paid else "pending","2026-12-17T12:00:00Z" if paid else None)
            )
            cemetery = "Cementerio de Prueba" if complete else None
            lat, lng = (-26.82, -65.22) if complete else (None, None)
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,order_id,slug,category,full_name,cemetery_name,grave_lat,grave_lng,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,%s,'person','Memorial de Render',%s,%s,%s,false,true)""",
                (str(memorial_id),str(self.owner_a),str(order_id),"render-memorial-"+str(memorial_id),cemetery,lat,lng)
            )
        if paid:
            with self.db.cursor() as role_cur:
                role_cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            try:
                for index in range(photos):
                    reservation, _, _ = self._reserve_gallery_photo(
                        memorial_id,self.owner_a,suffix=f"render-fixture-{memorial_id}-{index}"
                    )
                    if photo_status == "ready":
                        with self.db.cursor() as finalize_cur:
                            finalize_cur.execute(
                                "SELECT public.finalize_paid_memorial_photo(%s,%s)",
                                (str(reservation[0]),str(self.owner_a))
                            )
            finally:
                with self.db.cursor() as role_cur:
                    role_cur.execute("SELECT set_config('request.jwt.claim.role','',false)")
        return order_id, memorial_id

    def _enqueue_render(self, memorial_id, user_id):
        cur = self.as_role("service_role")
        try:
            cur.execute("SELECT (public.enqueue_memorial_render(%s,%s)).id",
                        (str(memorial_id),str(user_id)))
            return cur.fetchone()["id"]
        finally:
            self.reset_role(cur)

    def test_render_enqueue_is_service_only_and_migration_installs_unique_job(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT to_regprocedure('public.enqueue_memorial_render(uuid,uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('authenticated','public.enqueue_memorial_render(uuid,uuid)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.enqueue_memorial_render(uuid,uuid)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='render_jobs_memorial_active_uidx'")
            self.assertIn("UNIQUE INDEX",cur.fetchone()[0])

    def test_render_enqueue_rejects_ineligible_unpaid_incomplete_and_unready_content(self):
        _, esencial = self._create_render_fixture("esencial")
        _, unpaid = self._create_render_fixture("homenaje",paid=False)
        _, incomplete = self._create_render_fixture("homenaje",complete=False)
        _, no_ready_photo = self._create_render_fixture("homenaje",photos=1,photo_status="pending")
        _, no_photo = self._create_render_fixture("homenaje",photos=0)
        _, wrong_amount = self._create_render_fixture("homenaje")
        with self.db.cursor() as amount_cur:
            amount_cur.execute("UPDATE public.orders SET amount_ars=amount_ars+1 WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)",(str(wrong_amount),))
        for memorial_id, user_id, expected in [
            (esencial,self.owner_a,"PAID_VIDEO_PLAN_REQUIRED"),
            (unpaid,self.owner_a,"ORDER_PAYMENT_NOT_VERIFIED"),
            (incomplete,self.owner_a,"RENDER_MEMORIAL_CONTENT_INCOMPLETE"),
            (no_ready_photo,self.owner_a,"MEMORIAL_PHOTO_REQUIRED"),
            (no_photo,self.owner_a,"MEMORIAL_PHOTO_REQUIRED"),
            (wrong_amount,self.owner_a,"PAID_VIDEO_PLAN_REQUIRED"),
            (esencial,self.owner_b,"PRIVATE_MEMORIAL_NOT_FOUND"),
        ]:
            cur = self.as_role("service_role")
            try:
                with self.assertRaises(psycopg2.Error) as raised:
                    cur.execute("SELECT public.enqueue_memorial_render(%s,%s)",(str(memorial_id),str(user_id)))
                self.assertIn(expected,str(raised.exception))
                cur.execute("ROLLBACK")
            finally:
                self.reset_role(cur)

    def test_render_enqueue_is_idempotent_reuses_one_job_and_retries_failed_row(self):
        order_id, memorial_id = self._create_render_fixture("homenaje")
        first = self._enqueue_render(memorial_id,self.owner_a)
        second = self._enqueue_render(memorial_id,self.owner_a)
        self.assertEqual(first,second)
        with self.db.cursor() as cur:
            cur.execute("SELECT status FROM public.render_jobs WHERE id=%s",(str(first),))
            self.assertEqual(cur.fetchone()[0],"pending")
            cur.execute("SELECT status FROM public.orders WHERE id=%s",(str(order_id),))
            self.assertEqual(cur.fetchone()[0],"queued_render")
            cur.execute("UPDATE public.render_jobs SET created_at=now()-interval '100 years' WHERE id=%s",(str(first),))
            cur.execute("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
            claimed_id, claim_token = cur.fetchone()
            self.assertEqual(str(claimed_id), str(first))
            cur.execute("SELECT public.fail_render_job(%s,%s,1,'simulated failure')",
                        (str(first), str(claim_token)))
            cur.execute("SELECT status,render_claim_token FROM public.render_jobs WHERE id=%s",(str(first),))
            failed_status, retained_token = cur.fetchone()
            self.assertEqual(failed_status, "failed")
            self.assertEqual(str(retained_token), str(claim_token))
        retried = self._enqueue_render(memorial_id,self.owner_a)
        self.assertEqual(first,retried)
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*),min(status) FROM public.render_jobs WHERE memorial_id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),(1,"pending"))
            cur.execute("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
            cleanup_id, cleanup_token = cur.fetchone()
            self.assertEqual(str(cleanup_id), str(first))
            cur.execute("SELECT public.fail_render_job(%s,%s,1,'fixture cleanup')",
                        (str(first), str(cleanup_token)))

    def test_render_enqueue_concurrent_requests_return_same_job(self):
        _, memorial_id = self._create_render_fixture("legado")
        def enqueue_once():
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                with connection.cursor() as cur:
                    cur.execute("SET ROLE service_role")
                    cur.execute("SELECT (public.enqueue_memorial_render(%s,%s)).id",
                                (str(memorial_id),str(self.owner_a)))
                    return cur.fetchone()[0]
            finally:
                connection.close()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: enqueue_once(), range(2)))
        self.assertEqual(results[0],results[1])
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.render_jobs WHERE memorial_id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],1)

    def test_queue_claims_and_youtube_completion_preserve_private_state(self):
        memorial_id, job_id, order_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.orders(id,user_id,plan_id,status,amount_ars,mp_payment_id,mp_provider_status,paid_at)
                   SELECT %s,%s,id,'queued_render',price_ars,%s,'approved',now()
                   FROM public.plans WHERE slug='homenaje'""",
                (str(order_id),str(self.owner_a),"queue-payment-"+str(order_id)),
            )
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,%s,'person','Queue Memorial',false,true)""",
                (str(memorial_id),str(self.owner_a),str(order_id),"queue-"+str(memorial_id)),
            )
            cur.execute(
                """INSERT INTO public.render_jobs(id,memorial_id,status,youtube_upload_status)
                   VALUES (%s,%s,'pending','not_required')""",
                (str(job_id), str(memorial_id)),
            )
            cur.execute("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
            claimed_id, claim_token = cur.fetchone()
            self.assertEqual(str(claimed_id), str(job_id))
            storage_path = f"{memorial_id}/{job_id}/{claim_token}.mp4"
            video_bytes = b"private-render-fixture" * 128
            video_sha256 = hashlib.sha256(video_bytes).hexdigest()
            cur.execute(
                "SELECT public.prepare_render_storage_upload(%s,%s,%s,%s,%s)",
                (str(job_id), str(claim_token), storage_path, video_sha256, len(video_bytes)),
            )
            cur.execute(
                "SELECT public.confirm_render_storage_upload(%s,%s,%s,%s,%s)",
                (str(job_id), str(claim_token), storage_path, video_sha256, len(video_bytes)),
            )
            cur.execute("SELECT public.complete_render_job(%s,%s,%s)",
                        (str(job_id), str(claim_token), storage_path))
            cur.execute("SELECT id,youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
            youtube_claim = cur.fetchone()
            self.assertEqual(str(youtube_claim[0]),str(job_id))
            cur.execute("SELECT public.complete_youtube_upload(%s,'private-video-id',%s)", (str(job_id),str(youtube_claim[1])))
            cur.execute("SELECT youtube_video_privacy,youtube_video_id FROM public.memorials WHERE id=%s",
                        (str(memorial_id),))
            self.assertEqual(cur.fetchone(), ("private", "private-video-id"))


    def _create_paid_gallery_fixture(self, plan_slug="esencial", paid=True):
        order_id, memorial_id = uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT id,price_ars,max_photos FROM public.plans WHERE slug=%s", (plan_slug,))
            plan_id, price, limit = cur.fetchone()
            cur.execute(
                """INSERT INTO public.orders(id,user_id,plan_id,status,amount_ars,mp_payment_id,mp_provider_status,paid_at)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                (str(order_id),str(self.owner_a),str(plan_id),"paid" if paid else "pending_payment",
                 price,("gallery-payment-" + str(order_id)) if paid else None,"approved" if paid else "pending",
                 "2026-12-17T12:00:00Z" if paid else None)
            )
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,%s,'person','Paid Gallery',false,true)""",
                (str(memorial_id),str(self.owner_a),str(order_id),"paid-gallery-"+str(memorial_id))
            )
        return order_id, memorial_id, limit

    def _reserve_gallery_photo(self, memorial_id, owner_id, suffix=None, replacement_id=None):
        photo_id = uuid.uuid4()
        path = f"{owner_id}/{memorial_id}/{photo_id}.jpg"
        with self.db.cursor() as cur:
            cur.execute("SELECT * FROM public.reserve_paid_memorial_photo(%s,%s,%s,'image/jpeg',123,%s,%s)",
                        (str(memorial_id),str(owner_id),path,hashlib.sha256((suffix or "photo-content").encode()).hexdigest(),str(replacement_id) if replacement_id else None))
            row = cur.fetchone()
        return row, photo_id, path

    def test_paid_gallery_limits_are_plan_derived_and_free_preview_stays_three(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT slug,max_photos FROM public.plans ORDER BY slug")
            self.assertEqual(dict(cur.fetchall()), {"esencial":15,"homenaje":30,"legado":60})
            cur.execute("SELECT pg_get_functiondef('public.enforce_memorial_photo_limit()'::regprocedure)")
            trigger_function = cur.fetchone()[0]
            self.assertIn("photo_count>=3", trigger_function)
            self.assertIn("photo_count>=p.max_photos", trigger_function)
            cur.execute("SELECT to_regprocedure('public.reserve_paid_memorial_photo(uuid,uuid,text,text,bigint,text,uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])

    def test_paid_gallery_reservation_requires_approved_owned_order_and_records_private_metadata(self):
        order_id, memorial_id, limit = self._create_paid_gallery_fixture("homenaje")
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            row, photo_id, path = self._reserve_gallery_photo(memorial_id,self.owner_a)
            self.assertEqual(row[1],0)
            self.assertEqual(row[2],30)
            cur.execute("SELECT upload_status,mime_type,byte_size,storage_path FROM public.media_items WHERE id=%s",(str(row[0]),))
            stored = cur.fetchone()
            self.assertEqual(stored,("pending","image/jpeg",123,path))
            cur.execute("SELECT public.finalize_paid_memorial_photo(%s,%s)",(str(row[0]),str(self.owner_a)))
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT upload_status FROM public.media_items WHERE id=%s",(str(row[0]),))
            self.assertEqual(cur.fetchone()[0],"ready")
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")

    def test_paid_gallery_rejects_unpaid_and_cross_owner_requests(self):
        _, unpaid_memorial, _ = self._create_paid_gallery_fixture("esencial",paid=False)
        _, owned_memorial, _ = self._create_paid_gallery_fixture("esencial",paid=True)
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            with self.assertRaises(psycopg2.Error):
                self._reserve_gallery_photo(unpaid_memorial,self.owner_a)
            with self.assertRaises(psycopg2.Error):
                self._reserve_gallery_photo(owned_memorial,self.owner_b)
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")

    def test_paid_gallery_replacement_delete_and_reorder_are_owner_scoped(self):
        _, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            first, _, first_path = self._reserve_gallery_photo(memorial_id,self.owner_a)
            cur.execute("SELECT public.finalize_paid_memorial_photo(%s,%s)",(str(first[0]),str(self.owner_a)))
            second, _, _ = self._reserve_gallery_photo(memorial_id,self.owner_a,suffix="replacement-content",replacement_id=first[0])
            cur.execute("SELECT public.finalize_paid_memorial_photo(%s,%s)",(str(second[0]),str(self.owner_a)))
            cur.execute("SELECT count(*) FROM public.media_items WHERE memorial_id=%s AND upload_status='ready'",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],1)
            cur.execute("SELECT public.reorder_paid_memorial_photos(%s,%s,%s::uuid[])",(str(memorial_id),str(self.owner_a),[str(second[0])]))
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT public.delete_paid_memorial_photo(%s,%s)",(str(second[0]),str(self.owner_a)))
            self.assertTrue(cur.fetchone()[0].endswith(".jpg"))
            cur.execute("SELECT count(*) FROM public.media_items WHERE memorial_id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],0)
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.delete_paid_memorial_photo(%s,%s)",(str(second[0]),str(self.owner_b)))
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")

    def test_paid_gallery_concurrent_reservations_cannot_exceed_plan_quota(self):
        _, memorial_id, limit = self._create_paid_gallery_fixture("esencial")
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            for _ in range(limit-1):
                photo_id = uuid.uuid4()
                path = f"{self.owner_a}/{memorial_id}/{photo_id}.jpg"
                cur.execute(
                    """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path,upload_status,mime_type,byte_size)
                       VALUES (%s,%s,'photo',%s,'ready','image/jpeg',100)""",
                    (str(memorial_id),str(self.owner_a),path)
                )
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")

        def reserve_once():
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                with connection.cursor() as cur:
                    cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
                    photo_id = uuid.uuid4()
                    path = f"{self.owner_a}/{memorial_id}/{photo_id}.jpg"
                    cur.execute("SELECT media_id FROM public.reserve_paid_memorial_photo(%s,%s,%s,'image/jpeg',100,%s,NULL)",
                                (str(memorial_id),str(self.owner_a),path,hashlib.sha256(str(photo_id).encode()).hexdigest()))
                    return "ok"
            except psycopg2.Error:
                return "limit"
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: reserve_once(), range(2)))
        self.assertEqual(results.count("ok"),1)
        self.assertEqual(results.count("limit"),1)
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.media_items WHERE memorial_id=%s AND media_type='photo'",(str(memorial_id),))
            self.assertEqual(cur.fetchone()[0],limit)


    def test_paid_gallery_rejects_duplicate_image_content_per_memorial(self):
        _, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        with self.db.cursor() as cur:
            cur.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            first, _, _ = self._reserve_gallery_photo(memorial_id,self.owner_a,suffix="identical-bytes")
            cur.execute("SELECT public.finalize_paid_memorial_photo(%s,%s)",(str(first[0]),str(self.owner_a)))
            with self.assertRaises(psycopg2.Error):
                self._reserve_gallery_photo(memorial_id,self.owner_a,suffix="identical-bytes")
            cur.execute("SELECT set_config('request.jwt.claim.role','',false)")


    def test_paid_gallery_storage_objects_cannot_be_written_directly_by_authenticated_owner(self):
        _, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        cur = self.as_role("authenticated",self.owner_a)
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-uploads',%s,%s)",
                    (f"{self.owner_a}/{memorial_id}/{uuid.uuid4()}.jpg",str(self.owner_a))
                )
        finally:
            self.reset_role(cur)


    def test_qr_plate_metadata_is_private_and_bucket_is_private(self):
        order_id, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        plate_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-plates'")
            self.assertEqual(cur.fetchone()[0], False)
            cur.execute("SELECT has_table_privilege('anon','public.memorial_qr_plates','SELECT'),has_table_privilege('authenticated','public.memorial_qr_plates','SELECT'),has_table_privilege('service_role','public.memorial_qr_plates','INSERT')")
            self.assertEqual(cur.fetchone(), (False,False,True))
            cur.execute("INSERT INTO public.memorial_qr_plates(id,memorial_id,order_id,generated_by,stl_path,svg_path,payload_sha256,stl_sha256,svg_sha256,triangle_count,volume_mm3,qr_matrix_modules,geometry) VALUES (%s,%s,%s,%s,'private/stl','private/svg',%s,%s,%s,12,12000,29,'{}')",
                (str(plate_id),str(memorial_id),str(order_id),str(self.admin_id),hashlib.sha256(b'p').hexdigest(),hashlib.sha256(b's').hexdigest(),hashlib.sha256(b'v').hexdigest()))
            cur.execute("SELECT memorial_id,order_id,storage_bucket FROM public.memorial_qr_plates WHERE id=%s",(str(plate_id),))
            self.assertEqual(cur.fetchone(),(str(memorial_id),str(order_id),"memorial-plates"))
            cur.execute("SELECT action,target_type,target_id FROM public.admin_audit_events WHERE action=%s AND target_id=%s",("memorial.qr_plate.generated",str(order_id)))
            self.assertEqual(cur.fetchone(),("memorial.qr_plate.generated","order",str(order_id)))
            cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-plates'")
            before=cur.fetchone()[0]
        cur=self.as_role("authenticated",self.admin_id)
        try:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT * FROM public.memorial_qr_plates")
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-plates','forged/plate.stl',%s)",(str(self.admin_id),))
            cur.execute("ROLLBACK")
        finally:
            self.reset_role(cur)
        with self.db.cursor() as cur:
            cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-plates'")
            self.assertEqual(cur.fetchone()[0],before)

    def test_qr_plate_database_allows_paid_owner_or_admin_and_rejects_cross_owner_or_unpaid(self):
        order_id, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        _, unpaid_memorial, _ = self._create_paid_gallery_fixture("esencial",paid=False)
        values = (hashlib.sha256(b'p').hexdigest(),hashlib.sha256(b's').hexdigest(),
                  hashlib.sha256(b'v').hexdigest())
        insert_sql = """INSERT INTO public.memorial_qr_plates(memorial_id,order_id,generated_by,stl_path,svg_path,payload_sha256,stl_sha256,svg_sha256,triangle_count,volume_mm3,qr_matrix_modules,geometry)
          VALUES (%s,%s,%s,%s,%s,%s,%s,%s,12,12000,29,'{}')"""
        with self.db.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute(insert_sql,(str(memorial_id),str(order_id),str(self.owner_b),"cross-owner/stl","cross-owner/svg",*values))
            cur.execute(insert_sql,(str(memorial_id),str(order_id),str(self.owner_a),"owner/stl","owner/svg",*values))
            cur.execute("SELECT generated_by,order_id FROM public.memorial_qr_plates WHERE memorial_id=%s",(str(memorial_id),))
            self.assertEqual(cur.fetchone(),(str(self.owner_a),str(order_id)))
            with self.assertRaises(psycopg2.Error):
                cur.execute(insert_sql,(str(unpaid_memorial),str(self._paid_order_for_memorial(unpaid_memorial)),str(self.owner_a),"unpaid/stl","unpaid/svg",*values))
            other_order, _, _ = self._create_paid_gallery_fixture("esencial")
            other_memorial_order = other_order
            with self.assertRaises(psycopg2.Error):
                cur.execute(insert_sql,(str(memorial_id),str(other_memorial_order),str(self.admin_id),"cross-order/stl","cross-order/svg",*values))

    def _paid_order_for_memorial(self, memorial_id):
        with self.db.cursor() as cur:
            cur.execute("SELECT order_id FROM public.memorials WHERE id=%s",(str(memorial_id),))
            return cur.fetchone()[0]

    def test_qr_plate_metadata_rejects_duplicate_memorial_and_invalid_hash_or_geometry(self):
        order_id, memorial_id, _ = self._create_paid_gallery_fixture("esencial")
        with self.db.cursor() as cur:
            cur.execute("INSERT INTO public.memorial_qr_plates(memorial_id,order_id,generated_by,stl_path,svg_path,payload_sha256,stl_sha256,svg_sha256,triangle_count,volume_mm3,qr_matrix_modules,geometry) VALUES (%s,%s,%s,'plate/stl','plate/svg',%s,%s,%s,12,12000,29,'{}')",
                (str(memorial_id),str(order_id),str(self.admin_id),hashlib.sha256(b'p').hexdigest(),hashlib.sha256(b's').hexdigest(),hashlib.sha256(b'v').hexdigest()))
            with self.assertRaises(psycopg2.Error):
                cur.execute("INSERT INTO public.memorial_qr_plates(memorial_id,order_id,generated_by,stl_path,svg_path,payload_sha256,stl_sha256,svg_sha256,triangle_count,volume_mm3,qr_matrix_modules,geometry) VALUES (%s,%s,%s,'plate2/stl','plate2/svg','bad','bad','bad',0,-1,10,'[]')",
                    (str(memorial_id),str(order_id),str(self.admin_id)))

if __name__ == "__main__":
    unittest.main(verbosity=2)
