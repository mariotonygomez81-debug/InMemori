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
        self.assertIn('npm run start -- --hostname "$WEB_HOST" --port "$WEB_PORT"', script)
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
        self.assertIn('["-u", "-m", "workers.account_deletion_worker"]', supervisor)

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
        health_route = (ROOT / "src/lib/runtime-health-dependencies.ts").read_text(encoding="utf-8")
        self.assertIn("COPY workers ./workers", (ROOT / "Dockerfile").read_text(encoding="utf-8"))
        self.assertTrue((ROOT / "workers/preview_cleanup.py").is_file())
        self.assertIn('execFileSync("ffmpeg"', health_route)
        self.assertIn('fetch(`http://127.0.0.1:${port}/healthz`', health_route)
        self.assertIn('["-u", "-m", "workers.queue_worker"]', supervisor)
        self.assertIn('from workers.worker_runtime import write_heartbeat', render_worker)
        deletion_worker = (ROOT / "workers/account_deletion_worker.py").read_text(encoding="utf-8")
        self.assertIn('"account-deletion": ["-u", "-m", "workers.account_deletion_worker"]', supervisor)
        self.assertIn('ACCOUNT_DELETION_PROCESSOR_RELEASED', deletion_worker)
        self.assertIn('if not release_latch_open():', deletion_worker)
        self.assertIn('set_state("disabled", reason="release_latch_closed")', deletion_worker)

    def test_render_and_example_declare_the_complete_worker_environment_contract(self) -> None:
        import re

        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        example = (ROOT / ".env.example").read_text(encoding="utf-8")
        render_keys = set(re.findall(r"(?m)^      - key: ([A-Z][A-Z0-9_]*)$", render))
        example_keys = set(re.findall(r"(?m)^([A-Z][A-Z0-9_]*)=", example))
        required = {
            "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_URL",
            "NEXT_PUBLIC_SUPABASE_ANON_KEY", "INMEMORI_SUPABASE_URL", "INMEMORI_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "PREVIEW_CLEANUP_SECRET", "INMEMORI_CRON_SECRET",
            "YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN",
            "YOUTUBE_VIDEO_BUCKET", "YOUTUBE_MAX_ATTEMPTS", "YOUTUBE_POLL_SECONDS",
            "RENDER_PHOTO_BUCKET", "RENDER_CONCURRENCY", "RENDER_POLL_SECONDS",
            "RENDER_MAX_ATTEMPTS", "RENDER_VOICE", "PREVIEW_CLEANUP_INTERVAL_SECONDS", "PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS",
            "CAPSULE_RELEASE_INTERVAL_SECONDS", "TIME_CAPSULE_DELIVERY_CLEANUP_INTERVAL_SECONDS",
            "INMEMORI_TIME_CAPSULE_DELIVERY_STORAGE_READY", "INMEMORI_TIME_CAPSULE_DELIVERY_CLEANUP_ENABLED",
            "WORKER_HEALTH_HOST", "WORKER_HEALTH_PORT",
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

    def test_private_credentials_are_sync_false_and_never_browser_exposed(self) -> None:
        import re

        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        blocks = re.findall(r"(?m)^      - key: ([A-Z][A-Z0-9_]*)\n((?:        .*\n?)*)", render)
        settings = {key: body for key, body in blocks}
        private = (
            "SUPABASE_SERVICE_ROLE_KEY",
            "PREVIEW_CLEANUP_SECRET",
            "INMEMORI_CRON_SECRET",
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

    def test_next_public_values_are_runtime_bound_not_directly_inlined(self) -> None:
        import re

        candidates = list((ROOT / "src").rglob("*.ts")) + list((ROOT / "src").rglob("*.tsx"))
        candidates.append(ROOT / "middleware.ts")
        direct_accesses = []
        for path in candidates:
            source = path.read_text(encoding="utf-8")
            for line_number, line in enumerate(source.splitlines(), start=1):
                if re.search(r"process\\.env\\.NEXT_PUBLIC_[A-Z0-9_]+", line):
                    direct_accesses.append(f"{path.relative_to(ROOT)}:{line_number}")
        self.assertEqual(direct_accesses, [], f"Next.js would freeze public env values at build time: {direct_accesses}")
        runtime_env = (ROOT / "src/lib/runtime-env.ts").read_text(encoding="utf-8")
        self.assertIn("return process.env[name]", runtime_env)
        self.assertIn("getRuntimeEnv(\"NEXT_PUBLIC_SUPABASE_URL\")", runtime_env)
        self.assertIn("getRuntimeEnv(\"NEXT_PUBLIC_SUPABASE_ANON_KEY\")", runtime_env)

    def test_browser_supabase_client_receives_only_allowlisted_runtime_public_config(self) -> None:
        client = (ROOT / "src/lib/supabase/client.ts").read_text(encoding="utf-8")
        layout = (ROOT / "src/app/layout.tsx").read_text(encoding="utf-8")
        runtime_env = (ROOT / "src/lib/runtime-env.ts").read_text(encoding="utf-8")
        self.assertIn("window.__INMEMORI_PUBLIC_CONFIG__", client)
        self.assertNotIn("process.env.", client)
        self.assertIn('export const dynamic = "force-dynamic"', layout)
        self.assertIn("serializePublicRuntimeConfig()", layout)
        self.assertIn("JSON.stringify(getPublicRuntimeConfig())", runtime_env)
        self.assertIn("replace(/</g", runtime_env)
        for forbidden in ("SUPABASE_SERVICE_ROLE_KEY", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"):
            self.assertNotIn(forbidden, runtime_env)
            self.assertNotIn(forbidden, client)

    def test_server_only_supabase_and_health_paths_use_runtime_environment(self) -> None:
        env_schema = (ROOT / "src/lib/env.ts").read_text(encoding="utf-8")
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        health = (ROOT / "src/lib/runtime-health-dependencies.ts").read_text(encoding="utf-8")
        checkout = (ROOT / "src/app/api/checkout/route.ts").read_text(encoding="utf-8")
        self.assertIn('import "server-only"', env_schema)
        self.assertIn('getRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY")', env_schema)
        self.assertIn("process.env.INMEMORI_SUPABASE_URL", middleware)
        self.assertIn("process.env.INMEMORI_SUPABASE_ANON_KEY", middleware)
        self.assertNotIn("getRuntimeEnv", middleware)
        self.assertIn('getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL")', health)
        self.assertIn('getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")', health)
        self.assertIn('getRuntimeEnv("NEXT_PUBLIC_APP_URL")', checkout)
        for path in ("src/lib/supabase/server.ts", "src/lib/supabase/admin.ts", "src/lib/supabase/public.ts"):
            self.assertIn("getRuntimeEnv(", (ROOT / path).read_text(encoding="utf-8"))

    def test_render_runtime_public_variables_are_not_docker_build_args(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        for name in ("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_APP_URL"):
            self.assertIn("- key: " + name + "\n        sync: false", render)
            self.assertIn("sync: false", render.split(f"- key: {name}", 1)[1].split("- key:", 1)[0])
            self.assertNotRegex(dockerfile, rf"(?m)^ARG {name}=")
        self.assertIn('autoDeployTrigger: "off"', render)

    def test_secrets_and_local_build_artifacts_are_excluded_from_docker_context(self) -> None:
        ignore = (ROOT / ".dockerignore").read_text(encoding="utf-8")
        for entry in (".env", ".env.*", "node_modules", ".next", ".git", "__pycache__"):
            self.assertIn(entry, ignore)


    def test_edge_middleware_uses_runtime_edge_compatible_environment_access(self) -> None:
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        example = (ROOT / ".env.example").read_text(encoding="utf-8")
        self.assertNotIn("getRuntimeEnv", middleware)
        self.assertNotIn("process.env[", middleware)
        self.assertIn("process.env.INMEMORI_SUPABASE_URL", middleware)
        self.assertIn("process.env.INMEMORI_SUPABASE_ANON_KEY", middleware)
        for name in ("INMEMORI_SUPABASE_URL", "INMEMORI_SUPABASE_ANON_KEY"):
            self.assertIn("- key: " + name + "\n        sync: false", render)
            self.assertIn(name + "=", example)
        self.assertNotIn("NEXT_PUBLIC_", middleware)

    def test_server_only_boundaries_cover_server_supabase_clients(self) -> None:
        for path in ("src/lib/env.ts", "src/lib/supabase/server.ts", "src/lib/supabase/admin.ts", "src/lib/supabase/public.ts"):
            source = (ROOT / path).read_text(encoding="utf-8")
            self.assertIn("import \"server-only\"", source)
        client_files = [path for path in (ROOT / "src").rglob("*.tsx") if "use client" in path.read_text(encoding="utf-8")[:100]]
        for path in client_files:
            source = path.read_text(encoding="utf-8")
            for forbidden in ("@/lib/env", "@/lib/supabase/admin", "@/lib/supabase/server", "@/lib/supabase/public"):
                self.assertNotIn(forbidden, source, "server-only import in " + str(path))

    def test_public_bootstrap_html_is_dynamic_unshared_and_csp_compatible(self) -> None:
        layout = (ROOT / "src/app/layout.tsx").read_text(encoding="utf-8")
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        next_config = (ROOT / "next.config.mjs").read_text(encoding="utf-8")
        runtime_env = (ROOT / "src/lib/runtime-env.ts").read_text(encoding="utf-8")
        self.assertIn("force-dynamic", layout)
        self.assertIn("revalidate = 0", layout)
        self.assertIn("force-no-store", layout)
        self.assertIn("serializePublicRuntimeConfig()", layout)
        self.assertIn("private, no-store, max-age=0, must-revalidate", middleware)
        self.assertIn("CDN-Cache-Control", middleware)
        self.assertIn("Vercel-CDN-Cache-Control", middleware)
        self.assertIn("matcher:", middleware)
        self.assertNotIn("Content-Security-Policy", next_config)
        self.assertIn("replace(/</g", runtime_env)

    def test_public_bootstrap_never_contains_server_secrets(self) -> None:
        runtime_env = (ROOT / "src/lib/runtime-env.ts").read_text(encoding="utf-8")
        client = (ROOT / "src/lib/supabase/client.ts").read_text(encoding="utf-8")
        admin = (ROOT / "src/lib/supabase/admin.ts").read_text(encoding="utf-8")
        for secret in ("SUPABASE_SERVICE_ROLE_KEY", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN", "MERCADOPAGO_ACCESS_TOKEN"):
            self.assertNotIn(secret, runtime_env)
            self.assertNotIn(secret, client)
        self.assertIn("import \"server-only\"", admin)
        self.assertIn("getRuntimeEnv(\"SUPABASE_SERVICE_ROLE_KEY\")", admin)

    def test_no_next_public_environment_access_is_frozen_in_application_source(self) -> None:
        sources = list((ROOT / "src").rglob("*.ts")) + list((ROOT / "src").rglob("*.tsx")) + [ROOT / "middleware.ts"]
        matches = []
        for path in sources:
            for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
                if "process.env.NEXT_PUBLIC_" in line:
                    matches.append(f"{path.relative_to(ROOT)}:{line_number}")
        self.assertEqual(matches, [], "NEXT_PUBLIC values must be runtime-resolved through getRuntimeEnv: " + ", ".join(matches))

    def test_maintenance_secrets_are_declared_private_and_runtime_resolved(self) -> None:
        render = (ROOT / "render.yaml").read_text(encoding="utf-8")
        example = (ROOT / ".env.example").read_text(encoding="utf-8")
        env_schema = (ROOT / "src/lib/env.ts").read_text(encoding="utf-8")
        for name in ("PREVIEW_CLEANUP_SECRET", "INMEMORI_CRON_SECRET"):
            self.assertIn("- key: " + name, render)
            self.assertIn(name + "=", example)
            self.assertIn(name + ": z.string().min(32).optional()", env_schema)
            self.assertIn(f'{name}: getRuntimeEnv("{name}")', env_schema)
        self.assertIn("sync: false", render)

    def test_maintenance_routes_use_constant_time_bearer_validation(self) -> None:
        helper = (ROOT / "src/lib/security/bearer-secret.ts").read_text(encoding="utf-8")
        cleanup = (ROOT / "src/app/api/preview-drafts/cleanup/route.ts").read_text(encoding="utf-8")
        capsules = (ROOT / "src/app/api/internal/time-capsules/release/route.ts").read_text(encoding="utf-8")
        self.assertIn('import "server-only"', helper)
        self.assertIn("timingSafeEqual", helper)
        self.assertIn("Buffer.from", helper)
        self.assertIn("suppliedBytes.length === expectedBytes.length", helper)
        self.assertNotIn("supplied.length!==secret.length", capsules)
        self.assertIn("isValidBearerSecret", cleanup)
        self.assertIn("isValidBearerSecret", capsules)
        for source in (cleanup, capsules):
            self.assertIn('export const runtime = "nodejs"', source)
            self.assertIn('export const dynamic = "force-dynamic"', source)

    def test_api_responses_have_global_private_no_store_and_security_headers(self) -> None:
        config = (ROOT / "next.config.mjs").read_text(encoding="utf-8")
        self.assertIn('source: "/api/:path*"', config)
        self.assertIn("private, no-store, max-age=0, must-revalidate", config)
        self.assertIn("X-Content-Type-Options", config)
        self.assertIn("nosniff", config)
        self.assertIn("Referrer-Policy", config)
        self.assertIn("X-Frame-Options", config)
        self.assertIn("DENY", config)


    def test_csrf_guard_rejects_cross_site_api_mutations_without_blocking_server_integrations(self) -> None:
        helper = (ROOT / "src/lib/security/csrf.ts").read_text(encoding="utf-8")
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        for token in ("SAFE_METHODS", '"sec-fetch-site"', '"cross-site"', '"origin"', '"referer"',
                      "new URL(origin).origin", "new URL(request.url).origin"):
            with self.subTest(token=token):
                self.assertIn(token, helper)
        self.assertIn('pathname.startsWith("/api/") && isCrossSiteMutation(request)', middleware)
        self.assertIn("Origen de solicitud no permitido.", middleware)
        self.assertIn("status: 403", middleware)
        # Requests without browser Origin/Fetch Metadata remain valid for signed webhooks
        # and bearer-authenticated maintenance workers; their route-level auth stays mandatory.
        webhook = (ROOT / "src/app/api/webhooks/mercadopago/route.ts").read_text(encoding="utf-8")
        cleanup = (ROOT / "src/app/api/preview-drafts/cleanup/route.ts").read_text(encoding="utf-8")
        capsules = (ROOT / "src/app/api/internal/time-capsules/release/route.ts").read_text(encoding="utf-8")
        self.assertIn("verifyMercadoPagoWebhookSignature", webhook)
        self.assertIn("getMercadoPagoPayment", webhook)
        self.assertIn("isValidBearerSecret", cleanup)
        self.assertIn("isValidBearerSecret", capsules)

    def test_admin_api_routes_resolve_authorization_on_server_and_limit_sensitive_fields(self) -> None:
        admin_routes = (
            "src/app/api/admin/access/route.ts", "src/app/api/admin/audit/route.ts",
            "src/app/api/admin/memorials/route.ts", "src/app/api/admin/orders/route.ts",
            "src/app/api/admin/orders/[id]/route.ts", "src/app/api/admin/overview/route.ts",
            "src/app/api/admin/users/route.ts",
        )
        for route in admin_routes:
            source = (ROOT / route).read_text(encoding="utf-8")
            with self.subTest(route=route):
                self.assertIn("getAdminContext()", source)
                self.assertNotIn("x-admin", source.lower())
        admin_context = (ROOT / "src/lib/admin/server.ts").read_text(encoding="utf-8")
        self.assertIn("session.auth.getUser()", admin_context)
        self.assertIn('session.rpc("get_current_admin_access")', admin_context)
        self.assertIn('access.access_level !== "admin" || !["operations", "global"].includes(String(access.scope))', admin_context)
        orders = (ROOT / "src/app/api/admin/orders/route.ts").read_text(encoding="utf-8")
        self.assertIn("const { mp_payment_id, user_id, ...safeOrder } = order", orders)
        self.assertIn('"Cache-Control": "no-store', orders)

    def test_anonymous_preview_uses_hashed_capability_private_bucket_and_short_signed_urls(self) -> None:
        preview = (ROOT / "src/lib/preview-drafts.ts").read_text(encoding="utf-8")
        create_route = (ROOT / "src/app/api/preview-drafts/route.ts").read_text(encoding="utf-8")
        photo_route = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text(encoding="utf-8")
        read_route = (ROOT / "src/app/api/preview-drafts/[id]/route.ts").read_text(encoding="utf-8")
        migration = (ROOT / "supabase/migrations/009_anonymous_preview_drafts.sql").read_text(encoding="utf-8")
        self.assertIn("randomBytes(32)", preview)
        self.assertIn("createHash(\"sha256\")", preview)
        self.assertIn("token_hash", preview)
        self.assertIn("httpOnly: true", create_route)
        self.assertIn('sameSite: "lax"', create_route)
        self.assertIn('path: `/api/preview-drafts/${data.id}`', create_route)
        self.assertIn("MAX_PREVIEW_PHOTO_BYTES", photo_route)
        self.assertIn("validImageHeader", photo_route)
        self.assertIn("createSignedUrl(photo.storage_path, 600)", read_route)
        self.assertIn("public=false", migration)
        self.assertIn("revoke all on public.preview_drafts, public.preview_draft_photos from anon, authenticated", migration)

    def test_publication_and_storage_expose_only_explicitly_consented_fields(self) -> None:
        migration = (ROOT / "supabase/migrations/017_explicit_memorial_publication.sql").read_text(encoding="utf-8")
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text(encoding="utf-8")
        initial_schema = (ROOT / "supabase/migrations/001_inmemori_elite_schema.sql").read_text(encoding="utf-8")
        self.assertIn("memorial-uploads", initial_schema)
        self.assertIn("false", initial_schema.split("insert into storage.buckets", 1)[1].split(";", 1)[0])
        self.assertIn("public=true", migration)
        self.assertIn("public_visible=true", migration)
        self.assertIn("public_memorial_profiles", migration)
        self.assertIn("mi.public_storage_path", migration)
        self.assertIn("revoke select on public.memorials from anon", migration)
        self.assertIn("revoke select on public.media_items from anon", migration)
        for sensitive in ("access_pin", "youtube_unlisted_url", "mp_payment_id", "mi.storage_path"):
            self.assertNotIn(sensitive, migration.split("create view public.public_memorial_profiles", 1)[1].split(";", 1)[0])
        self.assertIn("memorialPublicationRequestSchema.safeParse", route)
        self.assertIn("Cache-Control", route)

    def test_public_write_routes_validate_payloads_and_provider_webhook_is_cryptographically_verified(self) -> None:
        webhook = (ROOT / "src/app/api/webhooks/mercadopago/route.ts").read_text(encoding="utf-8")
        self.assertIn("verifyMercadoPagoWebhookSignature", webhook)
        self.assertIn("getMercadoPagoPayment(paymentId, accessToken)", webhook)
        self.assertIn("validateMercadoPagoPayment(payment, order)", webhook)
        self.assertIn("apply_verified_mercadopago_payment", webhook)
        public_condolence = (ROOT / "src/app/api/public/memorials/[slug]/condolences/route.ts").read_text(encoding="utf-8")
        self.assertIn("publicCondolenceSchema.safeParse", public_condolence)
        self.assertIn("submit_public_condolence_secure", public_condolence)
        self.assertIn("CONDOLENCE_RATE_LIMITED", public_condolence)
        preview = (ROOT / "src/app/api/preview-drafts/route.ts").read_text(encoding="utf-8")
        self.assertIn("schema.safeParse(body)", preview)
        self.assertIn("readJsonBodyLimited(request, MAX_PREVIEW_REQUEST_BYTES)", preview)
        self.assertIn("PREVIEW_TTL_SECONDS", preview)

    def test_browser_session_and_referral_cookies_keep_http_only_lax_and_scoped_attributes(self) -> None:
        preview = (ROOT / "src/app/api/preview-drafts/route.ts").read_text(encoding="utf-8")
        referral = (ROOT / "src/app/api/referrals/capture/route.ts").read_text(encoding="utf-8")
        partner = (ROOT / "src/app/api/partner/counter-orders/[id]/claim-link/route.ts").read_text(encoding="utf-8")
        for source in (preview, referral):
            self.assertIn("httpOnly: true", source)
            self.assertIn('sameSite: "lax"', source)
            self.assertIn("secure: process.env.NODE_ENV === \"production\"", source)
        self.assertIn("path: `/api/preview-drafts/${data.id}`", preview)
        self.assertIn("maxAge: PREVIEW_TTL_SECONDS", preview)
        self.assertIn("maxAge: REFERRAL_TTL_SECONDS", referral)
        self.assertIn("createPartnerClaimToken()", partner)


    def test_public_anonymous_writes_use_durable_atomic_rate_limits(self) -> None:
        migration = (ROOT / "supabase/migrations/023_durable_public_api_rate_limits.sql").read_text(encoding="utf-8")
        helper = (ROOT / "src/lib/security/public-rate-limit.ts").read_text(encoding="utf-8")
        preview = (ROOT / "src/app/api/preview-drafts/route.ts").read_text(encoding="utf-8")
        referral = (ROOT / "src/app/api/referrals/capture/route.ts").read_text(encoding="utf-8")
        self.assertIn("primary key (scope, key_hash, window_started_at)", migration)
        self.assertIn("on conflict (scope, key_hash, window_started_at)", migration)
        self.assertIn("where limits.hits < p_limit", migration)
        self.assertIn("security definer", migration)
        self.assertIn("revoke all on function public.consume_public_api_rate_limit", migration)
        self.assertIn("to service_role", migration)
        self.assertIn('createHmac("sha256", secret)', helper)
        self.assertIn('admin.rpc("consume_public_api_rate_limit"', helper)
        self.assertIn("unavailable: true", helper)
        self.assertIn('"anonymous-preview-create", 5, 600', preview)
        self.assertIn('"referral-capture", 20, 600', referral)
        self.assertIn('status: 429', preview)
        self.assertIn('status: 429', referral)
        self.assertIn('"Retry-After"', preview)
        self.assertIn('"Retry-After"', referral)

    def test_public_write_routes_enforce_actual_body_byte_limits_and_no_store(self) -> None:
        preview = (ROOT / "src/app/api/preview-drafts/route.ts").read_text(encoding="utf-8")
        referral = (ROOT / "src/app/api/referrals/capture/route.ts").read_text(encoding="utf-8")
        body_reader = (ROOT / "src/lib/security/request-body-limit.ts").read_text(encoding="utf-8")
        self.assertIn("request.body.getReader()", body_reader)
        self.assertIn("total > maxBytes", body_reader)
        self.assertIn("reader.cancel(", body_reader)
        for source, limit in ((preview, "16 * 1024"), (referral, "2 * 1024")):
            with self.subTest(limit=limit):
                self.assertIn(limit, source)
                self.assertIn("readJsonBodyLimited(request,", source)
                self.assertIn("application/json", body_reader)
                self.assertIn("requestBodyErrorResponse(error)", source)
                self.assertIn('"Cache-Control": "no-store"', source)
                self.assertNotIn("request.json()", source)


    def test_multipart_photo_routes_bound_stream_before_formdata(self) -> None:
        helper = (ROOT / "src/lib/security/request-body-limit.ts").read_text(encoding="utf-8")
        self.assertIn("request.body.getReader()", helper)
        self.assertIn("total > maxBytes", helper)
        self.assertIn("reader.cancel(", helper)
        for path in (
            "src/app/api/memorials/[id]/photos/route.ts",
            "src/app/api/preview-drafts/[id]/photos/route.ts",
        ):
            source = (ROOT / path).read_text(encoding="utf-8")
            self.assertIn("MAX_MULTIPART_BODY_BYTES = 6 * 1024 * 1024", source)
            self.assertIn("readRequestBytesLimited(request, MAX_MULTIPART_BODY_BYTES)", source)
            self.assertIn("await copy.formData()", source)
            self.assertNotIn("await request.formData()", source)

    def test_rate_limit_migration_is_complete_atomic_and_service_role_only(self) -> None:
        sql = (ROOT / "supabase/migrations/023_durable_public_api_rate_limits.sql").read_text(encoding="utf-8")
        self.assertIn("p_key_hash !~", sql)
        self.assertIn("p_window_seconds is null or p_window_seconds not between 1 and 86400", sql)
        self.assertIn("p_limit is null or p_limit not between 1 and 10000", sql)
        self.assertIn("on conflict (scope, key_hash, window_started_at)", sql)
        self.assertIn("where limits.hits < p_limit", sql)
        self.assertIn("pg_try_advisory_xact_lock", sql)
        self.assertIn("revoke all on function public.consume_public_api_rate_limit", sql)
        self.assertIn("grant execute on function public.consume_public_api_rate_limit", sql)

    def test_rate_limit_uses_only_verified_render_client_ip_header(self) -> None:
        source = (ROOT / "src/lib/security/public-rate-limit.ts").read_text(encoding="utf-8")
        self.assertIn('request.headers.get("cf-connecting-ip")', source)
        self.assertIn("isIP(candidate) === 0", source)
        self.assertIn("if (!secret || !address) return { allowed: false, unavailable: true }", source)
        self.assertNotIn('request.headers.get("x-forwarded-for")', source)
        self.assertNotIn('request.headers.get("x-real-ip")', source)

    def test_isolated_concurrency_harness_is_opt_in_and_never_runs_in_default_ci(self) -> None:
        harness = (ROOT / "supabase/tests/023_rate_limit_concurrency.sql").read_text(encoding="utf-8")
        guide = (ROOT / "docs/GUIA_PRUEBAS_RATE_LIMIT_023.md").read_text(encoding="utf-8")
        self.assertIn("consume_public_api_rate_limit", harness)
        self.assertIn("pgbench", guide)
        self.assertIn("desechable", guide)
        self.assertIn("No ejecutar contra Supabase remoto", guide)

    def test_middleware_applies_global_declared_api_body_ceiling_and_csrf(self) -> None:
        source = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        self.assertIn('pathname.startsWith("/api/")', source)
        self.assertIn('request.headers.get("content-length")', source)
        self.assertIn("10 * 1024 * 1024", source)
        self.assertIn("isTimeCapsuleMediaUpload", source)
        self.assertIn("100 * 1024 * 1024 : isMemorialAudioUpload", source)
        self.assertIn("Number.isSafeInteger(Number(declaredLength))", source)
        self.assertIn("isCrossSiteMutation(request)", source)
        self.assertIn("status: 413", source)

    def test_private_storage_and_public_copy_are_separated_by_rls_and_bucket(self) -> None:
        private = (ROOT / "supabase/migrations/003_memorial_edit_and_photo_storage.sql").read_text(encoding="utf-8")
        paid = (ROOT / "supabase/migrations/014_paid_memorial_photo_gallery.sql").read_text(encoding="utf-8")
        public = (ROOT / "supabase/migrations/017_explicit_memorial_publication.sql").read_text(encoding="utf-8")
        self.assertIn("bucket_id = 'memorial-uploads'", private)
        self.assertIn("(storage.foldername(name))[1] = auth.uid()::text", private)
        self.assertIn("m.is_preview_draft = true", private)
        self.assertIn("drop policy if exists memorial_uploads_draft_owner_insert", paid)
        self.assertIn("memorial_uploads_free_preview_owner_insert", paid)
        self.assertIn("values ('memorial-public','memorial-public',true", public)
        self.assertIn("drop policy if exists memorial_public_admin_insert on storage.objects", public)
        self.assertIn("grant select on public.public_memorial_profiles to anon,authenticated", public)
        self.assertIn("revoke select on public.memorials from anon", public)

    def test_public_memorial_status_get_is_read_only_and_never_releases_capsules(self) -> None:
        source = (ROOT / "src/app/api/public/memorials/[slug]/status/route.ts").read_text(encoding="utf-8")
        self.assertNotIn("createAdminClient", source)
        self.assertNotIn("release_due_time_capsules", source)
        self.assertIn("createPublicClient", source)
        self.assertIn("Cache-Control", source)

    def test_postgres_ci_migration_glob_excludes_unapproved_023(self) -> None:
        workflow = (ROOT / ".github/workflows/render-queue-tests.yml").read_text(encoding="utf-8")
        self.assertIn("supabase/migrations/0[0-1][0-9]_*.sql", workflow)
        self.assertIn("supabase/migrations/02[0-2]_*.sql", workflow)
        self.assertNotIn("for migration in supabase/migrations/0[0-9][0-9]_*.sql", workflow)
        self.assertIn("Apply complete migration chain 001-022", workflow)
        self.assertIn("workflow_dispatch:", workflow)
        self.assertNotIn("  push:", workflow)
        self.assertNotIn("workers/preview_cleanup.py", workflow)

    def test_public_photo_error_responses_do_not_echo_storage_or_database_errors(self) -> None:
        preview = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text(encoding="utf-8")
        self.assertNotIn("error instanceof Error ? error.message", preview)


    def test_mutating_json_api_routes_use_streaming_endpoint_limits(self) -> None:
        routes = {
            "src/app/api/admin/access/route.ts": "8192",
            "src/app/api/admin/condolence-reports/route.ts": "4096",
            "src/app/api/admin/orders/[id]/route.ts": "8192",
            "src/app/api/checkout/route.ts": "32768",
            "src/app/api/memorials/[id]/biography-ai/route.ts": "32768",
            "src/app/api/ai/restore-photo/route.ts": "8192",
            "src/app/api/memorials/[id]/photos/route.ts": "8192",
            "src/app/api/memorials/[id]/wizard/route.ts": "16384",
            "src/app/api/memorials/[id]/condolences/route.ts": "16384",
            "src/app/api/memorials/[id]/family/route.ts": "16384",
            "src/app/api/memorials/[id]/publication/route.ts": "32768",
            "src/app/api/memorials/[id]/route.ts": "16384",
            "src/app/api/memorials/[id]/time-capsules/route.ts": "16384",
            "src/app/api/orders/[orderId]/memorial/route.ts": "16384",
            "src/app/api/partner/claim-intake/route.ts": "16384",
            "src/app/api/partner/counter-orders/route.ts": "32768",
            "src/app/api/public/memorials/[slug]/condolences/route.ts": "16384",
            "src/app/api/public/memorials/[slug]/condolence-reports/route.ts": "4096",
            "src/app/api/preview-drafts/route.ts": "MAX_PREVIEW_REQUEST_BYTES",
            "src/app/api/referrals/capture/route.ts": "MAX_REFERRAL_REQUEST_BYTES",
            "src/app/api/webhooks/mercadopago/route.ts": "65536",
            "src/app/api/memorials/route.ts": "16384",
        }
        for path, limit in routes.items():
            source = (ROOT / path).read_text(encoding="utf-8")
            with self.subTest(path=path):
                self.assertIn("readJsonBodyLimited(request,", source)
                self.assertIn(limit, source)
                self.assertNotIn("request.json()", source)


    def test_public_condolence_reporting_is_consent_bound_and_admin_review_only(self) -> None:
        public_route = (ROOT / "src/app/api/public/memorials/[slug]/condolence-reports/route.ts").read_text(encoding="utf-8")
        admin_route = (ROOT / "src/app/api/admin/condolence-reports/route.ts").read_text(encoding="utf-8")
        migration = (ROOT / "supabase/migrations/059_public_condolence_reports.sql").read_text(encoding="utf-8")
        self.assertIn("submit_public_condolence_report", public_route)
        self.assertIn("readJsonBodyLimited(request, 4096)", public_route)
        self.assertIn("getAdminContext()", admin_route)
        self.assertIn("isCrossSiteMutation(request)", admin_route)
        self.assertIn("resolve_public_condolence_report", admin_route)
        self.assertIn("enable row level security", migration)
        self.assertIn("revoke all on public.condolence_reports from public,anon,authenticated", migration)
        self.assertIn("p.show_condolences=true and p.condolences_consent_at is not null", migration)
        self.assertIn("moderation_status='approved' and is_approved=true", migration)
        self.assertIn("public_condolence_report.'||p_decision", migration)

    def test_json_reader_rejects_oversize_chunked_and_invalid_json_bodies(self) -> None:
        helper = (ROOT / "src/lib/security/request-body-limit.ts").read_text(encoding="utf-8")
        self.assertIn("readRequestBodyLimited(request, maxBytes)", helper)
        self.assertIn("RequestBodyTooLargeError", helper)
        self.assertIn("JSON.parse(result.text)", helper)
        self.assertIn("request.body.getReader()", helper)
        self.assertIn("total > maxBytes", helper)
        self.assertIn('contentType !== "application/json"', helper)

    def test_publication_revocation_hides_profile_before_storage_cleanup_and_is_retryable(self) -> None:
        migration = (ROOT / "supabase/migrations/017_explicit_memorial_publication.sql").read_text(encoding="utf-8")
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text(encoding="utf-8")
        revoke = migration.split("create or replace function public.unpublish_memorial_secure", 1)[1]
        self.assertIn("revoked_at=coalesce(revoked_at,now())", revoke)
        self.assertIn("set is_public=false,is_preview_draft=true,published_at=null", revoke)
        self.assertIn("set public_visible=false", revoke)
        self.assertIn("return jsonb_build_object('unpublished',true,'paths',paths)", revoke)
        self.assertNotIn('admin.storage.from(PUBLIC_BUCKET).remove(paths)', route)
        self.assertIn("cleanupPending: paths.length > 0", route)
        self.assertIn("unpublish_memorial_secure", route)
        self.assertIn('.not("public_storage_path", "is", null)', route)

    def test_oversized_json_has_centralized_413_and_invalid_json_400(self) -> None:
        helper = (ROOT / "src/lib/security/request-body-limit.ts").read_text(encoding="utf-8")
        self.assertIn("requestBodyErrorResponse", helper)
        self.assertIn("status: 413", helper)
        self.assertIn("status: 400", helper)
        self.assertIn('error: "La solicitud supera el tamaño máximo permitido."', helper)
        self.assertIn('error: "La solicitud debe contener JSON válido."', helper)
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        self.assertIn('request.nextUrl.pathname.startsWith("/api/")', middleware)
        self.assertIn('response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate")', middleware)

    def test_all_api_route_handlers_avoid_unbounded_request_json(self) -> None:
        routes = sorted((ROOT / "src/app/api").rglob("route.ts"))
        self.assertTrue(routes)
        for route in routes:
            source = route.read_text(encoding="utf-8")
            with self.subTest(route=str(route.relative_to(ROOT))):
                self.assertNotIn("request.json()", source)
                self.assertNotIn("request.formData()", source)

    def test_api_security_matrix_covers_all_route_handlers(self) -> None:
        matrix = (ROOT / "docs/API_SECURITY_MATRIX_HITO_036.md").read_text(encoding="utf-8")
        self.assertEqual(matrix.count("| /api/"), len(sorted((ROOT / "src/app/api").rglob("route.ts"))))
        self.assertIn("/api/admin/condolence-reports", matrix)
        self.assertIn("/api/public/memorials/[slug]/condolence-reports", matrix)
        self.assertIn("CSRF", matrix)
        self.assertIn("Content-Type / límite de cuerpo", matrix)
        self.assertIn("Cache-Control", matrix)
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        self.assertIn('request.nextUrl.pathname.startsWith("/api/")', middleware)
        self.assertIn('response.headers.set("CDN-Cache-Control", "no-store")', middleware)

    def test_publication_storage_cleanup_is_persisted_and_retryable(self) -> None:
        route = (ROOT / "src/app/api/memorials/[id]/publication/route.ts").read_text(encoding="utf-8")
        self.assertIn("hasPendingPublicObjects", route)
        self.assertIn('.eq("public_visible", false)', route)
        self.assertIn('admin.rpc("stage_memorial_publication_media_path"', route)
        self.assertNotIn("public_storage_path: publicPath, public_visible: false", route)
        self.assertNotIn("cleanupPendingPublicObjects", route)
        self.assertNotIn("storage.from(PUBLIC_BUCKET).remove", route)
        self.assertNotIn("update({ public_storage_path: null })", route)
        self.assertIn("barrido seguro", route)

    def test_api_error_responses_do_not_echo_preview_claim_internal_errors(self) -> None:
        source = (ROOT / "src/app/api/preview-drafts/[id]/claim/route.ts").read_text(encoding="utf-8")
        self.assertNotIn("error instanceof Error ? error.message", source)
        self.assertIn("No se pudo vincular el borrador.", source)


    def test_oversized_json_errors_are_centralized_as_http_413(self) -> None:
        helper = (ROOT / "src/lib/security/request-body-limit.ts").read_text(encoding="utf-8")
        self.assertIn("error instanceof RequestBodyTooLargeError", helper)
        self.assertIn("status: 413", helper)
        self.assertIn("status: 400", helper)
        routes = [
            "src/app/api/admin/access/route.ts",
            "src/app/api/admin/orders/[id]/route.ts",
            "src/app/api/checkout/route.ts",
            "src/app/api/memorials/[id]/biography-ai/route.ts",
            "src/app/api/memorials/[id]/condolences/route.ts",
            "src/app/api/memorials/[id]/family/route.ts",
            "src/app/api/memorials/[id]/photos/route.ts",
            "src/app/api/memorials/[id]/publication/route.ts",
            "src/app/api/memorials/[id]/route.ts",
            "src/app/api/memorials/[id]/time-capsules/route.ts",
            "src/app/api/memorials/[id]/wizard/route.ts",
            "src/app/api/memorials/route.ts",
            "src/app/api/orders/[orderId]/memorial/route.ts",
            "src/app/api/partner/claim-intake/route.ts",
            "src/app/api/partner/counter-orders/route.ts",
            "src/app/api/public/memorials/[slug]/condolences/route.ts",
            "src/app/api/webhooks/mercadopago/route.ts",
            "src/app/api/preview-drafts/route.ts",
            "src/app/api/referrals/capture/route.ts",
        ]
        for path in routes:
            source = (ROOT / path).read_text(encoding="utf-8")
            with self.subTest(path=path):
                self.assertIn("requestBodyErrorResponse(error)", source)

    def test_api_security_matrix_covers_all_route_handlers(self) -> None:
        # Hito 152 adds public reporting and its admin review endpoint to the inventory.
        matrix = (ROOT / "docs/API_SECURITY_MATRIX_HITO036.md").read_text(encoding="utf-8")
        api_root = ROOT / "src/app/api"
        route_files = sorted(api_root.rglob("route.ts"))
        self.assertEqual(matrix.count("| /api/"), len(route_files))
        self.assertIn("| /api/health | GET | Público; liveness inmediato", matrix)
        self.assertIn("| /api/health/ready | GET | Público; readiness agregado", matrix)
        self.assertIn("| /api/health/live | GET | Público; liveness inmediato", matrix)
        for route in route_files:
            relative = "/api/" + str(route.relative_to(api_root)).replace("/route.ts", "").replace("route.ts", "")
            with self.subTest(route=relative):
                self.assertIn(relative, matrix)
        next_config = (ROOT / "next.config.mjs").read_text(encoding="utf-8")
        self.assertIn('source: "/api/:path*"', next_config)
        self.assertIn('value: "private, no-store, max-age=0, must-revalidate"', next_config)

    def test_csrf_requires_origin_metadata_for_cookie_mutations_and_allows_authenticated_integrations(self) -> None:
        helper = (ROOT / "src/lib/security/csrf.ts").read_text(encoding="utf-8")
        self.assertIn("hasBearerCredential", helper)
        self.assertIn("hasSignedWebhookMetadata", helper)
        self.assertIn("!origin && !referer && !hasBearerCredential && !hasSignedWebhookMetadata", helper)
        self.assertIn(r"/^Bearer\s+\S+$/i", helper)
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        self.assertIn(r"/^\d+$/", middleware)

    def test_preview_cleanup_reports_safe_retry_counters_and_sanitizes_logs(self) -> None:
        route = (ROOT / "src/app/api/preview-drafts/cleanup/route.ts").read_text(encoding="utf-8")
        worker = (ROOT / "workers/preview_cleanup.py").read_text(encoding="utf-8")
        self.assertIn("failedMetadata", route)
        self.assertIn("failedStorage", route)
        self.assertIn("failedDelete", route)
        self.assertIn("failures: { metadata: failedMetadata, storage: failedStorage, delete: failedDelete }", route)
        self.assertIn("stage=expired error_type=%s", worker)
        self.assertIn("stage=claimed_photos error_type=%s", worker)
        self.assertNotIn("LOG.exception", worker)

    def test_private_preview_and_partner_responses_are_no_store(self) -> None:
        preview = (ROOT / "src/app/api/preview-drafts/[id]/route.ts").read_text(encoding="utf-8")
        partner = (ROOT / "src/app/api/partner/overview/route.ts").read_text(encoding="utf-8")
        photos = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text(encoding="utf-8")
        middleware = (ROOT / "middleware.ts").read_text(encoding="utf-8")
        self.assertIn('request.nextUrl.pathname.startsWith("/api/")', middleware)
        self.assertIn('response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate")', middleware)
        self.assertIn("Cache-Control", photos)

    def test_admin_context_fails_closed_on_unexpected_auth_rpc_or_client_exceptions(self) -> None:
        source = (ROOT / "src/lib/admin/server.ts").read_text(encoding="utf-8")
        function_body = source.split("export async function getAdminContext", 1)[1]
        self.assertIn("try {", function_body)
        self.assertIn("session.auth.getUser()", function_body)
        self.assertIn('session.rpc("get_current_admin_access")', function_body)
        self.assertIn("catch {", function_body)
        self.assertIn("return null;", function_body)
        self.assertNotIn("error.message", function_body)

    def test_api_route_responses_never_echo_raw_provider_error_messages(self) -> None:
        routes = sorted((ROOT / "src/app/api").rglob("route.ts"))
        self.assertTrue(routes)
        forbidden = (
            "error: error.message,",
            "error: error.message}",
            "error: error instanceof Error ? error.message",
            "error: String(error)",
            "details: error.message",
            "debug: error",
        )
        for route in routes:
            source = route.read_text(encoding="utf-8")
            with self.subTest(route=str(route.relative_to(ROOT))):
                for fragment in forbidden:
                    self.assertNotIn(fragment, source)

    def test_photo_upload_failure_cleanup_is_best_effort_and_response_is_generic(self) -> None:
        paid = (ROOT / "src/app/api/memorials/[id]/photos/route.ts").read_text(encoding="utf-8")
        preview = (ROOT / "src/app/api/preview-drafts/[id]/photos/route.ts").read_text(encoding="utf-8")
        for source in (paid, preview):
            self.assertIn("catch {", source)
            self.assertIn("Intentá nuevamente.", source) if source is paid else self.assertIn("No se pudo cargar la fotografía.", source)
            self.assertNotIn("error: error instanceof Error ? error.message", source)
        self.assertIn("try { await admin.rpc(\"release_paid_memorial_photo\"", paid)
        self.assertNotIn("try { await admin.storage.from(BUCKET).remove([storagePath]); }", paid)
        self.assertIn('rpc("request_delete_paid_memorial_photo"', paid)
        self.assertIn("cleanupPending: true", paid)
        self.assertIn("try { await admin.rpc(\"release_preview_photo\"", preview)
        self.assertNotIn("admin.storage.from(PREVIEW_BUCKET).remove", preview)
        self.assertIn("finalize_preview_photo_upload", preview)
        self.assertIn("durable storage_path", preview)
        self.assertIn("preserve the pending/ready metadata row", preview)

    def test_admin_memorial_qr_plate_status_fails_closed_on_query_error(self) -> None:
        source = (ROOT / "src/app/api/admin/memorials/route.ts").read_text(encoding="utf-8")
        self.assertIn("if (platesResult.error)", source)
        self.assertIn("No se pudo verificar el estado de las placas.", source)


    def test_admin_plan_pricing_route_is_global_and_audited(self) -> None:
        route = (ROOT / "src/app/api/admin/plans/route.ts").read_text(encoding="utf-8")
        migration = (ROOT / "supabase/migrations/055_admin_plan_price_management.sql").read_text(encoding="utf-8")
        panel = (ROOT / "src/components/admin/PlanPricingPanel.tsx").read_text(encoding="utf-8")
        self.assertIn('context.access.scope !== "global"', route)
        self.assertIn('admin_update_plan_price', route)
        self.assertIn('readJsonBodyLimited', route)
        self.assertIn("for update", migration.lower())
        self.assertIn("platform.plan_price.updated", migration)
        self.assertIn("previous_price_ars", migration)
        self.assertIn("new_price_ars", migration)
        self.assertIn("future_orders_only", migration)
        self.assertIn("El cambio solo afectará nuevas órdenes", panel)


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
            self.assertEqual(set(snapshot["workers"]), {"render", "youtube", "account-deletion"})
            self.assertTrue(all(worker["processAlive"] for worker in snapshot["workers"].values()))

    def test_container_runs_entrypoint_web_supervisor_and_all_workers(self) -> None:
        code = (
            "import json,pathlib; "
            "items=[(p/'cmdline').read_bytes().replace(bytes([0]),b' ').decode(errors='replace') "
            "for p in pathlib.Path('/proc').iterdir() if p.name.isdigit() and (p/'cmdline').exists()]; "
            "print(json.dumps(items))"
        )
        commands = json.loads(docker_exec(code))
        combined = "\n".join(commands)
        for marker in ("/app/start.sh", "workers.worker_supervisor", "workers.queue_worker",
                       "workers.youtube_upload_worker", "workers.account_deletion_worker"):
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
        deletion_restarts = before["workers"]["account-deletion"]["restartCount"]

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
        self.assertEqual(snapshot["workers"]["account-deletion"]["restartCount"], deletion_restarts)
        self.assertTrue(snapshot["workers"]["account-deletion"]["processAlive"])




if __name__ == "__main__":
    unittest.main(verbosity=2)

    def test_admin_runtime_worker_health_route_is_in_current_security_matrix(self) -> None:
        matrix = (ROOT / "docs/API_SECURITY_MATRIX_HITO_036.md").read_text(encoding="utf-8")
        route = (ROOT / "src/app/api/admin/runtime/route.ts").read_text(encoding="utf-8")
        self.assertIn("65 rutas src/app/api", matrix)
        self.assertIn("| /api/admin/runtime | GET |", matrix)
        self.assertIn("getAdminContext()", route)
        self.assertIn("AbortSignal.timeout(1500)", route)
        self.assertIn("private, no-store", route)
