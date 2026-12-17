# InMemori — Workers de render y YouTube

## Arquitectura
- `workers/queue_worker.py` reclama trabajos mediante el RPC atómico `claim_next_render_job`.
- La reclamación SQL utiliza `FOR UPDATE SKIP LOCKED`, respeta `render_next_attempt_at`, recupera trabajos `processing` abandonados tras 20 minutos y limita los intentos.
- El worker genera el MP4, lo guarda primero en el bucket privado `memorial-videos` usando una ruta determinista `{memorial_id}/{job_id}.mp4` y `upsert=true`, y después deja `youtube_upload_status=pending`.
- El worker YouTube reclama mediante `claim_next_youtube_upload(p_max_attempts)` y carga MP4 de forma resumible con `privacyStatus=private`. Los tokens OAuth se configuran solo como secretos de entorno, nunca en tablas ni en Git.
- El título conserva íntegro el marcador `InMemori-{job_id}` dentro del límite de 100 caracteres; se utiliza para reconciliar una subida aceptada cuyo ID no llegó a persistirse.
- Una coincidencia existente solo se reutiliza si YouTube confirma `privacyStatus=private`. Si aparece pública/no listada o sin confirmación privada, el worker falla para revisión; nunca cambia la privacidad automáticamente.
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
python -m unittest -v workers.tests.test_youtube_upload_worker
python -m unittest -v workers.tests.test_queue_worker
python -m unittest -v workers.tests.test_worker_supervisor
```

La suite `test_youtube_upload_worker.py` usa dobles de YouTube API, MediaFileUpload, Google OAuth, Supabase RPC y Storage; no accede a servicios externos ni requiere secretos. OAuth se renueva al iniciar cada trabajo. `invalid_grant`, `invalid_client`, autorización revocada y scopes insuficientes son terminales y requieren reconectar el canal; fallos temporales del endpoint OAuth son reintentables. No se registran tokens. La clasificación API reintenta 401 (para renovar el access token en el siguiente intento), 408/425/429, 5xx y cuota/rate limit (403 con reason de cuota); permisos insuficientes, requests inválidos y recursos inexistentes son terminales. Todos los reintentos respetan el límite de intentos y el backoff durable. La carga resumible solicita hasta 3 reintentos internos por chunk a Google API para cortes de red/429/5xx dentro de la misma sesión; tras una caída del proceso, el job se reclama nuevamente y se reconcilia por marcador antes de iniciar otra carga. La suite `test_queue_worker.py` usa dobles de Supabase, RPC, Storage y TTS; no accede a servicios externos ni requiere secretos. Comprueba:
- Delegación de reclamación al RPC y exclusión mutua simulada entre reclamantes concurrentes.
- Progreso monotónico ante eventos fuera de orden y rechazo de valores fuera de rango.
- Reencolado con backoff, conservación del progreso y transición terminal al agotar intentos.
- Persistencia del MP4 privado antes de marcar la subida YouTube como pendiente.
- Ruta de almacenamiento determinista y opción `upsert=true` ante una repetición del trabajo.
- Contratos SQL estáticos de recuperación, límite de intentos, `SKIP LOCKED` y función de progreso.

La suite YouTube comprueba `private` en la petición y respuesta, carga resumible/chunking, marcador idempotente íntegro, reutilización sin duplicados, rechazo de coincidencias no privadas sin mutarlas, backoff, error terminal, reconciliación tras pérdida de respuesta, finalización de estado y contrato de migraciones 004/008.

CI YouTube + cola + supervisor: run [#49957779004](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49957779004), validación ampliada a 43 pruebas (19 YouTube + 9 cola + 15 supervisor); confirmar estado final del job antes de considerar el hito verificado. La última ejecución consolidada anterior fue [#49957182965](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49957182965), 35 tests PASS.

Las pruebas de supervisor se documentan en [Hito 014 del Historial Maestro](../docs/HISTORIAL_MAESTRO_INMEMORI.md).

## Límites de verificación
Las pruebas son simulaciones de la capa Python y verificaciones estáticas del contrato SQL. No ejecutan PostgreSQL ni demuestran concurrencia transaccional real. Las migraciones 007 y 008 están versionadas, pero no aplicadas. No se han ejecutado renderizados reales, FFmpeg, Storage remoto, Realtime ni YouTube.

Docker Engine no está disponible en el entorno de trabajo: Docker build, arranque y pruebas reales de contenedor permanecen pendientes. No desplegar Render ni aplicar migraciones sin autorización expresa.
