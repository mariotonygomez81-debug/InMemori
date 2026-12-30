"""Uploads rendered memorial MP4 files to the connected YouTube channel as UNLISTED videos.

The renderer must first upload the MP4 to the private Supabase Storage bucket
`memorial-videos`, then set render_jobs.generated_video_storage_path and
youtube_upload_status='pending'. This worker never changes a video's privacy
to public or unlisted.
"""
from __future__ import annotations

import json
import logging
import os
import signal
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from google.auth.transport.requests import Request
from google.auth.exceptions import RefreshError
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload
from supabase import Client, create_client
from workers.worker_runtime import write_heartbeat
from workers.runtime_config import positive_int

LOG = logging.getLogger("inmemori.youtube")
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
BUCKET = os.getenv("YOUTUBE_VIDEO_BUCKET", "memorial-videos")
MAX_ATTEMPTS = positive_int("YOUTUBE_MAX_ATTEMPTS", 10)
POLL_SECONDS = positive_int("YOUTUBE_POLL_SECONDS", 10)
STOP_REQUESTED = threading.Event()


def required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def supabase_client() -> Client:
    return create_client(
        required_env("NEXT_PUBLIC_SUPABASE_URL"),
        required_env("SUPABASE_SERVICE_ROLE_KEY"),
    )


def youtube_client():
    credentials = Credentials(
        token=None,
        refresh_token=required_env("YOUTUBE_REFRESH_TOKEN"),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=required_env("YOUTUBE_CLIENT_ID"),
        client_secret=required_env("YOUTUBE_CLIENT_SECRET"),
        scopes=SCOPES,
    )
    # Refresh on each new job so revoked/expired authorization is detected
    # before attempting an upload. Never log or persist token material.
    credentials.refresh(Request())
    return build("youtube", "v3", credentials=credentials, cache_discovery=False)


def classify_youtube_error(error: Exception) -> str:
    """Return terminal for operator-action errors, otherwise retryable."""
    message = str(error).lower()
    oauth_code = str(getattr(error, "error", "") or "").lower()
    if isinstance(error, RefreshError):
        if any(code in message or code in oauth_code for code in (
            "invalid_grant", "invalid_client", "unauthorized_client",
            "access_denied", "insufficient_scope",
        )):
            return "terminal"
        return "retryable"

    if isinstance(error, HttpError):
        status = int(getattr(getattr(error, "resp", None), "status", 0) or 0)
        reason = ""
        try:
            payload = json.loads(getattr(error, "content", b"{}").decode("utf-8"))
            errors = payload.get("error", {}).get("errors", [])
            reason = " ".join(str(item.get("reason", "")) for item in errors).lower()
            oauth_code = str(payload.get("error", {}).get("status", "")).lower()
        except (AttributeError, TypeError, ValueError):
            pass
        if status == 403 and any(token in reason for token in (
            "quotaexceeded", "dailylimitexceeded", "ratelimitexceeded",
            "userratelimitexceeded",
        )):
            return "retryable"
        if status == 429 or status >= 500 or status in (408, 425):
            return "retryable"
        if status in (400, 403, 404) or oauth_code in (
            "permission_denied", "unauthenticated", "invalid_argument",
        ):
            return "terminal"
        return "retryable"

    if isinstance(error, (TimeoutError, ConnectionError)):
        return "retryable"
    if any(token in message for token in (
        "invalid_grant", "invalid_client", "unauthorized_client",
        "access_denied", "insufficient_scope", "forbidden",
    )):
        return "terminal"
    return "retryable"


def claim_job(db: Client) -> dict[str, Any] | None:
    response = db.rpc(
        "claim_next_youtube_upload",
        {"p_max_attempts": MAX_ATTEMPTS},
    ).execute()
    rows = response.data or []
    return rows[0] if rows else None


def renew_youtube_upload_lease(db: Client, job: dict[str, Any]) -> None:
    token = str(job.get("youtube_upload_claim_token") or "")
    if not token:
        raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_TOKEN_MISSING")
    db.rpc("renew_youtube_upload_lease", {"p_job_id": str(job["id"]), "p_claim_token": token}).execute()


