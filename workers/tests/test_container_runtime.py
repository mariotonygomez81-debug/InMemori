"""Opt-in integration checks for an already-running InMemori Docker container.

Static contract checks run in ordinary CI. Live checks only attach to an existing
container; this module never builds, creates, starts, stops, or removes containers.
The worker-crash test additionally requires INMEMORI_ALLOW_WORKER_KILL=1 and must
only target a disposable/staging container with no active render jobs.
"""
from __future__ import annotations

import json
import os
import subprocess
import time
import unittest
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
CONTAINER = os.getenv("INMEMORI_CONTAINER_NAME", "").strip()
BASE_URL = os.getenv("INMEMORI_BASE_URL", "").rstrip("/")
LIVE_ENABLED = bool(CONTAINER and BASE_URL)


def docker_exec(python_code: str) -> str:
    result = subprocess.run(
        ["docker", "exec", CONTAINER, "python", "-c", python_code],
        check=True,
        capture_output=True,
        text=True,
        timeout=15,
    )
    return result.stdout.strip()


def container_snapshot(path: str = "/healthz") -> tuple[int, dict]:
    code = "\n".join([
        "import json, urllib.error, urllib.request",
        f"request = urllib.request.Request('http://127.0.0.1:8765{path}')",
        "try:",
        " response = urllib.request.urlopen(request, timeout=3)",
        " print(response.status)",
        " print(response.read().decode())",
        "except urllib.error.HTTPError as error:",
        " print(error.code)",
        " print(error.read().decode())",
    ])
    output = docker_exec(code).splitlines()
    return int(output[0]), json.loads("\n".join(output[1:]))


