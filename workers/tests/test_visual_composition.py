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
                                    "-vf", scene_filter({"seconds": 4, "motion": motion}),
                                    "-frames:v", "2", "-f", "null", "-"], check=True, capture_output=True)


if __name__ == "__main__":
    unittest.main()
