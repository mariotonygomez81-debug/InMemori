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

Ejecutar dos procesos worker independientes:
```bash
python workers/queue_worker.py
python workers/youtube_upload_worker.py
```

## Recuperación y privacidad
- La RPC recupera trabajos `processing` abandonados después de 20 minutos y limita intentos; los errores normales usan backoff exponencial.
- Los fallos de YouTube no borran el MP4 privado; el uploader conserva su política de reintentos y reconciliación.
- El propietario puede reintentar una subida agotada con `retry_youtube_upload`, sin volver a renderizar ni volver a subir el MP4 a Storage.
- No se genera URL pública ni se cambia privacidad de YouTube.
- Service role solo en los procesos privados.

## Estado honesto
Código y migraciones están versionados. No se aplicó SQL remoto, no se instalaron dependencias/FFmpeg, no se ejecutó render real ni se verificó Realtime o YouTube. La automatización requiere migraciones 001–006, secretos y ambos workers en ejecución. El botón de generación solo funciona cuando existe un pedido pago con un plan que incluye video.