class DockerRuntimeStaticContractTests(unittest.TestCase):
    def test_docker_image_contains_dual_runtime_and_non_root_entrypoint(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        for expected in (
            "FROM node:20-slim AS builder",
            "FROM node:20-slim AS runtime",
            "ffmpeg python3 python3-venv",
            "python3 -m venv /opt/inmemori-venv",
            "COPY workers ./workers",
            "COPY start.sh ./start.sh",
            "USER node",
            'ENTRYPOINT ["/usr/bin/tini", "--"]',
            'CMD ["/app/start.sh"]',
        ):
            with self.subTest(expected=expected):
                self.assertIn(expected, dockerfile)

    def test_entrypoint_starts_web_and_supervisor_and_propagates_shutdown(self) -> None:
        script = (ROOT / "start.sh").read_text(encoding="utf-8")
        self.assertIn('npm run start -- --hostname "${NEXT_HOST:-0.0.0.0}"', script)
        self.assertIn("python -m workers.worker_supervisor", script)
        self.assertIn('wait -n "$WEB_PID" "$WORKER_PID"', script)
        self.assertIn("trap shutdown TERM INT", script)
        self.assertIn('kill -TERM "$pid"', script)
        self.assertIn('wait "$pid"', script)

    def test_render_runtime_health_and_autodeploy_safety_are_explicit(self) -> None:
        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        self.assertIn("runtime: docker", render)
        self.assertIn('autoDeployTrigger: "off"', render)
        self.assertIn("healthCheckPath: /api/health", render)
        self.assertIn("WORKER_HEALTH_PORT", render)
        self.assertIn("WORKER_GRACEFUL_STOP_SECONDS", render)

    def test_worker_dependency_chain_is_copied_and_declares_runtime_packages(self) -> None:
        render_requirements = (ROOT / "workers/requirements-render.txt").read_text(encoding="utf-8")
        youtube_requirements = (ROOT / "workers/requirements-youtube.txt").read_text(encoding="utf-8")
        self.assertIn("-r requirements-youtube.txt", render_requirements)
        for package in ("edge-tts", "Pillow", "segno", "shapely", "numpy", "numpy-stl"):
            self.assertIn(package, render_requirements)
        for package in ("google-api-python-client", "google-auth", "supabase"):
            self.assertIn(package, youtube_requirements)
        self.assertIn(
            "pip install --no-cache-dir -r workers/requirements-render.txt",
            (ROOT / "Dockerfile").read_text(encoding="utf-8"),
        )

    def test_next_production_runtime_has_all_required_artifacts(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        runtime_stage = dockerfile.split("FROM node:20-slim AS runtime", 1)[1]
        required_runtime_copies = (
            "COPY package.json ./",
            "COPY --from=builder /app/node_modules ./node_modules",
            "COPY --from=builder /app/.next ./.next",
            "COPY --from=builder /app/public ./public",
            "COPY --from=builder /app/next.config.mjs ./next.config.mjs",
            "COPY --from=builder /app/src ./src",
        )
        for instruction in required_runtime_copies:
            with self.subTest(instruction=instruction):
                self.assertIn(instruction, runtime_stage)
        self.assertEqual(package["scripts"]["start"], "next start")
        self.assertIn("next", package["dependencies"])
        for path in ("public", "next.config.mjs", "src/app/api/health/route.ts"):
            with self.subTest(path=path):
                self.assertTrue((ROOT / path).exists(), f"missing runtime source: {path}")

    def test_virtualenv_path_is_active_before_python_dependencies_are_installed(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        runtime_stage = dockerfile.split("FROM node:20-slim AS runtime", 1)[1]
        path_line = 'ENV PATH="/opt/inmemori-venv/bin:${PATH}"'
        pip_line = "pip install --no-cache-dir -r workers/requirements-render.txt"
        self.assertLess(runtime_stage.index(path_line), runtime_stage.index(pip_line))
        self.assertIn("python3 -m venv /opt/inmemori-venv", runtime_stage)
        supervisor = (ROOT / "workers/worker_supervisor.py").read_text(encoding="utf-8")
        self.assertIn("sys.executable", supervisor)
        self.assertIn('cwd=ROOT', supervisor)
        self.assertIn('["-u", "-m", "workers.queue_worker"]', supervisor)
        self.assertIn('["-u", "-m", "workers.youtube_upload_worker"]', supervisor)

    def test_non_root_permissions_and_tini_order_are_valid(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        runtime_stage = dockerfile.split("FROM node:20-slim AS runtime", 1)[1]
        self.assertIn("tini bash", runtime_stage)
        self.assertIn("chmod 0755 ./start.sh", runtime_stage)
        self.assertIn("chown -R node:node /app /opt/inmemori-venv", runtime_stage)
        self.assertLess(runtime_stage.index("chown -R node:node"), runtime_stage.index("USER node"))
        self.assertLess(runtime_stage.index("USER node"), runtime_stage.index('ENTRYPOINT ["/usr/bin/tini", "--"]'))
        self.assertLess(runtime_stage.index('ENTRYPOINT ["/usr/bin/tini", "--"]'), runtime_stage.index('CMD ["/app/start.sh"]'))
        self.assertNotIn("USER root", runtime_stage)

    def test_worker_imports_and_health_probe_executables_exist_in_runtime_image(self) -> None:
        supervisor = (ROOT / "workers/worker_supervisor.py").read_text(encoding="utf-8")
        render_worker = (ROOT / "workers/queue_worker.py").read_text(encoding="utf-8")
        health_route = (ROOT / "src/app/api/health/route.ts").read_text(encoding="utf-8")
        self.assertIn("COPY workers ./workers", (ROOT / "Dockerfile").read_text(encoding="utf-8"))
        self.assertTrue((ROOT / "workers/preview_cleanup.py").is_file())
        self.assertIn('execFileSync("ffmpeg"', health_route)
        self.assertIn('fetch(`http://127.0.0.1:${port}/healthz`', health_route)
        self.assertIn('["-u", "-m", "workers.queue_worker"]', supervisor)
        self.assertIn('from workers.worker_runtime import write_heartbeat', render_worker)

    def test_render_and_example_declare_the_complete_worker_environment_contract(self) -> None:
        import re

        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        example = (ROOT / ".env.example").read_text(encoding="utf-8")
        render_keys = set(re.findall(r"(?m)^      - key: ([A-Z][A-Z0-9_]*)$", render))
        example_keys = set(re.findall(r"(?m)^([A-Z][A-Z0-9_]*)=", example))
        required = {
            "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_URL",
            "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY",
            "YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN",
            "YOUTUBE_VIDEO_BUCKET", "YOUTUBE_MAX_ATTEMPTS", "YOUTUBE_POLL_SECONDS",
            "RENDER_PHOTO_BUCKET", "RENDER_CONCURRENCY", "RENDER_POLL_SECONDS",
            "RENDER_MAX_ATTEMPTS", "RENDER_VOICE", "PREVIEW_CLEANUP_INTERVAL_SECONDS",
            "CAPSULE_RELEASE_INTERVAL_SECONDS", "WORKER_HEALTH_HOST", "WORKER_HEALTH_PORT",
            "WORKER_SUPERVISOR_INTERVAL", "WORKER_STARTUP_GRACE_SECONDS",
            "WORKER_HEARTBEAT_DIR", "RENDER_HEARTBEAT_STALE_SECONDS",
            "YOUTUBE_HEARTBEAT_STALE_SECONDS", "WORKER_RESTART_BASE_SECONDS",
            "WORKER_RESTART_MAX_SECONDS", "WORKER_RESTART_STORM_LIMIT",
            "WORKER_RESTART_STORM_WINDOW_SECONDS", "WORKER_GRACEFUL_STOP_SECONDS",
            "LOG_LEVEL",
        }
        self.assertTrue(required.issubset(render_keys), f"Render missing: {sorted(required - render_keys)}")
        self.assertTrue(required.issubset(example_keys), f".env.example missing: {sorted(required - example_keys)}")
        self.assertIn('autoDeployTrigger: "off"', render)
        self.assertNotIn("PREVIEW_CLEANUP_SECRET", example)

    def test_private_credentials_are_sync_false_and_never_browser_exposed(self) -> None:
        import re

        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        blocks = re.findall(r"(?m)^      - key: ([A-Z][A-Z0-9_]*)\n((?:        .*\n?)*)", render)
        settings = {key: body for key, body in blocks}
        private = (
            "SUPABASE_SERVICE_ROLE_KEY",
            "YOUTUBE_CLIENT_ID",
            "YOUTUBE_CLIENT_SECRET",
            "YOUTUBE_REFRESH_TOKEN",
        )
        for key in private:
            with self.subTest(key=key):
                self.assertIn("sync: false", settings[key])
                self.assertNotIn("NEXT_PUBLIC_", key)
        browser_client = (ROOT / "src/lib/supabase/client.ts").read_text(encoding="utf-8")
        for secret in private:
            self.assertNotIn(secret, browser_client)
        self.assertIn("NEXT_PUBLIC_SUPABASE_URL", browser_client)
        self.assertIn("NEXT_PUBLIC_SUPABASE_ANON_KEY", browser_client)

    def test_missing_youtube_credentials_fail_closed_and_readiness_degrades(self) -> None:
        youtube = (ROOT / "workers/youtube_upload_worker.py").read_text(encoding="utf-8")
        supervisor = (ROOT / "workers/worker_supervisor.py").read_text(encoding="utf-8")
        health = (ROOT / "src/lib/runtime-health-route.ts").read_text(encoding="utf-8")
        health_contract = (ROOT / "src/lib/runtime-health.ts").read_text(encoding="utf-8")
        for name in ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"):
            with self.subTest(name=name):
                self.assertIn(f'required_env("{name}")', youtube)
        self.assertIn('required_env("SUPABASE_SERVICE_ROLE_KEY")', youtube)
        self.assertIn('required_env("NEXT_PUBLIC_SUPABASE_URL")', youtube)
        self.assertIn("restartStorm", supervisor)
        self.assertIn('"degraded"', health_contract)
        self.assertIn("runtimeHealthHttpStatus(health)", health)
        self.assertIn("dependencies.checkWorkerSupervisor().catch(() => false)", health)

    def test_worker_numeric_environment_values_are_strictly_validated(self) -> None:
        config = (ROOT / "workers/runtime_config.py").read_text(encoding="utf-8")
        queue = (ROOT / "workers/queue_worker.py").read_text(encoding="utf-8")
        youtube = (ROOT / "workers/youtube_upload_worker.py").read_text(encoding="utf-8")
        supervisor = (ROOT / "workers/worker_supervisor.py").read_text(encoding="utf-8")
        for token in ("positive_int", "positive_float", "non_negative_int", "non_negative_float", "tcp_port"):
            self.assertIn(f"def {token}(", config)
        self.assertIn('positive_int("RENDER_POLL_SECONDS", 5)', queue)
        self.assertIn('positive_int("RENDER_MAX_ATTEMPTS", 5)', queue)
        self.assertIn('positive_int("YOUTUBE_POLL_SECONDS", 10)', youtube)
        self.assertIn('positive_int("YOUTUBE_MAX_ATTEMPTS", 10)', youtube)
        self.assertIn('tcp_port("WORKER_HEALTH_PORT", 8765)', supervisor)
        self.assertIn('positive_float("WORKER_SUPERVISOR_INTERVAL", 5)', supervisor)
        self.assertIn("RESTART_MAX < RESTART_BASE", supervisor)

    def test_runtime_config_helpers_reject_invalid_numeric_values(self) -> None:
        from unittest.mock import patch

        from workers.runtime_config import non_negative_float, non_negative_int, positive_float, positive_int, tcp_port

        with patch.dict(os.environ, {"INMEMORI_TEST_INT": "0"}, clear=False):
            with self.assertRaises(ValueError):
                positive_int("INMEMORI_TEST_INT", 5)
        with patch.dict(os.environ, {"INMEMORI_TEST_FLOAT": "-0.5"}, clear=False):
            with self.assertRaises(ValueError):
                positive_float("INMEMORI_TEST_FLOAT", 1.0)
        with patch.dict(os.environ, {"INMEMORI_TEST_GRACE": "-1"}, clear=False):
            with self.assertRaises(ValueError):
                non_negative_int("INMEMORI_TEST_GRACE", 0)
        with patch.dict(os.environ, {"INMEMORI_TEST_GRACE_FLOAT": "0"}, clear=False):
            self.assertEqual(non_negative_float("INMEMORI_TEST_GRACE_FLOAT", 1.0), 0.0)
        with patch.dict(os.environ, {"INMEMORI_TEST_GRACE_FLOAT": "-0.1"}, clear=False):
            with self.assertRaises(ValueError):
                non_negative_float("INMEMORI_TEST_GRACE_FLOAT", 1.0)
        with patch.dict(os.environ, {"INMEMORI_TEST_PORT": "65536"}, clear=False):
            with self.assertRaises(ValueError):
                tcp_port("INMEMORI_TEST_PORT", 8765)
        with patch.dict(os.environ, {"INMEMORI_TEST_PORT": "8765"}, clear=False):
            self.assertEqual(tcp_port("INMEMORI_TEST_PORT", 8000), 8765)

    def test_secrets_and_local_build_artifacts_are_excluded_from_docker_context(self) -> None:
        ignore = (ROOT / ".dockerignore").read_text(encoding="utf-8")
        for entry in (".env", ".env.*", "node_modules", ".next", ".git", "__pycache__"):
            self.assertIn(entry, ignore)


@unittest.skipUnless(LIVE_ENABLED, "set INMEMORI_CONTAINER_NAME and INMEMORI_BASE_URL for a running container")
class RunningDockerRuntimeIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        result = subprocess.run(
            ["docker", "inspect", "--format={{.State.Running}}", CONTAINER],
            check=True,
            capture_output=True,
            text=True,
            timeout=10,
        )
        if result.stdout.strip() != "true":
            raise RuntimeError("The selected InMemori container must already be running; this test never starts it.")

    def test_web_health_and_internal_supervisor_readiness_are_healthy(self) -> None:
        with urlopen(f"{BASE_URL}/api/health", timeout=8) as response:
            self.assertEqual(response.status, 200)
            health = json.loads(response.read())
        self.assertEqual(health["status"], "ok")
        self.assertEqual(health["service"], "inmemori-web")
        self.assertEqual(
            health["checks"],
            {"supabaseReachable": True, "workerHealthy": True, "ffmpegAvailable": True},
        )

        for path in ("/healthz", "/readyz"):
            status, snapshot = container_snapshot(path)
            self.assertEqual(status, 200, snapshot)
            self.assertEqual(snapshot["status"], "ok")
            self.assertEqual(set(snapshot["workers"]), {"render", "youtube"})
            self.assertTrue(all(worker["processAlive"] for worker in snapshot["workers"].values()))

    def test_container_runs_entrypoint_web_supervisor_and_both_workers(self) -> None:
        code = (
            "import json,pathlib; "
            "items=[(p/'cmdline').read_bytes().replace(bytes([0]),b' ').decode(errors='replace') "
            "for p in pathlib.Path('/proc').iterdir() if p.name.isdigit() and (p/'cmdline').exists()]; "
            "print(json.dumps(items))"
        )
        commands = json.loads(docker_exec(code))
        combined = "\n".join(commands)
        for marker in ("/app/start.sh", "workers.worker_supervisor", "workers.queue_worker",
                       "workers.youtube_upload_worker"):
            with self.subTest(process=marker):
                self.assertIn(marker, combined)
        self.assertTrue(
            "next-server" in combined or "next start" in combined,
            "Next.js production server process was not found in container /proc.",
        )

    @unittest.skipUnless(
        os.getenv("INMEMORI_ALLOW_WORKER_KILL") == "1",
        "set INMEMORI_ALLOW_WORKER_KILL=1 only for an idle disposable/staging container",
    )
    def test_render_worker_crash_is_detected_and_recovered_without_youtube_restart(self) -> None:
        before_status, before = container_snapshot()
        self.assertEqual(before_status, 200, before)
        render_restarts = before["workers"]["render"]["restartCount"]
        youtube_restarts = before["workers"]["youtube"]["restartCount"]

        kill_code = "\n".join([
            "import os, pathlib, signal",
            "matches = [int(p.name) for p in pathlib.Path('/proc').iterdir()",
            "           if p.name.isdigit() and (p/'cmdline').exists()",
            "           and (p/'cmdline').read_bytes().rstrip(bytes([0])).split(bytes([0]))[-1] == b'workers.queue_worker']",
            "assert len(matches) == 1, f'expected one render worker, found {matches}'",
            "os.kill(matches[0], signal.SIGKILL)",
            "print(matches[0])",
        ])
        killed_pid = docker_exec(kill_code)
        self.assertTrue(killed_pid.isdigit())

        deadline = time.monotonic() + 100
        recovered = None
        while time.monotonic() < deadline:
            status, snapshot = container_snapshot()
            render = snapshot["workers"]["render"]
            youtube = snapshot["workers"]["youtube"]
            if (
                render["restartCount"] > render_restarts
                and render["processAlive"]
                and render["status"] == "ok"
            ):
                recovered = (status, snapshot)
                break
            time.sleep(2)
        self.assertIsNotNone(recovered, "render worker did not recover before timeout")
        _, snapshot = recovered
        self.assertEqual(snapshot["workers"]["youtube"]["restartCount"], youtube_restarts)
        self.assertTrue(snapshot["workers"]["youtube"]["processAlive"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
