# Worker de renderizado de homenajes

## Flujo de extremo a extremo
1. El propietario solicita el video desde el editor. La RPC autenticada `enqueue_memorial_render` comprueba propiedad, borrador privado, al menos una fotografía y pedido pago cuyo plan incluye video (Homenaje o Legado). No permite crear jobs directamente desde el navegador.
2. El worker reclama un trabajo con `claim_next_render_job(p_max_attempts)`, usando `FOR UPDATE SKIP LOCKED`.
3. Descarga fotos privadas desde `memorial-uploads`, normaliza orientación/formato, sintetiza narración es-AR con Edge-TTS si hay texto y crea MP4 720p con FFmpeg y movimiento Ken Burns.
4. Sube el MP4 al bucket privado `memorial-videos`.
5. Solo después de confirmar Storage, actualiza `render_jobs`: `status=completed`, `progress=85`, `generated_video_storage_path` y `youtube_upload_status=pending`.
6. `youtube_upload_worker.py` reclama la cola y sube a YouTube con `privacyStatus=private`. La RPC transaccional de finalización registra ID/URL/fecha y lleva el progreso a 100.

## Progreso Realtime y editor
- La migración 001 incorpora `render_jobs` a `supabase_realtime`.
- `src/components/memorials/RenderMemorialPanel.tsx` consulta el trabajo más reciente y se suscribe a `postgres_changes` filtrando por `memorial_id`.
- El editor muestra progreso, etapa actual, estado de YouTube y errores; ofrece reintento de subida sin volver a renderizar.
- El cliente no escribe directamente en `render_jobs`: usa RPC con comprobación de propietario y elegibilidad de pedido.

## Migraciones
Aplicar manualmente y en orden en un proyecto Supabase de desarrollo:
1. `001_inmemori_elite_schema.sql`
2. `002_memorial_draft_insert_permissions.sql`
3. `003_memorial_edit_and_photo_storage.sql`
4. `004_youtube_private_uploads.sql`
5. `005_render_worker_queue.sql`
6. `006_render_enqueue_and_retry.sql`

No se aplican migraciones automáticamente desde la aplicación ni desde GitHub.

## Requisitos y arranque
- Python 3.11+, FFmpeg instalado en PATH.
- `pip install -r workers/requirements-render.txt`
- `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` como secretos de ambos procesos privados.
- `RENDER_CONCURRENCY=1`, `RENDER_POLL_SECONDS=5`, `RENDER_MAX_ATTEMPTS=5`.
- Edge-TTS requiere salida de red. No se agrega música con derechos.
- Para YouTube, configurar además los secretos OAuth detallados en [README_YOUTUBE.md](README_YOUTUBE.md).

## Contenedor web + workers
El repositorio incluye un Dockerfile multi-stage basado en Node 20 slim. La etapa final instala FFmpeg, Python 3, venv y Tini; instala las dependencias de ambos workers y conserva Next.js para el servidor web. `.dockerignore` excluye secretos, dependencias locales y artefactos de build.

El entrypoint `/app/start.sh` inicia en paralelo `npm run start` y `python -m workers.worker_supervisor`. Si cualquiera de los dos procesos críticos termina, detiene al otro y sale con código distinto de cero para que el host pueda reiniciar la instancia. Tini actúa como PID 1 y recibe las señales del contenedor.

El supervisor envía SIGTERM a ambos workers en paralelo y espera hasta `WORKER_GRACEFUL_STOP_SECONDS` (100 s por defecto). Cada worker deja de reclamar trabajos nuevos y termina el render/subida actual antes de salir; si vence el límite, el supervisor fuerza el cierre. Render está configurado con `maxShutdownDelaySeconds: 120` para dejar margen al drenaje.

## Arranque coordinado y health checks
Ejecutar desde la raíz del repositorio un único supervisor, que inicia ambos workers como procesos hijos independientes:
```bash
python -m workers.worker_supervisor
```
El supervisor:
- arranca render y YouTube; reinicia automáticamente un proceso que termina inesperadamente con backoff exponencial (2–60 s);
- propaga SIGTERM/SIGINT y termina los grupos de procesos hijos para no dejar FFmpeg huérfano;
- recibe heartbeats atómicos de ambos workers y publica `GET /healthz` y `GET /readyz` en `WORKER_HEALTH_HOST:WORKER_HEALTH_PORT` (por defecto puerto 8765);
- devuelve HTTP 200 cuando ambos procesos están vivos y sus heartbeats están dentro del umbral; devuelve 503 si un proceso falta, su heartbeat está vencido o hay una tormenta de reinicios (10 en 10 minutos);
- informa PID, uptime, antigüedad del heartbeat, estado, contador de reinicios y último código de salida/error. Los logs de los hijos se heredan y aparecen en la salida del supervisor.

