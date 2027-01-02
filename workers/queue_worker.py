"""InMemori asynchronous memorial MP4 renderer."""
from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import re
import signal
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

import edge_tts
from PIL import Image, ImageOps
from supabase import Client, create_client
from workers.worker_runtime import write_heartbeat
from workers.preview_cleanup import cleanup_expired_preview_drafts
from workers.public_storage_cleanup import cleanup_pending_public_storage
from workers.paid_photo_cleanup import cleanup_paid_photo_storage
from workers.private_memorial_audio import download_memorial_audio_track
from workers.memorial_audio_cleanup import cleanup_private_memorial_audio
from workers.time_capsule_delivery_cleanup import cleanup_expired_time_capsule_attachments
from workers.time_capsule_media_storage_cleanup import cleanup_time_capsule_media_storage
from workers.runtime_config import positive_int
from workers.visual_composition import automatic_visual_plan, scene_filter, STYLES

LOG = logging.getLogger("inmemori.renderer")
PHOTO_BUCKET = os.getenv("RENDER_PHOTO_BUCKET", "memorial-uploads")
VIDEO_BUCKET = os.getenv("YOUTUBE_VIDEO_BUCKET", "memorial-videos")
POLL_SECONDS = positive_int("RENDER_POLL_SECONDS", 5)
PREVIEW_CLEANUP_INTERVAL_SECONDS = positive_int("PREVIEW_CLEANUP_INTERVAL_SECONDS", 3600)
PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS = positive_int("PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS", 900)
PAID_PHOTO_CLEANUP_INTERVAL_SECONDS = positive_int("PAID_PHOTO_CLEANUP_INTERVAL_SECONDS", 900)
PRIVATE_AUDIO_CLEANUP_INTERVAL_SECONDS = positive_int("PRIVATE_AUDIO_CLEANUP_INTERVAL_SECONDS", 900)
TIME_CAPSULE_DELIVERY_CLEANUP_INTERVAL_SECONDS = positive_int("TIME_CAPSULE_DELIVERY_CLEANUP_INTERVAL_SECONDS", 900)
TIME_CAPSULE_MEDIA_CLEANUP_INTERVAL_SECONDS = positive_int("TIME_CAPSULE_MEDIA_CLEANUP_INTERVAL_SECONDS", 300)
COMPLETED_RENDER_UPLOAD_RECONCILIATION_INTERVAL_SECONDS = positive_int("COMPLETED_RENDER_UPLOAD_RECONCILIATION_INTERVAL_SECONDS", 900)
CAPSULE_RELEASE_INTERVAL_SECONDS = positive_int("CAPSULE_RELEASE_INTERVAL_SECONDS", 60)
MAX_ATTEMPTS = positive_int("RENDER_MAX_ATTEMPTS", 5)
CONCURRENCY = positive_int("RENDER_CONCURRENCY", 1)
VOICE = os.getenv("RENDER_VOICE", "es-AR-ElenaNeural")
MUSIC_PATH = os.getenv("RENDER_MUSIC_PATH", "").strip()
MEMORIAL_AUDIO_WORKER_RELEASED = False  # Independent fail-closed release latch.
MUSIC_MAX_BYTES = 50 * 1024 * 1024
MUSIC_SUFFIXES = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".flac"}
STOP_REQUESTED = threading.Event()


def required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def db_client() -> Client:
    return create_client(
        required_env("NEXT_PUBLIC_SUPABASE_URL"),
        required_env("SUPABASE_SERVICE_ROLE_KEY"),
    )


def run(command: list[str]) -> None:
    subprocess.run(command, check=True, capture_output=True, text=True)


def progress(db: Client, job_id: str, claim_token: str, value: int, step: str) -> None:
    if not 0 <= value <= 100:
        raise ValueError("Render progress must be between 0 and 100.")
    if not step.strip():
        raise ValueError("Render progress step cannot be empty.")
    # The database function applies GREATEST(existing_progress, requested_progress)
    # under one row lock, so concurrent updates and retries cannot move progress back.
    db.rpc(
        "advance_render_progress",
        {"p_job_id": job_id, "p_claim_token": claim_token, "p_progress": value, "p_step": step},
    ).execute()
    write_heartbeat("render", job_id=job_id, progress=value, step=step)


