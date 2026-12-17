# Worker de renderizado de homenajes

## Flujo
1. Reclama un trabajo pendiente mediante la función SQL claim_next_render_job (claim atómico con FOR UPDATE SKIP LOCKED).
2. Descarga fotos privadas desde memorial-uploads, genera narración es-AR con Edge-TTS cuando existe texto y crea un MP4 720p con FFmpeg y movimiento Ken Burns.
3. Sube el MP4 al bucket privado memorial-videos.
4. Solo después de confirmar Storage, actualiza render_jobs: status=completed, progress=85, generated_video_storage_path y youtube_upload_status=pending.
5. youtube_upload_worker.py reclama esa cola y sube con privacyStatus=private.

Los cambios en render_jobs se publican por Supabase Realtime: la migración 001 ya agrega la tabla a supabase_realtime. El cliente se suscribe a postgres_changes con filtro id=eq.<job_id>.

## Requisitos
- Python 3.11+, FFmpeg instalado en PATH.
- pip install -r workers/requirements-render.txt
- NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY como secretos.
- RENDER_CONCURRENCY=1, RENDER_POLL_SECONDS=5, RENDER_MAX_ATTEMPTS=5.
- Edge-TTS requiere salida de red. No se agrega música con derechos.

## Arranque
Ejecutar dos procesos worker independientes:
python workers/queue_worker.py
python workers/youtube_upload_worker.py

## Recuperación y privacidad
- Recupera trabajos processing abandonados tras 20 minutos.
- Reintenta errores de render hasta el máximo; los persistentes quedan failed.
- Los fallos de YouTube no borran el MP4 privado; el uploader conserva su política de reintentos.
- No genera URL pública ni cambia privacidad de YouTube.
- Service role solo en los procesos privados.

## Estado honesto
Código y migración versionados; no se aplicó SQL remoto, no se instalaron dependencias/FFmpeg, no se ejecutó render real ni se verificó Realtime o YouTube. La automatización requiere migraciones 004 y 005, secretos y ambos workers en ejecución.
