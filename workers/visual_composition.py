"""Plan visual de un slideshow. El proveedor recibe solo cantidad y proporciones."""
from __future__ import annotations

import json
import os
import urllib.request
from typing import Any

STYLES = ("auto", "delicate", "warm", "classic")
MOTIONS = ("zoom_in", "zoom_out", "pan_left", "pan_right", "still")


def local_visual_plan(count: int, style: str = "auto") -> list[dict[str, Any]]:
    if count < 1:
        return []
    style = style if style in STYLES else "auto"
    seconds = {"auto": 5, "delicate": 7, "warm": 6, "classic": 5}[style]
    motions = {
        "auto": ("zoom_in", "pan_right", "zoom_out", "pan_left"),
        "delicate": ("zoom_in", "zoom_out"),
        "warm": ("pan_right", "zoom_in", "pan_left"),
        "classic": ("still",),
    }[style]
    return [{"seconds": seconds, "motion": motions[i % len(motions)]} for i in range(count)]


def validate_visual_plan(value: Any, count: int) -> list[dict[str, Any]] | None:
    if not isinstance(value, list) or len(value) != count:
        return None
    result = []
    for scene in value:
        if not isinstance(scene, dict):
            return None
        seconds, motion = scene.get("seconds"), scene.get("motion")
        if type(seconds) is not int or not 4 <= seconds <= 8 or motion not in MOTIONS:
            return None
        result.append({"seconds": seconds, "motion": motion})
    return result


def automatic_visual_plan(aspect_ratios: list[float], style: str = "auto") -> list[dict[str, Any]]:
    fallback = local_visual_plan(len(aspect_ratios), style)
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key or not aspect_ratios:
        return fallback
    prompt = (
        "Planificá un slideshow de homenaje respetuoso. No inventes contenido. "
        "Elegí duración entera entre 4 y 8 segundos y movimiento de "
        "zoom_in, zoom_out, pan_left, pan_right, still para cada foto, en el orden dado. "
        "Devolvé un objeto JSON con una lista scenes de objetos seconds y motion. "
        f"Estilo solicitado: {style if style in STYLES else 'auto'}. "
        f"Proporciones ancho/alto en orden: {json.dumps(aspect_ratios)}."
    )
    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }).encode()
    request = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        data=body, headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            payload = json.load(response)
        content = payload["candidates"][0]["content"]["parts"][0]["text"]
        decoded = json.loads(content)
        plan = validate_visual_plan(decoded.get("scenes") if isinstance(decoded, dict) else None, len(aspect_ratios))
        if plan is None or style == "classic":
            return fallback
        allowed = {"delicate": ("zoom_in", "zoom_out", "still"), "warm": ("pan_left", "pan_right", "zoom_in", "zoom_out", "still")}.get(style, MOTIONS)
        return plan if all(scene["motion"] in allowed and (style != "delicate" or scene["seconds"] >= 6) for scene in plan) else fallback
    except (OSError, ValueError, KeyError, IndexError, TypeError):
        return fallback


def scene_filter(scene: dict[str, Any], fps: int = 25) -> str:
    frames = scene["seconds"] * fps
    last = frames - 1
    motion = scene["motion"]
    zoom = {
        "zoom_in": f"1+0.08*on/{last}",
        "zoom_out": f"1.08-0.08*on/{last}",
        "pan_left": "1.08",
        "pan_right": "1.08",
        "still": "1",
    }[motion]
    # Restrict the camera travel so the foreground remains inside the frame.
    center = "(iw-iw/zoom)/2"
    x = {
        "pan_left": f"{center}+(iw-iw/zoom)*0.15*(1-2*on/{last})",
        "pan_right": f"{center}+(iw-iw/zoom)*0.15*(2*on/{last}-1)",
    }.get(motion, center)
    fade = min(0.5, scene["seconds"] / 4)
    return (
        # The sharp foreground fits completely; only the blurred backdrop is cropped.
        "split=2[bg][fg];"
        "[bg]scale=1600:900:force_original_aspect_ratio=increase,crop=1600:900,setsar=1,"
        "boxblur=20:2,eq=brightness=-0.10:saturation=0.75[blurred];"
        "[fg]scale=1440:810:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[fit];"
        "[blurred][fit]overlay=(W-w)/2:(H-h)/2,"
        f"zoompan=z='{zoom}':x='{x}':y='ih/2-ih/zoom/2':d={frames}:s=1280x720:fps={fps},"
        f"fade=t=in:st=0:d={fade},fade=t=out:st={scene['seconds'] - fade}:d={fade},format=yuv420p"
    )