def release_due_time_capsules(db: Client) -> int:
    """Release only capsules eligible according to PostgreSQL's clock and consent state."""
    result = db.rpc("release_due_time_capsules", {"p_limit": 500}).execute()
    data = result.data or {}
    return int(data.get("released_count", 0))


def capsule_release_scheduler() -> None:
    """Independent timer: long FFmpeg jobs must not delay scheduled capsule releases."""
    try:
        capsule_db = db_client()
    except Exception:
        LOG.exception("Time capsule release scheduler could not connect to the database")
        return
    interval = max(10, CAPSULE_RELEASE_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        try:
            released = release_due_time_capsules(capsule_db)
            if released:
                LOG.info("Released %s due time capsules", released)
        except Exception:
            LOG.exception("Scheduled time capsule release failed; render processing will continue")
        STOP_REQUESTED.wait(interval)


def claim_job(db: Client) -> dict[str, Any] | None:
    rows = db.rpc("claim_next_render_job", {"p_max_attempts": MAX_ATTEMPTS}).execute().data or []
    return rows[0] if rows else None


def download_photos(db: Client, memorial_id: str, folder: Path) -> list[Path]:
    response = (
        db.table("media_items")
        .select("storage_path,sort_order")
        .eq("memorial_id", memorial_id)
        .eq("media_type", "photo")
        .eq("upload_status", "ready")
        .order("sort_order")
        .execute()
    )
    photos: list[Path] = []
    for index, item in enumerate(response.data or []):
        source_path = folder / f"source-{index:03d}"
        source_path.write_bytes(
            db.storage.from_(PHOTO_BUCKET).download(item["storage_path"])
        )
        target = folder / f"photo-{index:03d}.jpg"
        with Image.open(source_path) as source:
            ImageOps.exif_transpose(source).convert("RGB").save(
                target, "JPEG", quality=92, optimize=True
            )
        source_path.unlink(missing_ok=True)
        photos.append(target)
    return photos


async def synthesize_narration(text: str, destination: Path, voice: str = VOICE) -> bool:
    text = " ".join(text.split()).strip()
    if not text:
        return False
    await edge_tts.Communicate(text[:12000], voice).save(str(destination))
    return destination.exists() and destination.stat().st_size > 0


def resolve_music_track(configured_path: str | None) -> Path | None:
    """Resolve an operator-supplied local instrumental track; never fetch remote media."""
    raw = (configured_path or "").strip()
    if not raw:
        return None
    candidate = Path(raw).expanduser()
    if not candidate.is_absolute():
        raise RuntimeError("RENDER_MUSIC_PATH debe ser una ruta local absoluta.")
    try:
        resolved = candidate.resolve(strict=True)
        metadata = resolved.stat()
    except OSError as error:
        raise RuntimeError("La pista instrumental configurada no está disponible.") from error
    if not resolved.is_file() or resolved.suffix.lower() not in MUSIC_SUFFIXES:
        raise RuntimeError("La pista instrumental debe ser un archivo de audio local compatible.")
    if metadata.st_size <= 0 or metadata.st_size > MUSIC_MAX_BYTES:
        raise RuntimeError("La pista instrumental debe pesar entre 1 byte y 50 MiB.")
    return resolved


def photo_aspect_ratios(photos: list[Path]) -> list[float]:
    ratios = []
    for photo in photos:
        with Image.open(photo) as image:
            ratios.append(round(image.width / max(1, image.height), 2))
    return ratios


def render_slideshow(
    photos: list[Path],
    output: Path,
    narration: Path | None,
    folder: Path,
    music: Path | None = None,
    visual_style: str = "auto",
) -> None:
    if not photos:
        raise RuntimeError("El homenaje no contiene fotografías.")

    plan = automatic_visual_plan(photo_aspect_ratios(photos), visual_style)
    segments: list[Path] = []
    for index, photo in enumerate(photos):
        segment = folder / f"segment-{index:03d}.mp4"
        run([
            "ffmpeg", "-y", "-loop", "1", "-i", str(photo), "-t", str(plan[index]["seconds"]),
            "-filter_threads", "1", "-vf", scene_filter(plan[index]),
            "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            str(segment),
        ])
        segments.append(segment)

    concat = folder / "concat.txt"
    concat.write_text(
        "".join(f"file '{path.as_posix()}'\n" for path in segments),
        encoding="utf-8",
    )
    silent = folder / "slideshow.mp4"
    run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat),
        "-c", "copy", str(silent),
    ])

    if narration and music:
        # The instrumental bed is looped to the slideshow duration and ducked
        # whenever narration is present, keeping speech intelligible.
        audio_filter = (
            "[2:a]volume=0.18[music];"
            "[music][1:a]sidechaincompress=threshold=0.035:ratio=8:attack=20:release=500[ducked];"
            "[ducked][1:a]amix=inputs=2:duration=longest:dropout_transition=2[aout]"
        )
        run([
            "ffmpeg", "-y", "-i", str(silent), "-i", str(narration),
            "-stream_loop", "-1", "-i", str(music),
            "-filter_complex", audio_filter,
            "-map", "0:v:0", "-map", "[aout]", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "160k", "-shortest",
            "-movflags", "+faststart", str(output),
        ])
    elif narration:
        run([
            "ffmpeg", "-y", "-i", str(silent), "-i", str(narration),
            "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "160k", "-shortest",
            "-movflags", "+faststart", str(output),
        ])
    elif music:
        run([
            "ffmpeg", "-y", "-i", str(silent), "-stream_loop", "-1", "-i", str(music),
            "-filter_complex", "[1:a]volume=0.18[aout]",
            "-map", "0:v:0", "-map", "[aout]", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "160k", "-shortest",
            "-movflags", "+faststart", str(output),
        ])
    else:
        run([
            "ffmpeg", "-y", "-i", str(silent), "-c:v", "copy", "-an",
            "-movflags", "+faststart", str(output),
        ])


