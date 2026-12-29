from __future__ import annotations

import os
import signal
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENTRYPOINT = ROOT / "start.sh"


class DualProcessEntrypointTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.log = self.root / "children.log"
        self.env = os.environ.copy()
        self.env.update({
            "PATH": f"{self.bin}:{os.environ.get('PATH', '')}",
            "INMEMORI_APP_DIR": str(self.root),
            "TEST_LOG": str(self.log),
            "PORT": "3199",
            "NEXT_HOST": "127.0.0.1",
        })
        self.process: subprocess.Popen[bytes] | None = None
        # The HTTP liveness gate is covered by the container smoke test.
        self.write_command("node", "exit 0\n")

    def tearDown(self) -> None:
        if self.process and self.process.poll() is None:
            try:
                os.killpg(self.process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            self.process.wait(timeout=5)
        self.temp.cleanup()

    def write_command(self, name: str, content: str) -> None:
        path = self.bin / name
        path.write_text("#!/usr/bin/env bash\nset -eu\n" + content, encoding="utf-8")
        path.chmod(0o755)

    def wait_for_log(self, expected: str, timeout: float = 4) -> None:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            content = self.log.read_text(encoding="utf-8") if self.log.exists() else ""
            if expected in content:
                return
            if self.process and self.process.poll() is not None:
                break
            time.sleep(0.02)
        self.fail(f"Timed out waiting for log marker: {expected}")

    def start_entrypoint(self) -> None:
        self.process = subprocess.Popen(
            ["bash", str(ENTRYPOINT)],
            env=self.env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )

    def test_sigterm_stops_web_and_supervisor_children(self) -> None:
        self.write_command(
            "npm",
            'echo "web-start" >> "$TEST_LOG"\n'
            'trap \'echo web-term >> "$TEST_LOG"; exit 0\' TERM INT\n'
            "while :; do sleep 0.05; done\n",
        )
        self.write_command(
            "python",
            'echo "supervisor-start" >> "$TEST_LOG"\n'
            'trap \'echo supervisor-term >> "$TEST_LOG"; exit 0\' TERM INT\n'
            "while :; do sleep 0.05; done\n",
        )
        self.start_entrypoint()
        self.wait_for_log("web-start")
        self.wait_for_log("supervisor-start")
        assert self.process is not None
        self.process.send_signal(signal.SIGTERM)
        self.assertEqual(self.process.wait(timeout=6), 0)
        content = self.log.read_text(encoding="utf-8")
        self.assertIn("web-term", content)
        self.assertIn("supervisor-term", content)

    def test_critical_web_exit_stops_supervisor_and_preserves_failure(self) -> None:
        self.write_command(
            "npm",
            'echo "web-start" >> "$TEST_LOG"\n'
            # Give the sibling supervisor a scheduling opportunity before web exits.
            "sleep 0.1\n"
            "exit 7\n",
        )
        self.write_command(
            "python",
            'echo "supervisor-start" >> "$TEST_LOG"\n'
            'trap \'echo supervisor-term >> "$TEST_LOG"; exit 0\' TERM INT\n'
            "while :; do sleep 0.05; done\n",
        )
        self.start_entrypoint()
        self.assertIsNotNone(self.process)
        self.assertEqual(self.process.wait(timeout=6), 7)
        content = self.log.read_text(encoding="utf-8")
        self.assertIn("supervisor-start", content)
        self.assertIn("supervisor-term", content)


if __name__ == "__main__":
    unittest.main(verbosity=2)
