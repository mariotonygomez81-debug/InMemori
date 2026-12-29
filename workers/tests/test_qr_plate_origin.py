import hashlib
import json
import subprocess
import sys
import tempfile
import unittest


class QrPlateOriginTests(unittest.TestCase):
    def test_cli_encodes_configured_public_origin(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([
                sys.executable, "workers/generate_qr_plate.py", "--slug", "test-hito-258",
                "--output-dir", tmp, "--public-origin", "https://staging.inmemori.example/"
            ], capture_output=True, text=True, timeout=90)
            self.assertEqual(result.returncode, 0, result.stderr)
            metadata = json.loads(result.stdout)
            payload = "https://staging.inmemori.example/m/test-hito-258"
            self.assertEqual(metadata["payload_sha256"], hashlib.sha256(payload.encode()).hexdigest())
            self.assertEqual(metadata["domain"], "staging.inmemori.example")
            self.assertEqual(metadata["public_origin"], "https://staging.inmemori.example")

    def test_cli_rejects_non_origin_urls(self):
        for origin in ("http://example.com", "https://example.com/path", "https://example.com?x=1"):
            with self.subTest(origin=origin), tempfile.TemporaryDirectory() as tmp:
                result = subprocess.run([
                    sys.executable, "workers/generate_qr_plate.py", "--slug", "test-hito-258",
                    "--output-dir", tmp, "--public-origin", origin
                ], capture_output=True, text=True, timeout=90)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Invalid public origin", result.stderr)


    def test_video_plate_encodes_youtube_watch_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([
                sys.executable, "workers/generate_qr_plate.py", "--slug", "test-hito-260",
                "--output-dir", tmp, "--youtube-video-id", "AbCdEf123_-"
            ], capture_output=True, text=True, timeout=90)
            self.assertEqual(result.returncode, 0, result.stderr)
            metadata = json.loads(result.stdout)
            payload = "https://www.youtube.com/watch?v=AbCdEf123_-"
            self.assertEqual(metadata["payload_sha256"], hashlib.sha256(payload.encode()).hexdigest())
            self.assertEqual(metadata["youtube_video_id"], "AbCdEf123_-")
            self.assertEqual(metadata["destination"], "youtube")

    def test_invalid_youtube_id_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([
                sys.executable, "workers/generate_qr_plate.py", "--slug", "test-hito-260",
                "--output-dir", tmp, "--youtube-video-id", "invalid"
            ], capture_output=True, text=True, timeout=90)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Invalid YouTube video ID", result.stderr)


if __name__ == "__main__":
    unittest.main()