def render_audio_options(job: dict[str, Any]) -> dict[str, Any]:
    """Validate persisted per-job options; legacy jobs receive safe defaults."""
    raw = job.get("options") or {}
    if not isinstance(raw, dict):
        raise RuntimeError("La configuración de audio del trabajo no es válida.")
    voice = raw.get("voice_id", VOICE)
    if voice not in {"es-AR-ElenaNeural", "es-AR-TomasNeural"}:
        raise RuntimeError("La voz configurada para el trabajo no está permitida.")
    narration = raw.get("include_narration", True)
    if not isinstance(narration, bool):
        raise RuntimeError("La opción de narración del trabajo no es válida.")
    music_track = raw.get("music_track", "default_instrumental" if MUSIC_PATH else "none")
    if music_track not in {"none", "default_instrumental", "memorial_track"}:
        raise RuntimeError("La pista musical configurada para el trabajo no está permitida.")
    track_id = job.get("music_track_id")
    if music_track == "memorial_track":
        if not MEMORIAL_AUDIO_WORKER_RELEASED:
            raise RuntimeError("La integración de pistas privadas permanece bloqueada por el release latch.")
        if not isinstance(track_id, str) or not re.fullmatch(
            r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", track_id
        ):
            raise RuntimeError("El trabajo no referencia una pista privada válida.")
    elif track_id is not None:
        raise RuntimeError("El trabajo contiene una referencia de audio inesperada.")
    return {"voice_id": voice, "include_narration": narration, "music_track": music_track}



class RenderUploadUnconfirmed(RuntimeError):
    """Storage state could not be established; keep the fenced claim for reconciliation."""


