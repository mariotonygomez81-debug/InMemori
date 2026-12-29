# Worker de subida a YouTube

## Configuración vigente para QR

Los videos nuevos se suben como **no listados** (`unlisted`) con la cuenta autorizada por OAuth. Cualquiera que tenga el enlace del QR puede reproducirlos. Los videos privados anteriores mantienen su privacidad y requieren revisión manual si se desea migrarlos. Los planes sin video conservan el QR al memorial. La cuenta prevista para la operación es soporte.inmemori@gmail.com; la identidad del canal debe comprobarse al autorizar OAuth.

Las secciones históricas siguientes describen la configuración anterior cuando mencionan subidas privadas.


## Contrato con el renderizador
1. Renderizar el MP4 fuera del ciclo HTTP.
2. Subir el MP4 al bucket **privado** `memorial-videos` en Supabase Storage.
3. Actualizar el registro `render_jobs` con `generated_video_storage_path=<ruta>` y `youtube_upload_status='pending'`.
4. El worker reclama la fila mediante `claim_next_youtube_upload()`, descarga el MP4 con service role y lo sube a YouTube como `privacyStatus=unlisted`.
5. El worker guarda ID, URL, fecha y estado en `render_jobs` y `memorials`.

El bucket es privado y no se genera URL pública. Si YouTube falla, el MP4 permanece en Storage y el trabajo pasa a reintento exponencial; tras el máximo de intentos queda en `error` para intervención/reintento controlado.

## OAuth 2.0
Crear credenciales OAuth de tipo **Desktop app** en Google Cloud Console y habilitar YouTube Data API v3. El consentimiento solicita los alcances `youtube.upload` y `youtube.readonly`: el primero permite subir y el segundo reconciliar una subida previa buscando el marcador único del trabajo. Autorizar la cuenta propietaria del canal en una estación confiable:

```bash
YOUTUBE_CLIENT_ID='...' YOUTUBE_CLIENT_SECRET='...' python workers/youtube_oauth_setup.py
```

El script abre el consentimiento Google y muestra una única vez el refresh token. Guardarlo como secreto de entorno `YOUTUBE_REFRESH_TOKEN` en el servicio worker. Configurar también `YOUTUBE_CLIENT_ID` y `YOUTUBE_CLIENT_SECRET` como secretos. No almacenar tokens en GitHub, Supabase, logs ni variables `NEXT_PUBLIC_*`.

## Variables del worker
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (secreto, solo worker)
- `YOUTUBE_CLIENT_ID` (secreto)
- `YOUTUBE_CLIENT_SECRET` (secreto)
- `YOUTUBE_REFRESH_TOKEN` (secreto)
- `YOUTUBE_VIDEO_BUCKET=memorial-videos` (opcional)
- `YOUTUBE_MAX_ATTEMPTS=10` (opcional)
- `YOUTUBE_POLL_SECONDS=10` (opcional)

Instalar las dependencias compartidas con `pip install -r workers/requirements-render.txt` y arrancar ambos procesos mediante `python -m workers.worker_supervisor` desde la raíz. Para diagnóstico aislado puede ejecutarse `python -m workers.youtube_upload_worker`.

## Idempotencia y privacidad
Cada video lleva un marcador único basado en el UUID de `render_jobs`. Antes de una nueva inserción, el worker busca ese marcador en el canal autorizado y reutiliza el ID encontrado. La API de subida especifica siempre privacidad `private`. Si el reconciliador encuentra el mismo marcador con privacidad distinta de `private`, rechaza el trabajo para revisión manual; nunca llama a `videos.update` ni cambia la privacidad. No hay fallback público/no listado.

La subida de YouTube no equivale a que cualquier visitante de la página del homenaje pueda ver el video: un video privado solo es visible al propietario del canal y a las cuentas que este autorice.

