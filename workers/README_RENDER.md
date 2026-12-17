# InMemori — Workers de render y YouTube

## Arquitectura
- `workers/queue_worker.py` reclama trabajos mediante el RPC atómico `claim_next_render_job`.
- La reclamación SQL utiliza `FOR UPDATE SKIP LOCKED`, respeta `render_next_attempt_at`, recupera trabajos `processing` abandonados tras 20 minutos y limita los intentos.
- El worker genera el MP4, lo guarda primero en el bucket privado `memorial-videos` usando una ruta determinista `{memorial_id}/{job_id}.mp4` y `upsert=true`, y después deja `youtube_upload_status=pending`.
- El worker YouTube es responsable de la subida privada posterior. Los tokens OAuth se configuran solo como secretos de entorno, nunca en tablas ni en Git.
- La concurrencia del worker de render debe permanecer en 1.

## Progreso y reintentos
- El progreso se persiste mediante `advance_render_progress`, función SQL de la migración 007.
- La función actualiza el máximo entre el progreso almacenado y el solicitado bajo una única operación de fila; un evento atrasado no reduce el progreso ni sobrescribe el paso más avanzado.
- Los fallos de render conservan el progreso alcanzado y programan reintentos exponenciales; al alcanzar `RENDER_MAX_ATTEMPTS`, el job pasa a `failed`.
- La migración 007 reemplaza además `claim_next_render_job` para conservar el máximo de progreso entre intentos.

## Variables principales
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RENDER_PHOTO_BUCKET` (por defecto `memorial-uploads`)
- `YOUTUBE_VIDEO_BUCKET` (por defecto `memorial-videos`)
- `RENDER_POLL_SECONDS` (por defecto 5)
- `RENDER_MAX_ATTEMPTS` (por defecto 5)
- `RENDER_CONCURRENCY` (debe ser 1)
- `RENDER_VOICE` (por defecto `es-AR-ElenaNeural`)

## Pruebas aisladas
Ejecutar:
```bash
python -m unittest -v workers.tests.test_queue_worker
python -m unittest -v workers.tests.test_worker_supervisor
```

La suite `test_queue_worker.py` usa dobles de Supabase, RPC, Storage y TTS; no accede a servicios externos ni requiere secretos. Comprueba:
- Delegación de reclamación al RPC y exclusión mutua simulada entre reclamantes concurrentes.
- Progreso monotónico ante eventos fuera de orden y rechazo de valores fuera de rango.
- Reencolado con backoff, conservación del progreso y transición terminal al agotar intentos.
- Persistencia del MP4 privado antes de marcar la subida YouTube como pendiente.
- Ruta de almacenamiento determinista y opción `upsert=true` ante una repetición del trabajo.
- Contratos SQL estáticos de recuperación, límite de intentos, `SKIP LOCKED` y función de progreso.

CI específica de cola: [#49956626613](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49956626613), 9 tests PASS. Ejecución consolidada de cola + supervisor: [#49956776789](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49956776789), 24 tests PASS (`Ran 24 tests in 1.258s — OK`) con Python 3.11.18.

Las pruebas de supervisor se documentan en [Hito 014 del Historial Maestro](../docs/HISTORIAL_MAESTRO_INMEMORI.md).

## Límites de verificación
Las pruebas son simulaciones de la capa Python y verificaciones estáticas del contrato SQL. No ejecutan PostgreSQL ni demuestran concurrencia transaccional real. La migración 007 está versionada, pero no aplicada. No se han ejecutado renderizados reales, FFmpeg, Storage remoto, Realtime ni YouTube.

Docker Engine no está disponible en el entorno de trabajo: Docker build, arranque y pruebas reales de contenedor permanecen pendientes. No desplegar Render ni aplicar migraciones sin autorización expresa.