def _storage_object_not_found(error: Exception) -> bool:
    for attribute in ("status_code", "statusCode", "status"):
        if str(getattr(error, attribute, "")) == "404":
            return True
    code = str(getattr(error, "code", "")).lower()
    return code in {"not_found", "object_not_found", "nosuchkey"}


def _download_render_object(bucket: Any, path: str) -> bytes | None:
    try:
        content = bucket.download(path)
    except Exception as error:
        if _storage_object_not_found(error):
            return None
        raise RenderUploadUnconfirmed("RENDER_STORAGE_READ_UNCONFIRMED") from error
    if not isinstance(content, (bytes, bytearray, memoryview)):
        raise RenderUploadUnconfirmed("RENDER_STORAGE_READ_INVALID")
    return bytes(content)


def _render_upload_matches(content: bytes, expected_sha256: str, expected_size: int) -> bool:
    return len(content) == expected_size and hashlib.sha256(content).hexdigest() == expected_sha256


def _confirm_render_upload(
    db: Client, job_id: str, claim_token: str, storage_path: str,
    expected_sha256: str, expected_size: int,
) -> None:
    try:
        db.rpc(
            "confirm_render_storage_upload",
            {
                "p_job_id": job_id,
                "p_claim_token": claim_token,
                "p_storage_path": storage_path,
                "p_sha256": expected_sha256,
                "p_byte_size": expected_size,
            },
        ).execute()
    except Exception as error:
        raise RenderUploadUnconfirmed("RENDER_UPLOAD_CONFIRMATION_UNCONFIRMED") from error


def store_and_verify_render_output(
    db: Client, job_id: str, memorial_id: str, claim_token: str, output: Path
) -> str:
    """Persist an immutable upload intent and reconcile exact bytes before completion."""
    content = output.read_bytes()
    if len(content) < 1024:
        raise RuntimeError("RENDER_OUTPUT_INVALID")
    expected_size = len(content)
    expected_sha256 = hashlib.sha256(content).hexdigest()
    bucket = db.storage.from_(VIDEO_BUCKET)

    # Old attempts may have left a durable intent whose object materialized late.
    # Adopt it only after a byte-for-byte digest and size match.
    try:
        pending = db.rpc(
            "list_pending_render_storage_uploads",
            {"p_job_id": job_id, "p_claim_token": claim_token},
        ).execute().data
    except Exception as error:
        raise RenderUploadUnconfirmed("RENDER_UPLOAD_INTENTS_UNAVAILABLE") from error
    if not isinstance(pending, list):
        raise RenderUploadUnconfirmed("RENDER_UPLOAD_INTENTS_INVALID")

    for intent in pending:
        if not isinstance(intent, dict):
            raise RenderUploadUnconfirmed("RENDER_UPLOAD_INTENT_INVALID")
        old_path = intent.get("storage_path")
        old_hash = intent.get("sha256")
        old_size = intent.get("byte_size")
        old_token = intent.get("origin_claim_token")
        if (
            not isinstance(old_token, str)
            or not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", old_token)
            or old_path != f"{memorial_id}/{job_id}/{old_token}.mp4"
            or not isinstance(old_hash, str)
            or not re.fullmatch(r"[0-9a-f]{64}", old_hash)
            or not isinstance(old_size, int)
            or isinstance(old_size, bool)
            or old_size < 1
        ):
            raise RenderUploadUnconfirmed("RENDER_UPLOAD_INTENT_INVALID")
        stored = _download_render_object(bucket, old_path)
        if stored is None:
            continue
        if _render_upload_matches(stored, expected_sha256, expected_size) and (
            old_hash == expected_sha256 and old_size == expected_size
        ):
            _confirm_render_upload(db, job_id, claim_token, old_path, expected_sha256, expected_size)
            return old_path
        # A path containing different bytes is never adopted or overwritten.
        # Its intent remains durable so a later reconciliation can inspect it.

    storage_path = f"{memorial_id}/{job_id}/{claim_token}.mp4"
    db.rpc(
        "prepare_render_storage_upload",
        {
            "p_job_id": job_id,
            "p_claim_token": claim_token,
            "p_storage_path": storage_path,
            "p_sha256": expected_sha256,
            "p_byte_size": expected_size,
        },
    ).execute()

    upload_error: Exception | None = None
    try:
        bucket.upload(
            storage_path,
            content,
            file_options={"content-type": "video/mp4", "upsert": "false"},
        )
    except Exception as error:
        upload_error = error

    # Even a nominally successful upload is not completion evidence. Read the
    # exact private path back and compare both byte count and SHA-256.
    stored = _download_render_object(bucket, storage_path)
    if stored is None:
        if upload_error is not None:
            raise RuntimeError("RENDER_UPLOAD_FAILED_OBJECT_ABSENT") from upload_error
        raise RenderUploadUnconfirmed("RENDER_UPLOAD_NOT_YET_VISIBLE")
    if not _render_upload_matches(stored, expected_sha256, expected_size):
        raise RuntimeError("RENDER_STORAGE_OBJECT_CONTENT_MISMATCH") from upload_error

    _confirm_render_upload(db, job_id, claim_token, storage_path, expected_sha256, expected_size)
    return storage_path


