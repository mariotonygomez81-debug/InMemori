# InMemori — Workers de render y YouTube

## Arquitectura
- `workers/queue_worker.py` reclama trabajos mediante el RPC atómico `claim_next_render_job`.
- La reclamación SQL utiliza `FOR UPDATE SKIP LOCKED`, respeta `render_next_attempt_at`, recupera trabajos `processing` abandonados tras 20 minutos y limita los intentos. Cada claim emite un UUID nuevo `render_claim_token`; la propiedad vigente requiere estado `processing` y coincidencia exacta del token.
- El worker genera el MP4 y lo guarda primero en el bucket privado `memorial-videos` usando una ruta exclusiva por ejecución `{memorial_id}/{job_id}/{render_claim_token}.mp4` y `upsert=false`. Solo la RPC fenced `complete_render_job` puede asociar esa ruta al job y dejar `youtube_upload_status=pending`.
- El worker YouTube reclama mediante `claim_next_youtube_upload(p_max_attempts)` y carga MP4 de forma resumible con `privacyStatus=private`. Los tokens OAuth se configuran solo como secretos de entorno, nunca en tablas ni en Git.
- El título conserva íntegro el marcador `InMemori-{job_id}` dentro del límite de 100 caracteres; se utiliza para reconciliar una subida aceptada cuyo ID no llegó a persistirse.
- Una coincidencia existente solo se reutiliza si YouTube confirma `privacyStatus=private`. Si aparece pública/no listada o sin confirmación privada, el worker falla para revisión; nunca cambia la privacidad automáticamente.
- La concurrencia del worker de render debe permanecer en 1.
- Si `RENDER_MUSIC_PATH` está configurada, el worker mezcla la pista instrumental en bucle con la narración y aplica sidechain ducking para bajar la música mientras habla la voz. La música se limita a 18% de ganancia y el MP4 termina con el slideshow (`-shortest`). Si solo hay música, se mezcla a 18%; si no hay pista configurada, se conserva el comportamiento previo. Solo se aceptan archivos locales absolutos `.mp3`, `.m4a`, `.aac`, `.wav`, `.ogg` o `.flac` de hasta 50 MiB; URLs remotas se rechazan. El propietario debe aportar una pista propia o con licencia adecuada; no se incorpora audio de terceros automáticamente.

## Progreso y reintentos
- La migración 043 reemplaza la RPC de progreso por `advance_render_progress(job_id, claim_token, progress, step)`; un token antiguo no puede actualizar un trabajo recuperado.
- `complete_render_job` y `fail_render_job` también requieren el token vigente. Backoff y techo de intentos se calculan atómicamente en SQL.
- El token se conserva como último token en estados `pending/failed/completed` y se rota al reclamar un nuevo intento. Un trigger bloquea las escrituras directas de ejecución incluso después de que el estado haya salido de `processing`; solo admite claims, escrituras fenced, reencolado legítimo de fallo y finalización privada de YouTube.
- El progreso sigue siendo monotónico; un evento atrasado no reduce el progreso ni sobrescribe el paso más avanzado.