def find_existing_video(youtube, job_id: str) -> str | None:
    # A stable marker in the title allows reconciliation after a worker crash
    # between YouTube accepting the upload and Supabase recording the video ID.
    marker = f"InMemori-{job_id}"
    response = youtube.search().list(
        part="id",
        forMine=True,
        type="video",
        maxResults=50,
        q=marker,
    ).execute()
    for item in response.get("items", []):
        video_id = item.get("id", {}).get("videoId")
        if not video_id:
            continue
        details = youtube.videos().list(part="snippet,status", id=video_id).execute()
        for video in details.get("items", []):
            title = video.get("snippet", {}).get("title", "")
            if marker in title:
                privacy = video.get("status", {}).get("privacyStatus")
                if privacy != "unlisted":
                    raise RuntimeError(
                        f"Existing YouTube video {video_id} is not unlisted; "
                        "automatic privacy changes are forbidden"
                    )
                return video_id
    return None


def upload_unlisted_video(youtube, file_path: str, memorial_name: str, job_id: str, on_progress=None) -> str:
    marker = f"InMemori-{job_id}"
    existing = find_existing_video(youtube, job_id)
    if existing:
        return existing

    marker_suffix = f" [{marker}]"
    title_prefix = f"Homenaje a {memorial_name}".strip()
    title = title_prefix[: max(1, 100 - len(marker_suffix))] + marker_suffix
    description = (
        "Video homenaje creado con InMemori. "
         "Este video está configurado como no listado. "
        f"Referencia interna: {marker}"
    )
    request = youtube.videos().insert(
        part="snippet,status",
        body={
            "snippet": {
                "title": title[:100],
                "description": description,
                "categoryId": "22",
            },
            "status": {
                "privacyStatus": "unlisted",
                "selfDeclaredMadeForKids": False,
            },
        },
        media_body=MediaFileUpload(
            file_path,
            mimetype="video/mp4",
            chunksize=8 * 1024 * 1024,
            resumable=True,
        ),
    )
    result = None
    while result is None:
        _, result = request.next_chunk(num_retries=3)
        write_heartbeat("youtube", job_id=job_id, state="uploading")
        if on_progress is not None:
            on_progress()
    video_id = result.get("id")
    if not video_id:
        raise RuntimeError("YouTube accepted the upload without returning a video ID")
    privacy = result.get("status", {}).get("privacyStatus")
    if privacy != "unlisted":
        raise RuntimeError(
            "YouTube upload response did not confirm privacyStatus=unlisted"
        )
    return video_id


def mark_retry_or_error(db: Client, job: dict[str, Any], error: Exception) -> None:
    attempts = int(job.get("youtube_upload_attempts") or 1)
    classification = classify_youtube_error(error)
    terminal = classification == "terminal" or attempts >= MAX_ATTEMPTS
    delay_seconds = min(6 * (2 ** min(attempts, 8)), 6 * 60 * 60)
    next_attempt_at = None if terminal else (
        datetime.now(timezone.utc) + timedelta(seconds=delay_seconds)
    ).isoformat()
    token = str(job.get("youtube_upload_claim_token") or "")
    if not token:
        raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_TOKEN_MISSING")
    try:
        db.rpc("fail_youtube_upload", {
            "p_job_id": str(job["id"]), "p_claim_token": token,
            "p_status": "error" if terminal else "retry",
            "p_error": str(error)[:4000], "p_next_attempt_at": next_attempt_at,
        }).execute()
    except Exception as persistence_error:  # noqa: BLE001 - stale attempts are expected after lease recovery
        if "YOUTUBE_UPLOAD_CLAIM_STALE" in str(persistence_error):
            LOG.info("Ignoring failure from superseded YouTube upload attempt for job %s", job["id"])
            return
        raise
    LOG.exception("YouTube upload failed for render job %s", job["id"])


