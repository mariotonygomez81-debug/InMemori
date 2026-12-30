import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from workers.visual_composition import automatic_visual_plan, local_visual_plan, scene_filter, validate_visual_plan


class VisualCompositionTests(unittest.TestCase):
    def test_defaults_and_styles(self):
        self.assertEqual(local_visual_plan(0), [])
        self.assertEqual(local_visual_plan(2, "classic"), [{"seconds": 5, "motion": "still"}] * 2)
        self.assertEqual(local_visual_plan(1, "delicate")[0]["seconds"], 7)
        self.assertEqual(len(local_visual_plan(3, "warm")), 3)

    def test_rejects_unusable_model_output(self):
        for value in [None, [], [{"seconds": 99, "motion": "zoom_in"}],
                      [{"seconds": True, "motion": "still"}],
                      [{"seconds": 5, "motion": "arbitrary"}]]:
            self.assertIsNone(validate_visual_plan(value, 1))

    def test_local_fallback_without_provider(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            self.assertEqual(automatic_visual_plan([1.2, 1.7], "warm"), local_visual_plan(2, "warm"))

    def test_model_plan_is_validated_and_failure_falls_back(self):
        from io import BytesIO
        response = {"candidates": [{"content": {"parts": [{"text": json.dumps({
            "scenes": [{"seconds": 6, "motion": "zoom_out"}]
        })}]}}]}
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test"}), patch(
            "workers.visual_composition.urllib.request.urlopen", return_value=BytesIO(json.dumps(response).encode())
        ):
            self.assertEqual(automatic_visual_plan([1.5]), [{"seconds": 6, "motion": "zoom_out"}])
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test"}), patch(
            "workers.visual_composition.urllib.request.urlopen", side_effect=OSError("offline")
        ):
            self.assertEqual(automatic_visual_plan([1.5]), local_visual_plan(1))

    def test_ffmpeg_filters_render_each_motion(self):
        import shutil
        if not shutil.which("ffmpeg"):
            self.skipTest("FFmpeg no disponible")
        with tempfile.TemporaryDirectory() as folder:
            image = Path(folder) / "sample.ppm"
            image.write_bytes(b"P6\n16 16\n255\n" + bytes([80, 120, 90]) * 256)
            for motion in ("zoom_in", "zoom_out", "pan_left", "pan_right", "still"):
                with self.subTest(motion=motion):
                    subprocess.run(["ffmpeg", "-v", "error", "-loop", "1", "-i", str(image),
                                    "-filter_threads", "1", "-vf", scene_filter({"seconds": 4, "motion": motion}),
                                    "-frames:v", "2", "-f", "null", "-"], check=True, capture_output=True)


    def test_portrait_keeps_top_and_bottom_in_frame(self):
        import shutil
        if not shutil.which("ffmpeg"):
            self.skipTest("FFmpeg no disponible")
        with tempfile.TemporaryDirectory() as folder:
            image = Path(folder) / "portrait.ppm"
            width, height = 60, 180
            rows = [bytes(([255, 0, 0] if y < 10 else [0, 0, 255] if y >= height - 10 else [0, 180, 0]) * width)
                    for y in range(height)]
            image.write_bytes(f"P6\n{width} {height}\n255\n".encode() + b"".join(rows))
            result = subprocess.run([
                "ffmpeg", "-v", "error", "-loop", "1", "-i", str(image), "-filter_threads", "1",
                "-vf", scene_filter({"seconds": 4, "motion": "still"}, fps=1) + ",scale=160:90",
                "-frames:v", "2", "-fps_mode", "passthrough", "-threads:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"
            ], check=True, capture_output=True)
            frame_size = 160 * 90 * 3
            self.assertEqual(len(result.stdout), frame_size * 2)
            frame = result.stdout[frame_size:]
            def pixel(x, y):
                offset = (y * 160 + x) * 3
                return frame[offset:offset + 3]
            top, bottom = pixel(80, 6), pixel(80, 83)
            self.assertGreater(top[0], top[2] + 80)
            self.assertGreater(bottom[2], bottom[0] + 80)

    def test_title_and_dedication_cards(self):
        from PIL import Image, ImageDraw, ImageFont
        from workers.video_title_cards import dedication_pages, wrap_card_text, write_title_card
        with tempfile.TemporaryDirectory() as folder:
            opening = Path(folder) / "opening.png"
            closing = Path(folder) / "closing.png"
            write_title_card("María González", opening)
            write_title_card("Siempre en nuestros recuerdos", closing, dedication=True)
            with Image.open(opening) as image:
                self.assertEqual(image.size, (1280, 720))
            self.assertNotEqual(opening.read_bytes(), closing.read_bytes())
        text = " ".join(["Una dedicatoria muy especial"] * 30)
        pages = dedication_pages(text)
        self.assertGreater(len(pages), 1)
        self.assertEqual(" ".join(pages), text)
        draw = ImageDraw.Draw(Image.new("RGB", (10, 10)))
        font = ImageFont.truetype("DejaVuSerif.ttf", 32)
        wrapped = wrap_card_text(draw, "A" * 100, font, 200)
        self.assertTrue(all(draw.textlength(line, font=font) <= 200 for line in wrapped.splitlines()))


if __name__ == "__main__":
    unittest.main()
