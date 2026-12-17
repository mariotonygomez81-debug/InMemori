# InMemori — pruebas del runtime Docker (opt-in)

Este conjunto prepara la validación de un contenedor **ya iniciado**. No construye imágenes ni crea, inicia, detiene o elimina contenedores.

## Contrato estático (CI normal)

`python -m unittest -v workers.tests.test_container_runtime`

Verifica Dockerfile multi-stage, usuario no-root, tini/entrypoint, arranque dual, propagación de señales, health path, AutoDeploy apagado, cadena de dependencias y exclusión de secretos/artefactos del contexto Docker. Estas pruebas no simulan ni declaran que el runtime productivo esté operativo.

## Integración contra un contenedor existente

Solo después de que un operador haya desplegado manualmente un contenedor de staging y confirmado que está en ejecución:

```bash
INMEMORI_CONTAINER_NAME=inmemori-staging \
INMEMORI_BASE_URL=http://127.0.0.1:3000 \
python -m unittest -v workers.tests.test_container_runtime.RunningDockerRuntimeIntegrationTests
```

El conjunto consulta `GET /api/health` desde el host, `/healthz` y `/readyz` dentro del contenedor, y comprueba que existan el entrypoint, Next.js, el supervisor y ambos workers. El test exige un estado saludable, incluidas las comprobaciones de Supabase y FFmpeg.

## Prueba destructiva y controlada de recuperación

El test de recuperación envía SIGKILL únicamente al proceso del worker de render seleccionado para comprobar que el supervisor lo reinicia y que el worker YouTube no se reinicia. Puede interrumpir un trabajo activo: **solo usar en un contenedor descartable/de staging sin trabajos en curso**, nunca en producción.

```bash
INMEMORI_CONTAINER_NAME=inmemori-staging \
INMEMORI_BASE_URL=http://127.0.0.1:3000 \
INMEMORI_ALLOW_WORKER_KILL=1 \
python -m unittest -v workers.tests.test_container_runtime.RunningDockerRuntimeIntegrationTests.test_render_worker_crash_is_detected_and_recovered_without_youtube_restart
```

El test no inicia ni para contenedores y no ejecuta builds. Los tests live quedan omitidos si no se proporcionan las variables de entorno. El presente trabajo no ejecutó ninguno de esos tests live.