## Límites conocidos
- Las migraciones 004–008 deben estar aplicadas en el entorno autorizado antes de arrancar los workers; 008 fija el máximo de intentos. No aplicar desde el contenedor ni inferir que CI las aplicó en Supabase.
- El productor de render está implementado en `workers/queue_worker.py`; el supervisor `python -m workers.worker_supervisor` inicia este worker junto con el uploader, reinicia procesos caídos y expone health checks. Consultar `workers/README_RENDER.md` para el arranque coordinado.
- YouTube Data API aplica cuotas. Los errores transitorios se reintentan; errores persistentes requieren corregir OAuth/cuota y reencolar el trabajo.


## Operación administrativa de subidas

El Centro de Administración incorpora la pestaña **Videos YouTube**:
- `GET /api/admin/videos` consulta hasta 100 trabajos con MP4 privado y proyecta estado, intentos, error saneado, homenaje y URL únicamente después de confirmar `uploaded`. Nunca devuelve la ruta interna de Storage.
- `POST /api/admin/videos` recibe `jobId` y llama a `admin_retry_youtube_upload`. La migración 046 agrega la autorización por grant administrativo vigente y la auditoría append-only del reintento.
- El reintento conserva el MP4, la ruta y cualquier `youtube_video_id` ya persistido. El worker existente finaliza ese ID sin insertar otro video; si falta el ID, busca el marcador único del trabajo antes de subir. El endpoint no llama a YouTube ni modifica credenciales.
- Un error OAuth terminal requiere corregir/reautorizar el canal en el entorno seguro antes de que el reintento pueda prosperar. El panel no muestra ni modifica secretos.

## Integración con el renderizador
El worker productor ya está implementado en workers/queue_worker.py. Consume render_jobs pendientes, genera el MP4, lo guarda primero en memorial-videos privado y marca youtube_upload_status=pending únicamente tras confirmación de Storage. Ver workers/README_RENDER.md y migración 005 para el claim atómico y el cierre de progreso al completar YouTube.

## Reproducción alternativa para el titular

Cuando existe un MP4 privado, la página pública mantiene el aviso de que YouTube `private` no es reproducible por visitantes. El titular autenticado puede solicitar `GET /api/memorials/by-slug/:slug/private-video`; el endpoint vuelve a comprobar sesión, ownership, publicación, pago aprobado, plan con video y job completado, valida que la ruta pertenezca al memorial/job y emite una URL firmada de `memorial-videos` con TTL de 60 segundos. La ruta interna nunca se devuelve.

El enlace se solicita únicamente al pulsar reproducir, viaja en una respuesta `private, no-store`, no se inserta en SSR/metadatos ni se guarda en PWA, Service Worker o almacenamiento local. El MP4 no se descarga ni se guarda offline. Esta ruta está implementada en código; no se generaron URLs firmadas ni se llamó Storage durante su desarrollo/validación.



## Hito 200 — lease y fencing de intentos (migración 074)

La cola de YouTube utiliza un token UUID nuevo por claim y un lease de 15 minutos en `youtube_upload_lease_expires_at`, separado de `updated_at`. El worker renueva el lease antes de descargar el MP4, después de cada chunk reanudable y antes de cerrar. La recuperación de un lease vencido rota el token. Las RPC de renovación, finalización y fallo validan token y lease; el worker obsoleto no puede escribir el resultado ni el error. Los fallos de token obsoleto se ignoran sin mutación y no detienen el ciclo de polling.

La migración 074 protege también el estado mediante un trigger, elimina la firma antigua de `complete_youtube_upload` sin token y mantiene las RPC limitadas a `service_role`. El reintento administrativo conserva el MP4/ID existente y requiere grant `admin` activo de alcance `operations` o `global`. Se conserva la privacidad `private`, el marcador idempotente y la reconciliación antes de crear otro video.

**Despliegue coordinado requerido:** detener/drenar el worker antiguo, aplicar 074 en el entorno autorizado y luego iniciar la nueva versión. CI valida únicamente PostgreSQL desechable; este hito no aplicó migraciones remotas, no inició workers ni contactó YouTube.