## Variables principales
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RENDER_PHOTO_BUCKET` (por defecto `memorial-uploads`)
- `YOUTUBE_VIDEO_BUCKET` (por defecto `memorial-videos`)
- `RENDER_POLL_SECONDS` (por defecto 5)
- `RENDER_MAX_ATTEMPTS` (por defecto 5)
- `RENDER_CONCURRENCY` (debe ser 1)
- `RENDER_VOICE` (por defecto `es-AR-ElenaNeural`)
- `RENDER_MUSIC_PATH` (opcional: ruta absoluta a una pista instrumental local propia/licenciada; se valida existencia, formato y tamaño máximo de 50 MiB)

## Integración SQL real en PostgreSQL efímero

El workflow de GitHub Actions levanta un servicio PostgreSQL 16 desechable, crea un baseline mínimo de compatibilidad para `auth.users`, `auth.uid()`, Storage y la publicación Realtime, y aplica las migraciones reales `001` a `022` más `043` con `psql -v ON_ERROR_STOP=1`. Luego `workers/tests/test_postgres_full_schema_rls.py` y `workers/tests/test_postgres_queue_integration.py` comprueban:
- RLS entre dos propietarios: cada uno ve sus memoriales privados y los memoriales públicos publicados, pero no los borradores privados del otro; `anon` solo ve memoriales públicos publicados.
- Permisos de borradores: inserción solo como borrador privado, columnas de actualización restringidas y rechazo de escrituras cruzadas.
- Storage: `memorial-uploads` privado y limitado a rutas `{user_id}/{memorial_id}/...`; `memorial-videos` privado sin políticas de lectura cliente; `service_role` puede operar por bypass RLS.
- Límite transaccional de tres fotos por memorial y propietario.
- Privilegios efectivos: ejecución para `service_role` y denegación para `anon`/`authenticated`.
- Exclusión mutua real entre dos transacciones concurrentes que mantienen locks abiertos; la segunda reclamación omite la fila bloqueada mediante `FOR UPDATE SKIP LOCKED`.
- Filtros de fecha de reintento, recuperación de jobs abandonados, tope de intentos y conservación del progreso de render.
- Progreso monotónico y rechazo de llamadas inválidas/no activas.
- Recuperación con token nuevo, rechazo de progreso/fallo/completion del token anterior y rechazo de UPDATE directo heredado incluso cuando el job vuelve a `pending`.
- Completion y fallo conservan el último token como barrera; reencolado legítimo de `failed` y finalización privada de YouTube siguen permitidos.
- Las pruebas PostgreSQL verifican SQL y triggers reales; Storage continúa simulado. Un upload tardío puede dejar un objeto huérfano en `memorial-videos`; el inventario read-only actual no incluye ese bucket y no se borra automáticamente.
- Finalización de YouTube que persiste ID/URL/privacidad privada tanto en `render_jobs` como en `memorials`.
- Límite de intentos YouTube también para procesos interrumpidos, con transición terminal a `error`.

El baseline `workers/tests/sql/postgres_queue_baseline.sql` crea únicamente las primitivas mínimas de Auth/Storage y roles que requiere la cadena completa. No es un dump de producción ni se conecta a Supabase. Toda la base se destruye al terminar el job de CI.

## Pruebas aisladas
Ejecutar:
```bash
python -m unittest -v workers.tests.test_youtube_upload_worker
python -m unittest -v workers.tests.test_queue_worker
python -m unittest -v workers.tests.test_worker_supervisor
python -m unittest -v workers.tests.test_preview_cleanup
```

La suite `test_youtube_upload_worker.py` usa dobles de YouTube API, MediaFileUpload, Google OAuth, Supabase RPC y Storage; no accede a servicios externos ni requiere secretos. OAuth se renueva al iniciar cada trabajo. `invalid_grant`, `invalid_client`, autorización revocada y scopes insuficientes son terminales y requieren reconectar el canal; fallos temporales del endpoint OAuth son reintentables. No se registran tokens. La clasificación API reintenta 401 (para renovar el access token en el siguiente intento), 408/425/429, 5xx y cuota/rate limit (403 con reason de cuota); permisos insuficientes, requests inválidos y recursos inexistentes son terminales. Todos los reintentos respetan el límite de intentos y el backoff durable. La carga resumible solicita hasta 3 reintentos internos por chunk a Google API para cortes de red/429/5xx dentro de la misma sesión; tras una caída del proceso, el job se reclama nuevamente y se reconcilia por marcador antes de iniciar otra carga. La suite `test_queue_worker.py` usa dobles de Supabase, RPC, Storage y TTS; no accede a servicios externos ni requiere secretos. Comprueba:
- Delegación de reclamación al RPC y exclusión mutua simulada entre reclamantes concurrentes.
- Progreso monotónico ante eventos fuera de orden y rechazo de valores fuera de rango.
- Reencolado con backoff, conservación del progreso y transición terminal al agotar intentos.
- Persistencia del MP4 privado antes de marcar la subida YouTube como pendiente.
- Mezcla opcional de pista instrumental local con voz, ducking de música, loop y límite de duración; validación de ruta local y formatos permitidos.
- Ruta de almacenamiento determinista y opción `upsert=true` ante una repetición del trabajo.
- Contratos SQL estáticos de recuperación, límite de intentos, `SKIP LOCKED` y función de progreso.

La suite test_preview_cleanup comprueba que los objetos temporales se eliminen antes de borrar filas y que un fallo de Storage conserve el borrador para reintentar. La suite YouTube comprueba `private` en la petición y respuesta, carga resumible/chunking, marcador idempotente íntegro, reutilización sin duplicados, rechazo de coincidencias no privadas sin mutarlas, backoff, error terminal, reconciliación tras pérdida de respuesta, finalización de estado y contrato de migraciones 004/008.

CI de esquema completo y workers: PostgreSQL 16, migraciones 001–009; suite final en run [#49961975751](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49961975751), SUCCESS. 12 pruebas RLS/Storage/preview + 7 de cola/transacciones + 47 Python (19 YouTube + 9 cola + 15 supervisor + 4 limpieza). Total: **66 pruebas** en esta suite. La limpieza también reintenta residuos de fotos temporales de borradores ya reclamados, sin borrar los memoriales ni sus relaciones.

Las pruebas de supervisor se documentan en [Hito 014 del Historial Maestro](../docs/HISTORIAL_MAESTRO_INMEMORI.md).

## Límites de verificación
Las pruebas Python de workers siguen siendo simulaciones salvo la limpieza que usa fakes. Las suites PostgreSQL ejecutan las migraciones 001–009 y verifican RLS, grants, límites, locks, claim anónimo, token hash y transacciones sobre un baseline mínimo de compatibilidad. No equivalen a una instancia Supabase completa: no incluyen Auth GoTrue, Storage API, Realtime server ni todas las extensiones/políticas administradas. Las migraciones siguen sin aplicarse en ningún proyecto Supabase. No se han ejecutado renderizados reales, FFmpeg, Storage remoto, Realtime ni YouTube.

Docker Engine no está disponible en el entorno de trabajo: Docker build, arranque y pruebas reales de contenedor permanecen pendientes. No desplegar Render ni aplicar migraciones sin autorización expresa.


## Vista previa gratuita anónima
El flujo de borradores temporales, bucket privado, token HttpOnly, claim autenticado y limpieza por worker está documentado en [`docs/GUIA_VISTA_PREVIA_GRATUITA.md`](../docs/GUIA_VISTA_PREVIA_GRATUITA.md). La limpieza corre cada `PREVIEW_CLEANUP_INTERVAL_SECONDS` (predeterminado 3600) desde el worker de render. La migración 009 no se ha aplicado en Supabase remoto.


### Opciones de audio por trabajo
- El wizard permite elegir voz argentina Elena o Tomás, activar/desactivar narración y la pista instrumental local autorizada.
- API Zod y RPC PostgreSQL validan enums/booleanos; el navegador nunca envía rutas ni URLs.
- La migración 041 persiste opciones en render_jobs.options dentro de la transacción de enqueue. El worker vuelve a validar y mantiene el snapshot en reintentos.


## Etapa 3 — pistas privadas por homenaje (pasos F/G)

- El job referencia la pista mediante render_jobs.music_track_id; el worker consulta la fila exacta por titular/memorial/ID, estado ready y is_selected. No acepta paths enviados por el cliente ni por el JSON de opciones.
- Antes de mezclar, el worker valida la ruta UUID de catálogo, MIME/extensión, tamaño 1–50 MiB, firma binaria y SHA-256. Descarga solo desde memorial-audio privado y guarda en un temporal 0600.
- MEMORIAL_AUDIO_WORKER_RELEASED permanece false. El feature latch de aplicación también permanece false; el código no habilita el flujo operativo.
- La limpieza/reconciliación corre en un scheduler independiente con cliente propio. Usa claim_memorial_audio_storage_cleanup, DELETE idempotente, completion con lease token y backoff. No purga tombstones; los DELETE confirmados se repiten cada 15 minutos.
- Validación PostgreSQL desechable: migraciones 001–016 + 041–042; 6 pruebas SQL, 12 pruebas privadas y 19 pruebas de worker. CI #50351952862 SUCCESS.
- Sin Storage real, cargas, FFmpeg real, Docker build, migración remota ni deploy.
- La cola general de render sigue recuperando trabajos abandonados por updated_at a los 20 minutos, sin fencing token por ejecución; no se modificó en F/G.

Pruebas focalizadas:
    python -m unittest -v workers.tests.test_private_memorial_audio
    python -m unittest -v workers.tests.test_postgres_memorial_audio_integration
    python -m unittest -v workers.tests.test_queue_worker


## Inventario read-only de MP4 privados

`workers/memorial_video_inventory.py` ofrece una función manual para listar MP4 en `memorial-videos` y cruzarlos con `render_jobs.generated_video_storage_path`. Pagina y compara dos recorridos completos de SQL y Storage; si cambia cualquiera, falla cerrado sin candidatos. Los intentos `processing` con token coincidente se protegen como activos. Los objetos no referenciados se clasifican para revisión manual, nunca como borrables.

La función solo usa SELECT y Storage list. No se integra al scheduler y no realiza download, signed URL, upload, update, RPC, remove ni delete. Requiere que la migración 043 esté aplicada para leer el token de claim; si no existe la columna, falla cerrado. La doble lectura no prueba que un upload tardío haya terminado. Ejecutar las pruebas aisladas con:

```bash
python -m unittest -v workers.tests.test_memorial_video_inventory
```

Las pruebas usan dobles; no inspeccionan el bucket ni la base remota.
