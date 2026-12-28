"""Private per-memorial audio retrieval and integrity checks for render jobs."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Any

BUCKET = "memorial-audio"
MIN_BYTES = 1 * 1024 * 1024
MAX_BYTES = 50 * 1024 * 1024
MIME_SUFFIXES = {
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/aac": "aac",
    "audio/wav": "wav",
    "audio/ogg": "ogg",
    "audio/flac": "flac",
}
_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"


def _has_audio_signature(mime_type: str, payload: bytes) -> bool:
    if mime_type == "audio/mpeg":
        offset = 0
        if payload.startswith(b"ID3") and len(payload) >= 10:
            size = payload[6] << 21 | payload[7] << 14 | payload[8] << 7 | payload[9]
            offset = 10 + size
        return any(
            payload[index] == 0xFF and payload[index + 1] & 0xE0 == 0xE0
            for index in range(offset, min(len(payload) - 1, offset + 4096))
        )
    if mime_type == "audio/mp4":
        return len(payload) >= 12 and payload[4:8] == b"ftyp" and payload[8:12] in {
            b"M4A ", b"M4B ", b"M4P ",
        }
    if mime_type == "audio/aac":
        return len(payload) >= 7 and payload[0] == 0xFF and payload[1] & 0xF6 == 0xF0
    if mime_type == "audio/wav":
        return len(payload) >= 44 and payload[:4] == b"RIFF" and payload[8:12] == b"WAVE"
    if mime_type == "audio/ogg":
        return len(payload) >= 32 and payload[:4] == b"OggS"
    if mime_type == "audio/flac":
        return len(payload) >= 42 and payload[:4] == b"fLaC"
    return False


def validate_private_audio_object(
    track: dict[str, Any], owner_id: str, memorial_id: str, payload: bytes,
) -> str:
    """Validate DB identity, immutable path, MIME, size, signature and SHA-256."""
    if not isinstance(track, dict) or not isinstance(payload, bytes):
        raise RuntimeError("MEMORIAL_AUDIO_OBJECT_INVALID")
    if track.get("owner_id") != owner_id or track.get("memorial_id") != memorial_id:
        raise RuntimeError("MEMORIAL_AUDIO_OWNERSHIP_MISMATCH")
    if track.get("status") != "ready" or track.get("is_selected") is not True:
        raise RuntimeError("MEMORIAL_AUDIO_TRACK_NOT_READY")
    mime_type = track.get("mime_type")
    suffix = MIME_SUFFIXES.get(mime_type)
    if suffix is None:
        raise RuntimeError("MEMORIAL_AUDIO_MIME_NOT_ALLOWED")
    expected_path = re.compile(
        rf"^{re.escape(owner_id)}/{re.escape(memorial_id)}/audio/{_UUID}\.{suffix}$"
    )
    if not isinstance(track.get("storage_path"), str) or not expected_path.fullmatch(track["storage_path"]):
        raise RuntimeError("MEMORIAL_AUDIO_PATH_INVALID")
    size = track.get("byte_size")
    if not isinstance(size, int) or isinstance(size, bool) or not MIN_BYTES <= size <= MAX_BYTES:
        raise RuntimeError("MEMORIAL_AUDIO_SIZE_INVALID")
    if len(payload) != size:
        raise RuntimeError("MEMORIAL_AUDIO_SIZE_MISMATCH")
    if not _has_audio_signature(mime_type, payload):
        raise RuntimeError("MEMORIAL_AUDIO_SIGNATURE_INVALID")
    digest = hashlib.sha256(payload).hexdigest()
    if track.get("content_sha256") != digest:
        raise RuntimeError("MEMORIAL_AUDIO_HASH_MISMATCH")
    return suffix


def download_memorial_audio_track(db: Any, job: dict[str, Any], owner_id: str, folder: Path) -> Path:
    """Resolve only the selected track referenced by this exact render job."""
    track_id = job.get("music_track_id")
    memorial_id = str(job.get("memorial_id") or "")
    if not isinstance(track_id, str) or not re.fullmatch(_UUID, track_id):
        raise RuntimeError("MEMORIAL_AUDIO_TRACK_REFERENCE_INVALID")
    if not owner_id or not memorial_id:
        raise RuntimeError("MEMORIAL_AUDIO_OWNER_CONTEXT_MISSING")
    response = (
        db.table("memorial_audio_tracks")
        .select("id,owner_id,memorial_id,storage_path,mime_type,byte_size,content_sha256,status,is_selected")
        .eq("id", track_id)
        .eq("owner_id", owner_id)
        .eq("memorial_id", memorial_id)
        .eq("status", "ready")
        .eq("is_selected", True)
        .single()
        .execute()
    )
    track = getattr(response, "data", None)
    if not isinstance(track, dict) or track.get("id") != track_id:
        raise RuntimeError("MEMORIAL_AUDIO_TRACK_NOT_AVAILABLE")
    try:
        payload = db.storage.from_(BUCKET).download(track["storage_path"])
    except Exception:
        # Never persist provider exception text: it may contain the private object path.
        raise RuntimeError("MEMORIAL_AUDIO_DOWNLOAD_FAILED") from None
    if not isinstance(payload, bytes):
        raise RuntimeError("MEMORIAL_AUDIO_DOWNLOAD_INVALID")
    suffix = validate_private_audio_object(track, owner_id, memorial_id, payload)
    destination = folder / f"memorial-track-{track_id}.{suffix}"
    destination.write_bytes(payload)
    destination.chmod(0o600)
    return destination
