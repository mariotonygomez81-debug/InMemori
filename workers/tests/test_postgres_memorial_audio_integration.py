from __future__ import annotations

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


class PrivateMemorialAudioPostgreSQLTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") != "1":
            raise RuntimeError("This suite requires the disposable full migration chain.")
        cls.admin = psycopg2.connect(DATABASE_URL)
        cls.admin.autocommit = True

    @classmethod
    def tearDownClass(cls):
        cls.admin.close()

    def connect_service(self):
        connection = psycopg2.connect(DATABASE_URL)
        with connection.cursor() as cursor:
            cursor.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
        connection.commit()
        return connection

    def fixture(self, *, with_track=True):
        owner_id, order_id, memorial_id = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
        track_id, attempt_id = str(uuid.uuid4()), str(uuid.uuid4())
        storage_path = f"{owner_id}/{memorial_id}/audio/{attempt_id}.mp3"
        with self.admin.cursor() as cursor:
            cursor.execute(
                "INSERT INTO auth.users(id,email) VALUES (%s,%s)",
                (owner_id, f"{owner_id}@audio.test"),
            )
            cursor.execute(
                """INSERT INTO public.orders
                   (id,user_id,plan_id,status,amount_ars,commission_ars,
                    mp_payment_id,mp_provider_status,paid_at)
                   SELECT %s,%s,id,'paid',50000,0,%s,'approved',now()
                   FROM public.plans WHERE slug='homenaje'""",
                (order_id, owner_id, f"payment-{order_id}"),
            )
            cursor.execute(
                """INSERT INTO public.memorials
                   (id,user_id,order_id,slug,category,full_name,cemetery_name,
                    grave_lat,grave_lng,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,%s,'person','Audio integration fixture',
                    'Cementerio de prueba',-26.8,-65.2,false,true)""",
                (memorial_id, owner_id, order_id, f"audio-{memorial_id}"),
            )
            cursor.execute("SELECT set_config('request.jwt.claim.role','service_role',false)")
            cursor.execute(
                """INSERT INTO public.media_items
                   (memorial_id,owner_id,media_type,storage_path,upload_status)
                   VALUES (%s,%s,'photo',%s,'ready')""",
                (memorial_id, owner_id, f"{owner_id}/{memorial_id}/{uuid.uuid4()}.jpg"),
            )
            if with_track:
                cursor.execute(
                    """INSERT INTO public.memorial_audio_tracks
                       (id,attempt_id,owner_id,memorial_id,storage_path,mime_type,
                        byte_size,content_sha256,status,is_selected,ready_at)
                       VALUES (%s,%s,%s,%s,%s,'audio/mpeg',1048576,%s,'ready',true,now())""",
                    (track_id, attempt_id, owner_id, memorial_id, storage_path, "a" * 64),
                )
        return owner_id, order_id, memorial_id, track_id, storage_path

    def call_audio_enqueue(self, connection, owner_id, memorial_id, track_id):
        with connection.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute(
                """SELECT id,status,music_track_id,options
                   FROM public.enqueue_memorial_render_with_audio(
                     %s,%s,%s::jsonb
                   )""",
                (
                    memorial_id,
                    owner_id,
                    __import__("json").dumps({
                        "voice_id": "es-AR-ElenaNeural",
                        "include_narration": True,
                        "music_track": "memorial_track",
                        "music_track_id": track_id,
                    }),
                ),
            )
            return cursor.fetchone()

    def test_00_stale_pending_reservation_becomes_durable_cleanup_tombstone(self):
        # This opt-in is an operator assertion that DATABASE_URL targets a disposable,
        # exclusively reserved PostgreSQL database. It is not a database-level mutex.
        if os.environ.get("INMEMORI_PG_DISPOSABLE_EXCLUSIVE") != "1":
            self.skipTest("requires an exclusively reserved disposable PostgreSQL database")

        # Check every pending reservation and every tombstone, without age/lease filters.
        with self.admin.cursor() as cursor:
            cursor.execute(
                "SELECT count(*) FROM public.memorial_audio_tracks WHERE status='pending'"
            )
            self.assertEqual(cursor.fetchone()[0], 0, "foreign pending reservations exist")
            cursor.execute("SELECT count(*) FROM public.memorial_audio_storage_cleanup")
            self.assertEqual(cursor.fetchone()[0], 0, "foreign cleanup tombstones exist")

        owner, _order, memorial, _unused_track, _unused_path = self.fixture(with_track=False)
        # Keep reservation, age adjustment, claims and assertions in one transaction.
        # Any interference/assertion failure rolls back the reservation and every lease.
        with self.admin.cursor() as cursor:
            cursor.execute("BEGIN")
            try:
                cursor.execute(
                    "SELECT set_config('request.jwt.claim.role','service_role',true)"
                )
                cursor.execute(
                    """SELECT track_id,attempt_id,storage_path
                       FROM public.reserve_memorial_audio_track(%s,%s,%s,%s,%s)""",
                    (memorial, owner, "audio/mpeg", 1048576, "a" * 64),
                )
                reservation = cursor.fetchone()
                self.assertIsNotNone(reservation)
                track_id, _attempt_id, storage_path = map(str, reservation)

                # The admin connection is autocommit=True; SET LOCAL is scoped to this
                # explicit transaction and disabled triggers only for the timestamp edit.
                cursor.execute("SET LOCAL session_replication_role = replica")
                cursor.execute(
                    """UPDATE public.memorial_audio_tracks
                       SET created_at=clock_timestamp()-interval '16 minutes'
                       WHERE id=%s AND status='pending'""",
                    (track_id,),
                )
                self.assertEqual(cursor.rowcount, 1)
                cursor.execute("SET LOCAL session_replication_role = origin")

                cursor.execute(
                    "SELECT track_id,storage_path,lease_token FROM public.claim_memorial_audio_storage_cleanup(1)"
                )
                first_claims = cursor.fetchall()
                self.assertLessEqual(len(first_claims), 1, "p_limit=1 returned multiple cleanup claims")
                self.assertTrue(
                    all(str(row[0]) == track_id for row in first_claims),
                    "claim returned a foreign tombstone; rolling back all leases",
                )
                matching = [row for row in first_claims if str(row[0]) == track_id]
                # The stale-pending CTE may create the tombstone without leasing it
                # until the following SQL statement; do not assume a first-call lease.
                if not matching:
                    cursor.execute(
                        "SELECT track_id,storage_path,lease_token FROM public.claim_memorial_audio_storage_cleanup(1)"
                    )
                    second_claims = cursor.fetchall()
                    self.assertLessEqual(len(second_claims), 1, "p_limit=1 returned multiple cleanup claims")
                    self.assertTrue(
                        all(str(row[0]) == track_id for row in second_claims),
                        "claim returned a foreign tombstone; rolling back all leases",
                    )
                    matching = [row for row in second_claims if str(row[0]) == track_id]
                self.assertEqual(len(matching), 1, "a p_limit=1 claim must lease the new tombstone")
                self.assertEqual(matching[0][1], storage_path)
                self.assertIsNotNone(matching[0][2])

                cursor.execute(
                    """SELECT t.status,t.is_selected,q.storage_path,q.attempts,
                              q.lease_token,q.requested_at
                       FROM public.memorial_audio_tracks t
                       JOIN public.memorial_audio_storage_cleanup q ON q.track_id=t.id
                       WHERE t.id=%s""",
                    (track_id,),
                )
                status, selected, journal_path, attempts, lease_token, requested_at = cursor.fetchone()
                self.assertEqual(status, "deleting")
                self.assertFalse(selected)
                self.assertEqual(journal_path, storage_path)
                self.assertEqual(attempts, 1)
                self.assertEqual(str(lease_token), str(matching[0][2]))
                self.assertIsNotNone(requested_at)
                cursor.execute("COMMIT")
            except BaseException:
                cursor.execute("ROLLBACK")
                raise


    def test_service_role_enqueue_persists_track_reference_and_audio_snapshot(self):

        owner, _order, memorial, track, _path = self.fixture()
        connection = self.connect_service()
        try:
            result = self.call_audio_enqueue(connection, owner, memorial, track)
            connection.commit()
        finally:
            connection.close()
        self.assertEqual(result["status"], "pending")
        self.assertEqual(str(result["music_track_id"]), track)
        self.assertEqual(result["options"]["music_track"], "memorial_track")
        self.assertEqual(result["options"]["voice_id"], "es-AR-ElenaNeural")
        self.assertTrue(result["options"]["include_narration"])

    def test_enqueue_rejects_a_track_from_another_memorial_or_owner(self):
        owner, _order, memorial, _track, _path = self.fixture()
        other_owner, _o2, _m2, other_track, _p2 = self.fixture()
        connection = self.connect_service()
        try:
            with self.assertRaises(psycopg2.Error):
                self.call_audio_enqueue(connection, owner, memorial, other_track)
            connection.rollback()
        finally:
            connection.close()

    def test_cleanup_is_blocked_while_pending_render_references_track(self):
        owner, _order, memorial, track, _path = self.fixture()
        connection = self.connect_service()
        try:
            self.call_audio_enqueue(connection, owner, memorial, track)
            with connection.cursor() as cursor:
                with self.assertRaises(psycopg2.Error):
                    cursor.execute(
                        "SELECT public.request_delete_memorial_audio_track(%s,%s)",
                        (track, owner),
                    )
            connection.rollback()
        finally:
            connection.close()

    def test_tombstone_claim_is_exclusive_token_fenced_and_recurring(self):
        owner, _order, memorial, track, path = self.fixture()
        connection = self.connect_service()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT public.request_delete_memorial_audio_track(%s,%s)",
                    (track, owner),
                )
                cursor.execute(
                    "UPDATE public.memorial_audio_storage_cleanup SET next_attempt_at=now() WHERE track_id=%s",
                    (track,),
                )
                cursor.execute(
                    """SELECT track_id,storage_path,lease_token
                       FROM public.claim_memorial_audio_storage_cleanup(10)"""
                )
                claim = cursor.fetchone()
                self.assertIsNotNone(claim)
                self.assertEqual(str(claim[0]), track)
                self.assertEqual(claim[1], path)
                token = str(claim[2])
                cursor.execute("SELECT track_id FROM public.claim_memorial_audio_storage_cleanup(10)")
                self.assertIsNone(cursor.fetchone())
                cursor.execute(
                    "SELECT public.complete_memorial_audio_storage_cleanup(%s,%s,%s)",
                    (track, path, str(uuid.uuid4())),
                )
                self.assertFalse(cursor.fetchone()[0])
                cursor.execute(
                    "SELECT public.complete_memorial_audio_storage_cleanup(%s,%s,%s)",
                    (track, path, token),
                )
                self.assertTrue(cursor.fetchone()[0])
                cursor.execute(
                    """SELECT t.status,q.lease_token,q.last_delete_confirmed_at,
                              q.next_attempt_at > now()+interval '14 minutes'
                       FROM public.memorial_audio_tracks t
                       JOIN public.memorial_audio_storage_cleanup q ON q.track_id=t.id
                       WHERE t.id=%s""",
                    (track,),
                )
                status, lease, confirmed, scheduled = cursor.fetchone()
                self.assertEqual(status, "deleting")
                self.assertIsNone(lease)
                self.assertIsNotNone(confirmed)
                self.assertTrue(scheduled)
            connection.commit()
        finally:
            connection.close()

    def test_enqueue_and_delete_use_memorial_before_track_lock_order(self):
        owner, _order, memorial, track, _path = self.fixture()
        memorial_locked = threading.Event()
        allow_delete = threading.Event()

        def delete_transaction():
            connection = self.connect_service()
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SET LOCAL lock_timeout='5s'")
                    cursor.execute("SELECT id FROM public.memorials WHERE id=%s FOR UPDATE", (memorial,))
                    memorial_locked.set()
                    if not allow_delete.wait(timeout=5):
                        raise AssertionError("test synchronization timed out")
                    cursor.execute(
                        "SELECT public.request_delete_memorial_audio_track(%s,%s)",
                        (track, owner),
                    )
                connection.commit()
                return "deleted"
            except Exception:
                connection.rollback()
                raise
            finally:
                connection.close()

        def enqueue_transaction():
            if not memorial_locked.wait(timeout=5):
                raise AssertionError("delete transaction did not lock memorial")
            connection = self.connect_service()
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SET LOCAL lock_timeout='5s'")
                    try:
                        cursor.execute(
                            """SELECT id FROM public.enqueue_memorial_render_with_audio(
                               %s,%s,%s::jsonb)""",
                            (
                                memorial, owner,
                                __import__("json").dumps({
                                    "voice_id": "es-AR-ElenaNeural",
                                    "include_narration": True,
                                    "music_track": "memorial_track",
                                    "music_track_id": track,
                                }),
                            ),
                        )
                        connection.commit()
                        return "enqueued"
                    except psycopg2.Error:
                        connection.rollback()
                        return "track_no_longer_available"
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            delete_future = pool.submit(delete_transaction)
            self.assertTrue(memorial_locked.wait(timeout=5))
            enqueue_future = pool.submit(enqueue_transaction)
            allow_delete.set()
            self.assertEqual(delete_future.result(timeout=8), "deleted")
            self.assertEqual(enqueue_future.result(timeout=8), "track_no_longer_available")

    def test_sql_functions_are_service_role_only_and_migration_uses_valid_dollar_quotes(self):
        migration = (ROOT / "supabase/migrations/042_private_memorial_audio_tracks.sql").read_text()
        self.assertNotRegex(migration, r"as \$(?:\n|$)")
        self.assertIn("from public.memorials", migration)
        enqueue = migration.split(
            "create or replace function public.enqueue_memorial_render_with_audio(", 1
        )[1].split("revoke all on function public.enqueue_memorial_audio_cleanup", 1)[0]
        self.assertLess(
            enqueue.index("from public.memorials"),
            enqueue.index("from public.memorial_audio_tracks"),
        )
        signatures = [
            "public.claim_memorial_audio_storage_cleanup(integer)",
            "public.complete_memorial_audio_storage_cleanup(uuid,text,uuid)",
            "public.release_memorial_audio_storage_cleanup(uuid,uuid,text)",
            "public.enqueue_memorial_render_with_audio(uuid,uuid,jsonb)",
        ]
        with self.admin.cursor() as cursor:
            for signature in signatures:
                cursor.execute(
                    "SELECT has_function_privilege('service_role',%s,'EXECUTE')", (signature,)
                )
                self.assertTrue(cursor.fetchone()[0], signature)
                for role in ("anon", "authenticated"):
                    cursor.execute(
                        "SELECT has_function_privilege(%s,%s,'EXECUTE')", (role, signature)
                    )
                    self.assertFalse(cursor.fetchone()[0], (role, signature))


if __name__ == "__main__":
    unittest.main(verbosity=2)