def process_job(db: Client, job: dict[str, Any]) -> None:
    job_id = str(job["id"])
    memorial_id = str(job["memorial_id"])
    claim_token = str(job.get("render_claim_token") or "")
    if not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", claim_token):
        raise RuntimeError("El trabajo no contiene un token de ejecución vigente.")
    try:
        write_heartbeat("render", job_id=job_id, state="processing")
        with tempfile.TemporaryDirectory(prefix="inmemori-render-") as temp:
            folder = Path(temp)
            progress(db, job_id, claim_token, 10, "Preparando fotografías")
            photos = download_photos(db, memorial_id, folder)

            data = (
                db.table("memorials")
                .select("user_id,full_name,epitaph,biography_ai_enhanced,biography_raw")
                .eq("id", memorial_id)
                .single()
                .execute()
                .data or {}
            )

            audio_options = render_audio_options(job)
            progress(db, job_id, claim_token, 35, "Preparando narración")
            narration = folder / "narration.mp3"
            narration_text = "\n".join(filter(None, [
                data.get("full_name"),
                data.get("epitaph"),
                data.get("biography_ai_enhanced") or data.get("biography_raw"),
            ]))
            has_audio = audio_options["include_narration"] and asyncio.run(synthesize_narration(narration_text, narration, audio_options["voice_id"]))

            progress(db, job_id, claim_token, 55, "Renderizando video HD")
            output = folder / "memorial.mp4"
            if audio_options["music_track"] == "default_instrumental":
                music = resolve_music_track(MUSIC_PATH)
            elif audio_options["music_track"] == "memorial_track":
                music = download_memorial_audio_track(db, job, str(data.get("user_id") or ""), folder)
            else:
                music = None
            style = (job.get("options") or {}).get("visual_style", "auto")
            render_slideshow(photos, output, narration if has_audio else None, folder, music, visual_style=style if style in STYLES else "auto")
            if not output.exists() or output.stat().st_size < 1024:
                raise RuntimeError("FFmpeg no produjo un MP4 válido.")

            progress(db, job_id, claim_token, 82, "Guardando MP4 privado")
            storage_path = store_and_verify_render_output(
                db, job_id, memorial_id, claim_token, output
            )

            # The exact private object bytes are verified before the fenced completion.
            try:
                db.rpc(
                    "complete_render_job",
                    {"p_job_id": job_id, "p_claim_token": claim_token, "p_storage_path": storage_path},
                ).execute()
            except Exception as error:
                # The exact object and intent are already verified. Completion may
                # have committed despite a lost response; never fail this claim.
                raise RenderUploadUnconfirmed("RENDER_COMPLETION_UNCONFIRMED") from error
            write_heartbeat("render", job_id=job_id, state="idle", progress=85, step="MP4 privado guardado")
            LOG.info("Render %s stored and queued for private YouTube upload", job_id)

    except RenderUploadUnconfirmed as error:
        # Keep status=processing and the immutable upload intent. A later lease
        # can reconcile a late object without losing the previous attempt evidence.
        LOG.warning(
            "Render %s storage outcome is unconfirmed; preserving claim for reconciliation (%s)",
            job_id, str(error),
        )
        try:
            write_heartbeat("render", job_id=job_id, state="awaiting_storage_reconciliation",
                            step="Verificando MP4 privado")
        except Exception:
            LOG.exception("Render %s could not publish reconciliation heartbeat", job_id)
        return
    except Exception as error:  # noqa: BLE001 - persist failures for recovery
        attempts = int(job.get("render_attempts") or 1)
        try:
            db.rpc(
                "fail_render_job",
                {"p_job_id": job_id, "p_claim_token": claim_token,
                 "p_max_attempts": MAX_ATTEMPTS, "p_error_message": str(error)[:4000]},
            ).execute()
        except Exception as fencing_error:
            LOG.warning("Render job %s attempt lost its claim; stale result discarded (%s)",
                        job_id, type(fencing_error).__name__)
            return
        write_heartbeat("render", job_id=job_id, state="error", error=str(error)[:500])
        LOG.exception("Render job %s failed (attempt %s/%s)", job_id, attempts, MAX_ATTEMPTS)