def process_job(db: Client, job: dict[str, Any]) -> None:
    job_id = str(job["id"])
    if not job.get("youtube_owner_approved_at") or not job.get("youtube_owner_approved_by"):
        LOG.warning("Blocking YouTube upload for job %s: owner approval is missing", job_id)
        write_heartbeat("youtube", job_id=job_id, state="approval_required")
        return
    write_heartbeat("youtube", job_id=job_id, state="processing")
    try:
        renew_youtube_upload_lease(db, job)
        youtube = youtube_client()
        if job.get("youtube_video_id"):
            video_id = str(job["youtube_video_id"])
            details = youtube.videos().list(part="status", id=video_id).execute().get("items", [])
            if not details or details[0].get("status", {}).get("privacyStatus") != "unlisted":
                raise RuntimeError("Existing YouTube video is not unlisted; automatic privacy changes are forbidden")
        else:
            storage_path = str(job["generated_video_storage_path"])
            payload = db.storage.from_(BUCKET).download(storage_path)
            renew_youtube_upload_lease(db, job)
            with tempfile.TemporaryDirectory(prefix="inmemori-youtube-") as temp_dir:
                local_file = Path(temp_dir) / "memorial.mp4"
                local_file.write_bytes(payload)
                memorial_response = (
                    db.table("memorials")
                    .select("id,full_name")
                    .eq("id", job["memorial_id"])
                    .single()
                    .execute()
                )
                memorial = memorial_response.data or {}
                video_id = upload_unlisted_video(
                    youtube,
                    str(local_file),
                    str(memorial.get("full_name") or "Homenaje"),
                    job_id,
                    on_progress=lambda: renew_youtube_upload_lease(db, job),
                )

        # Record the confirmed visibility before finalizing the current claim.
        renew_youtube_upload_lease(db, job)
        confirmed = (db.table("render_jobs").update({"youtube_confirmed_privacy": "unlisted"})
                     .eq("id", job_id).eq("youtube_upload_claim_token", str(job["youtube_upload_claim_token"]))
                     .eq("youtube_upload_status", "processing").execute())
        if not confirmed.data:
            raise RuntimeError("YOUTUBE_UPLOAD_CLAIM_STALE")
        db.rpc("complete_youtube_upload", {
            "p_job_id": job_id, "p_video_id": video_id,
            "p_claim_token": str(job["youtube_upload_claim_token"]),
        }).execute()
        write_heartbeat("youtube", job_id=job_id, state="idle", video_id=video_id)
        LOG.info("Uploaded memorial job %s as unlisted YouTube video %s", job_id, video_id)
    except Exception as error:  # noqa: BLE001 - persist all recoverable API/storage failures
        stale_claim = "YOUTUBE_UPLOAD_CLAIM_STALE" in str(error)
        write_heartbeat("youtube", job_id=job_id, state="stale" if stale_claim else "error", error=str(error)[:500])
        mark_retry_or_error(db, job, error)


def main() -> None:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    # Fail fast on missing credentials rather than silently pretending to run.
    required_env("YOUTUBE_CLIENT_ID")
    required_env("YOUTUBE_CLIENT_SECRET")
    required_env("YOUTUBE_REFRESH_TOKEN")
    db = supabase_client()
    signal.signal(signal.SIGTERM, lambda *_: STOP_REQUESTED.set())
    signal.signal(signal.SIGINT, lambda *_: STOP_REQUESTED.set())
    write_heartbeat("youtube", state="starting")
    LOG.info("InMemori YouTube unlisted-upload worker started")
    while not STOP_REQUESTED.is_set():
        try:
            write_heartbeat("youtube", state="polling")
            job = claim_job(db)
            if job:
                process_job(db, job)
            else:
                write_heartbeat("youtube", state="idle")
                STOP_REQUESTED.wait(POLL_SECONDS)
        except HttpError as error:
            LOG.exception("YouTube API error in worker loop: %s", error)
            STOP_REQUESTED.wait(POLL_SECONDS)
        except Exception:
            LOG.exception("Worker loop failure")
            STOP_REQUESTED.wait(POLL_SECONDS)
    write_heartbeat("youtube", state="stopped")
    LOG.info("YouTube worker stopped after current upload job")


if __name__ == "__main__":
    main()