Los límites de heartbeat por defecto son 45 minutos para render (FFmpeg puede consumir tiempo) y 15 minutos para YouTube. El directorio de heartbeat es temporal; si el contenedor se reinicia, ambos procesos y el supervisor vuelven a crearse desde cero.

En el contenedor combinado, `start.sh` es el proceso de coordinación y `worker_supervisor.py` es el supervisor de los dos procesos Python. Si el supervisor cae, el entrypoint termina el servidor web y finaliza con error; Render administra la instancia y puede reiniciarla tras la salida o fallos consecutivos de health check. Render no expone un campo `restartPolicy` en el Blueprint web; no se agregó una clave no soportada. El Blueprint deja auto-deploy apagado. No se creó ni desplegó servicio.

Para diagnóstico manual, cada worker también puede ejecutarse por separado desde la raíz con `python -m workers.queue_worker` o `python -m workers.youtube_upload_worker`; en operación normal se recomienda el supervisor único.

## Recuperación y privacidad
- La RPC recupera trabajos `processing` abandonados después de 20 minutos y limita intentos; los errores normales usan backoff exponencial.
- Los fallos de YouTube no borran el MP4 privado; el uploader conserva su política de reintentos y reconciliación.
- El propietario puede reintentar una subida agotada con `retry_youtube_upload`, sin volver a renderizar ni volver a subir el MP4 a Storage.
- No se genera URL pública ni se cambia privacidad de YouTube.
- Service role solo en los procesos privados.

## Estado honesto
Código y migraciones están versionados. No se aplicó SQL remoto, no se instalaron dependencias/FFmpeg localmente, no se construyó la imagen Docker, no se ejecutó render real ni se verificó Realtime o YouTube. La automatización requiere migraciones 001–006, secretos y ambos workers en ejecución. El botón de generación solo funciona cuando existe un pedido pago con un plan que incluye video.


## Verificación local sin Docker
Existe `workers/tests/test_entrypoint.sh`, un smoke test con procesos simulados que comprueba:
- SIGTERM al entrypoint: detiene web y supervisor, y termina con código 0.
- salida inesperada del proceso web: detiene el supervisor y conserva el código de error.
- salida inesperada del supervisor: detiene el proceso web y conserva el código de error.

Ejecutar desde la raíz: `bash workers/tests/test_entrypoint.sh`.

Este test valida únicamente la coordinación shell del entrypoint. No reemplaza el build Docker, el inicio de los workers Python reales, el health check HTTP, ni la prueba de reinicio de cada worker. La verificación local de este hito se ejecutó en un entorno sin Docker; el build y la prueba integral del contenedor siguen pendientes.


## Pruebas unitarias del supervisor
Suite aislada: `python -m unittest -v workers.tests.test_worker_supervisor`.

Cobertura:
- Reinicio independiente del worker `render` y `youtube`.
- Backoff exponencial con límite máximo.
- Watchdog de heartbeat vencido y programación de recuperación.
- Detección de tormenta de reinicios en el estado de salud.
- SIGTERM durante el arranque: evita iniciar el segundo worker y detiene el primero.

Los tests sustituyen `subprocess.Popen`, `os.killpg`, los procesos y los archivos de heartbeat; no importan los módulos de ejecución de los workers, no acceden a Supabase, Storage, Realtime ni YouTube y no requieren secretos.

**Ejecución registrada:** GitHub Actions run [#49955211524](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49955211524), Python 3.11.18, 5 tests, todos PASS. No incluye build Docker, pruebas HTTP ni ejecución real de FFmpeg/workers.


### Cobertura ampliada de health y apagado
La suite también verifica:
- `/healthz` y `/readyz`: HTTP 200 para snapshot saludable y HTTP 503 para estado degradado; rutas desconocidas responden 404.
- Expiración de reinicios fuera de `RESTART_STORM_WINDOW`.
- Escalada de `SIGTERM` a `SIGKILL` cuando el proceso excede el timeout de parada.
- Fallback de `Supervisor.shutdown()`: fuerza el cierre de ambos grupos de procesos si exceden el plazo global.

**Ejecución CI ampliada:** [GitHub Actions #49955589171](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49955589171), commit `f04ac9bb5850c0eda33c050ec453f73be00b997a`, Python 3.11.18, 10 tests, todos PASS (`Ran 10 tests in 1.019s — OK`). Los endpoints se prueban en un servidor HTTP local efímero; no se inicia ningún worker de producción.