def paid_photo_cleanup_scheduler() -> None:
    """Independent cleanup timer; long FFmpeg jobs must not delay paid photo deletion."""
    try:
        cleanup_db = db_client()
    except Exception:
        LOG.exception("Paid photo cleanup scheduler could not connect to the database")
        return
    interval = max(60, PAID_PHOTO_CLEANUP_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        try:
            metrics = cleanup_paid_photo_storage(cleanup_db, limit=100)
            LOG.info("Paid photo cleanup checked=%s removed=%s failed=%s oldest_pending_hours=%s",
                     metrics["checked"], metrics["removed"], metrics["failed"], metrics["oldest_pending_hours"])
            if metrics["failed"]:
                LOG.error("Paid photo cleanup alert: private photo objects remain queued for retry")
            if metrics["oldest_pending_hours"] is not None and metrics["oldest_pending_hours"] >= 24:
                LOG.error("Paid photo cleanup alert: oldest pending photo exceeds 24h target")
        except Exception as error:
            LOG.error("Paid photo cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(interval)



def run_private_memorial_audio_cleanup_cycle(cleanup_db: Any | None = None) -> tuple[dict[str, int | float | None] | None, Any | None]:
    """Run one cleanup cycle only after the independent worker release latch opens."""
    if not MEMORIAL_AUDIO_WORKER_RELEASED:
        return None, cleanup_db
    if cleanup_db is None:
        cleanup_db = db_client()
    metrics = cleanup_private_memorial_audio(cleanup_db, limit=100)
    return metrics, cleanup_db


def private_memorial_audio_cleanup_scheduler() -> None:
    """Independent scheduler; no DB or Storage access is allowed while its latch is closed."""
    cleanup_db = None
    interval = max(60, PRIVATE_AUDIO_CLEANUP_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        try:
            metrics, cleanup_db = run_private_memorial_audio_cleanup_cycle(cleanup_db)
            if metrics is not None:
                LOG.info(
                    "Private memorial audio cleanup checked=%s removed=%s failed=%s oldest_pending_hours=%s",
                    metrics["checked"], metrics["removed"], metrics["failed"], metrics["oldest_pending_hours"],
                )
                if metrics["failed"]:
                    LOG.error("Private memorial audio cleanup alert: tombstones remain leased for retry")
                if metrics["oldest_pending_hours"] is not None and metrics["oldest_pending_hours"] >= 24:
                    LOG.error("Private memorial audio cleanup alert: oldest tombstone exceeds 24h target")
        except Exception as error:
            cleanup_db = None
            LOG.error("Private memorial audio cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(interval)


def time_capsule_delivery_cleanup_scheduler() -> None:
    """Remove expired private attachments only after Storage and cleanup are explicitly released."""
    cleanup_db = None
    interval = max(60, TIME_CAPSULE_DELIVERY_CLEANUP_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        storage_ready = os.getenv("INMEMORI_TIME_CAPSULE_DELIVERY_STORAGE_READY", "").strip().lower() == "true"
        cleanup_enabled = os.getenv("INMEMORI_TIME_CAPSULE_DELIVERY_CLEANUP_ENABLED", "").strip().lower() == "true"
        if not (storage_ready and cleanup_enabled):
            cleanup_db = None
            STOP_REQUESTED.wait(interval)
            continue
        try:
            if cleanup_db is None:
                cleanup_db = db_client()
            metrics = cleanup_expired_time_capsule_attachments(cleanup_db, limit=100)
            LOG.info(
                "Private time-capsule cleanup checked=%s removed=%s failed=%s oldest_pending_hours=%s",
                metrics["checked"], metrics["removed"], metrics["failed"], metrics["oldest_pending_hours"],
            )
            if metrics["failed"]:
                LOG.error("Private time-capsule cleanup alert: expired private objects remain queued for retry")
            if metrics["oldest_pending_hours"] is not None and metrics["oldest_pending_hours"] >= 24:
                LOG.error("Private time-capsule cleanup alert: oldest expired object exceeds 24h target")
        except Exception as error:
            cleanup_db = None
            LOG.error("Private time-capsule cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(interval)


def time_capsule_media_storage_cleanup_scheduler() -> None:
    """Process traditional capsule-media tombstones only after an explicit worker release."""
    cleanup_db = None
    interval = max(60, TIME_CAPSULE_MEDIA_CLEANUP_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        enabled = os.getenv("INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_ENABLED", "").strip().lower() == "true"
        if not enabled:
            cleanup_db = None
            STOP_REQUESTED.wait(interval)
            continue
        try:
            if cleanup_db is None:
                cleanup_db = db_client()
            metrics = cleanup_time_capsule_media_storage(cleanup_db, limit=100)
            LOG.info(
                "Traditional capsule media cleanup checked=%s removed=%s failed=%s oldest_pending_hours=%s",
                metrics["checked"], metrics["removed"], metrics["failed"], metrics["oldest_pending_hours"],
            )
            if metrics["failed"]:
                LOG.error("Traditional capsule media cleanup alert: tombstones remain queued for retry")
        except Exception as error:
            cleanup_db = None
            LOG.error("Traditional capsule media cleanup cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(interval)


def completed_render_upload_reconciliation_scheduler() -> None:
    """Reconcile prior MP4 intents independently; never delete Storage objects."""
    try:
        from workers.render_upload_reconciliation import reconcile_completed_render_uploads
        reconciliation_db = db_client()
    except Exception as error:
        LOG.error("Completed render upload reconciliation unavailable error_type=%s", type(error).__name__)
        return
    interval = max(60, COMPLETED_RENDER_UPLOAD_RECONCILIATION_INTERVAL_SECONDS)
    while not STOP_REQUESTED.is_set():
        try:
            metrics = reconcile_completed_render_uploads(reconciliation_db, limit=100)
            if metrics["checked"]:
                LOG.info("Completed render upload reconciliation checked=%s absent=%s identical_manual_review=%s different_manual_review=%s read_uncertain=%s manual_review=%s lease_lost=%s",
                    metrics["checked"], metrics["absent"], metrics["identical_manual_review"],
                    metrics["different_manual_review"], metrics["read_uncertain"],
                    metrics["manual_review"], metrics["lease_lost"])
        except Exception as error:
            LOG.error("Completed render upload reconciliation cycle failed error_type=%s", type(error).__name__)
        STOP_REQUESTED.wait(interval)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    if CONCURRENCY != 1:
        raise RuntimeError("RENDER_CONCURRENCY debe ser 1.")
    if MAX_ATTEMPTS < 1:
        raise RuntimeError("RENDER_MAX_ATTEMPTS debe ser al menos 1.")

    db = db_client()
    signal.signal(signal.SIGTERM, lambda *_: STOP_REQUESTED.set())
    signal.signal(signal.SIGINT, lambda *_: STOP_REQUESTED.set())
    write_heartbeat("render", state="starting")
    LOG.info("InMemori render worker started")
    next_preview_cleanup = 0.0
    next_public_storage_cleanup = 0.0
    capsule_scheduler = threading.Thread(target=capsule_release_scheduler, name="time-capsule-release", daemon=True)
    capsule_scheduler.start()
    paid_photo_scheduler = threading.Thread(target=paid_photo_cleanup_scheduler, name="paid-photo-storage-cleanup", daemon=True)
    paid_photo_scheduler.start()
    private_audio_scheduler = threading.Thread(
        target=private_memorial_audio_cleanup_scheduler,
        name="private-memorial-audio-cleanup",
        daemon=True,
    )
    private_audio_scheduler.start()
    time_capsule_cleanup_scheduler = threading.Thread(
        target=time_capsule_delivery_cleanup_scheduler,
        name="private-time-capsule-cleanup",
        daemon=True,
    )
    time_capsule_cleanup_scheduler.start()
    capsule_media_cleanup_scheduler = threading.Thread(
        target=time_capsule_media_storage_cleanup_scheduler,
        name="time-capsule-media-storage-cleanup", daemon=True,
    )
    capsule_media_cleanup_scheduler.start()
    upload_reconciliation_scheduler = threading.Thread(
        target=completed_render_upload_reconciliation_scheduler,
        name="completed-render-upload-reconciliation", daemon=True,
    )
    upload_reconciliation_scheduler.start()
    while not STOP_REQUESTED.is_set():
        try:
            if time.monotonic() >= next_preview_cleanup:
                try:
                    cleaned = cleanup_expired_preview_drafts(db)
                    if cleaned:
                        LOG.info("Removed %s expired anonymous preview drafts", cleaned)
                except Exception:
                    LOG.exception("Anonymous preview cleanup failed; render processing will continue")
                next_preview_cleanup = time.monotonic() + max(60, PREVIEW_CLEANUP_INTERVAL_SECONDS)
            if time.monotonic() >= next_public_storage_cleanup:
                try:
                    metrics = cleanup_pending_public_storage(db, limit=100)
                    LOG.info("Public storage cleanup checked=%s removed=%s failed=%s oldest_pending_hours=%s",
                             metrics["checked"], metrics["removed"], metrics["failed"], metrics["oldest_pending_hours"])
                    if metrics["failed"]:
                        LOG.error("Public storage cleanup alert: pending objects remain; automatic retry scheduled")
                    if metrics["oldest_pending_hours"] is not None and metrics["oldest_pending_hours"] >= 24:
                        LOG.error("Public storage cleanup alert: oldest pending object exceeds 24h retention target")
                except Exception as error:
                    LOG.error("Public storage cleanup cycle failed error_type=%s", type(error).__name__)
                next_public_storage_cleanup = time.monotonic() + max(60, PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS)
            write_heartbeat("render", state="polling")
            job = claim_job(db)
            if job:
                process_job(db, job)
            else:
                write_heartbeat("render", state="idle")
                STOP_REQUESTED.wait(POLL_SECONDS)
        except Exception:
            LOG.exception("Render worker loop failed")
            STOP_REQUESTED.wait(POLL_SECONDS)
    capsule_scheduler.join(timeout=5)
    paid_photo_scheduler.join(timeout=5)
    private_audio_scheduler.join(timeout=5)
    time_capsule_cleanup_scheduler.join(timeout=5)
    capsule_media_cleanup_scheduler.join(timeout=5)
    upload_reconciliation_scheduler.join(timeout=5)
    write_heartbeat("render", state="stopped")
    LOG.info("Render worker stopped after current job")


if __name__ == "__main__":
    main()
