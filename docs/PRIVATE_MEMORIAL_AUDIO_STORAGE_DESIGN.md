# Diseño de carga privada de pistas musicales por homenaje

**Estado:** pasos A–D implementados/versionados en rama aislada; PR en borrador no fusionado. UI/API protegidas por un release latch de código cerrado y dos banderas runtime; no hay cargas operativas ni infraestructura remota modificada.  
**Fecha:** 2026-12-18  
**Etapa:** 3 — Wizard y worker asíncrono.

## Objetivo

Permitir que el titular de un homenaje pago incorpore una pista instrumental propia o licenciada, la seleccione para un trabajo de render y conserve la privacidad del archivo. La selección debe integrarse con las opciones por trabajo ya persistidas en `render_jobs.options`. El navegador nunca determina una ruta de Storage ni puede seleccionar un archivo de otro homenaje.

## Decisiones de arquitectura

1. **Bucket separado y privado:** crear `memorial-audio` con acceso privado, límites de tamaño y MIME permitidos. No reutilizar `memorial-uploads`, `memorial-public` ni `memorial-videos`; las pistas musicales no son fotografías ni contenido público.
2. **Backend como único escritor:** la carga, finalización, reemplazo y eliminación se realizan desde rutas autenticadas del servidor con `service_role`. No conceder INSERT/UPDATE/DELETE directos a `anon` ni `authenticated` sobre Storage ni sobre el catálogo de pistas. No emitir signed upload URLs al navegador.
3. **Autorización por titular y elegibilidad:** toda operación vuelve a comprobar sesión Auth, propiedad del memorial, memorial privado/editable, orden propia con pago aprobado y plan que incluye video (Homenaje o Legado). No confiar en `owner_id`, `order_id`, plan ni estado enviados por el cliente.
4. **Límites iniciales:** máximo 50 MiB por pista y una pista seleccionada activa por homenaje. Formatos admitidos: MP3, M4A/MP4 audio, AAC, WAV, OGG y FLAC. La extensión se deriva de un MIME allowlist; nunca del nombre original. Validar firma binaria real, tamaño declarado y tamaño leído, y SHA-256 del contenido. Rechazar MIME genérico, archivos vacíos, formatos desconocidos y discrepancias.
5. **Identidad y ruta inmutables:** generar UUID de intento en servidor y ruta opaca única bajo `<owner_uuid>/<memorial_uuid>/audio/<attempt_uuid>.<ext>`. No incluir nombre, email, título ni slug; no reutilizar ni sobrescribir rutas. Storage upload siempre `upsert:false`. El cliente recibe solo ID, metadatos permitidos y estado, nunca `storage_path`.
6. **Reserva durable antes de Storage:** RPC transaccional reserva una fila `memorial_audio_tracks` en estado `pending`, valida ownership/pago/plan, bloquea el memorial y limita la concurrencia a una carga/reemplazo activo. La reserva registra UUID de intento, hash/MIME/tamaño esperados, timestamps y ruta generada en servidor. El objeto no se considera disponible hasta que la RPC de finalización confirma el mismo ID, propietario, memorial, intento, ruta y estado.
7. **Fencing y respuestas ambiguas:** una ruta jamás se reutiliza. Una carga fallida o de resultado incierto se convierte en tombstone `deleting`; no se borra la fila ni se libera su ruta. La limpieza espera al menos 15 minutos desde la tombstone (el handler debe tener timeout máximo de 300 s), reclama leases mediante `FOR UPDATE SKIP LOCKED` y token DB, borra solo la ruta exacta registrada y confirma con RPC que compara ID + ruta + token. Ningún endpoint hace Storage DELETE inline. El tombstone conserva la ruta opaca y se vuelve a reconciliar periódicamente: una respuesta Storage tardía puede materializar el objeto después de una eliminación previa. Un único DELETE exitoso no demuestra ausencia permanente.
8. **Reemplazo y trabajos encolados:** reemplazar no sobrescribe el objeto anterior; crea una nueva identidad y solo cambia la pista seleccionada después de confirmar la nueva carga. Un track referenciado por un job pending/processing no se elimina ni se limpia. El snapshot del job referencia `music_track_id` (UUID) y no contiene ruta. Los jobs históricos sin ID mantienen su comportamiento actual `none/default_instrumental`.
9. **Contrato del render:** ampliar el esquema estricto de audio para aceptar `none`, `default_instrumental` o `memorial_track`. En este último caso se exige `music_track_id` UUID; la RPC valida que pertenezca al mismo memorial/titular, esté `ready` y tenga archivo confirmado. Persistir ID + opciones en la misma transacción del enqueue. No aceptar ruta, URL, bucket, MIME ni owner del cliente.
10. **Worker:** resuelve el UUID contra el catálogo con service role, revalida memorial/owner/estado, descarga exclusivamente desde el bucket privado y verifica tamaño/hash antes de pasar el archivo al pipeline FFmpeg. Nunca concatena valores de usuario en rutas locales ni URLs. Los temporales se guardan en directorio por job con permisos restrictivos y se eliminan al terminar; no se registra ruta privada ni contenido personal.
11. **Retención:** el titular puede retirar una pista; se deselecciona para futuros jobs, pero la fila tombstone se conserva. No eliminar el objeto mientras existan jobs activos que la referencien. Después, la limpieza usa leases y reconciliación. Los metadatos mínimos de tombstone se conservan para evitar que una carga tardía quede huérfana sin referencia. La política final de retención de tombstones debe ser explícita antes de producción; por defecto no purgar rutas de tombstone automáticamente.
12. **Errores y privacidad:** respuestas JSON genéricas, `Cache-Control: no-store`, sin devolver errores de Storage, rutas, hashes, tokens ni stack. No publicar audio en el perfil QR/PWA ni incluirlo en buckets públicos/offline. El audio solo se usa para render privado.
13. **Compatibilidad y despliegue:** migración candidata 042, versionada únicamente. No aplicar migraciones remotas, crear buckets remotos, configurar variables, subir pistas ni desplegar sin autorización específica. Render Auto-Deploy permanece OFF.

## Secuencia de implementación

A. Migración 042: catálogo/tombstones, constraints, RPCs de reserva/finalización/retiro/lease/completion, FK de referencia del job y políticas Storage cerradas.  
B. Helpers puros: MIME/extensión/firma binaria/límite/hash y contrato Zod estricto.  
C. API GET/POST/DELETE por memorial: sesión, ownership, pago/plan, body multipart limitado, reserva → upload privado → finalización; errores ambiguos conservan tombstone.  
D. UI: cargar, ver estado, seleccionar/reemplazar/retirar pista; no mostrar rutas ni URLs permanentes.  
E. Enqueue: snapshot atómico del track seleccionado y bloqueo de retiro mientras el job está activo.  
F. Worker: descarga privada por ID, validación SHA/MIME/tamaño, uso temporal y cleanup.  
G. Worker de limpieza/reconciliación con leases, backoff y tombstones durables.  
H. CI focalizado: MIME/header/tamaño, autorización/ownership, plan, UUID/path no reutilizable, carreras reserva-finalización-retiro, uploads ambiguos/tardíos, jobs activos, compatibilidad histórica y ausencia de rutas en payload/respuesta/logs.

## Criterios de aceptación

- Un usuario no puede cargar, listar, seleccionar ni retirar pistas de otro titular/memorial.
- Un memorial gratuito, público, ajeno o una orden no aprobada no puede usar el endpoint.
- No hay escrituras Storage directas desde navegador ni signed upload URLs.
- No se sobrescribe ni reutiliza una ruta; todo intento posee UUID nuevo.
- Un upload ambiguo nunca se elimina inmediatamente ni pierde su tombstone.
- Una pista no se elimina mientras un job activo la necesita.
- El job persiste el UUID de la pista, no una ruta manipulable.
- El worker vuelve a validar el archivo antes de procesarlo.
- Los tombstones siguen reconciliables ante respuestas tardías.
- Los jobs anteriores continúan funcionando sin cambios.
- CI estático/mocks no se presenta como validación real de PostgreSQL/Storage.

## Estado de implementación — paso A versionado (2026-12-18)

La migración candidata `042_private_memorial_audio_tracks.sql` y su suite focalizada quedaron versionadas en la rama aislada. CI #50338514105 SUCCESS ejecutó cinco pruebas estáticas de contrato. Incluye catálogo, RPCs service_role-only, bucket privado declarado, policies restrictivas, leases y tombstones reconciliables, FK/trigger de jobs. No fue aplicada y no creó el bucket remoto. La validación estática no sustituye runtime PostgreSQL/Storage.

## Próximo paso

Pasos B, C y D implementados y verificados por CI. La integración de enqueue por UUID está definida en la migración 042 y el endpoint de render; no está validada en runtime. Próximo trabajo: worker de render y worker de limpieza/reconciliación (F/G), con autorización independiente. Migración 042 no aplicada y bucket remoto no creado.

## Estado de implementación — paso B (2026-12-18)

Los helpers de `src/lib/memorial-audio-validation.ts` implementan la allowlist SQL, extensiones, firmas binarias, tamaño real 1–50 MiB y SHA-256. La suite `tests/memorial-audio-validation.test.ts` pasó 6/6 y TypeScript estricto pasó en CI #50340481992 sobre commit `5f6ff5e6c646d37d220eb87ab0282862e749e60d`. El contrato npm/lockfile #50340481994 también pasó. Los fixtures cubren cabeceras/contenedores, no decodificación completa. No hay API/UI/upload ni Storage habilitado; la migración 042 sigue sin aplicar. Próximo paso C requiere autorización separada.

## Estado de implementación — paso C (2026-12-18)

La API privada está versionada en src/app/api/memorials/[id]/audio/route.ts con GET/POST/DELETE. El POST limita multipart a 50 MiB + 256 KiB, valida bytes reales con Paso B, reserva primero por RPC, sube a memorial-audio con upsert:false y finaliza mediante RPC. Los fallos ambiguos conservan la reserva pending; el handler no borra Storage. DELETE delega en RPC y el SQL impide retirar pistas usadas por jobs activos. GET no expone rutas ni hashes. CSRF y no-store están aplicados.

CI #50346593848 SUCCESS: TypeScript estricto, validación audio 6/6 y contrato API 8/8. CI #50346593797 SUCCESS: contrato npm/lockfile. El PR #1 está en borrador, no fusionado. Validación estática únicamente: no se aplicó 042 ni se creó bucket remoto, no hubo uploads reales ni PostgreSQL/Storage runtime. Sin UI, workers ni deploy. Próximo paso D requiere autorización separada.

## Estado de implementación — paso D: UI y opciones por trabajo (2026-12-18)

La UI se integra en src/components/memorials/RenderMemorialPanel.tsx y se muestra en el wizard de creación. Permite listar metadatos ready, cargar una pista propia/licenciada, confirmar su retiro y visualizar la pista seleccionada. No muestra rutas, hashes, URLs de Storage ni nombres originales. La carga selecciona la nueva pista mediante finalize; no existe endpoint separado de selección. La UI bloquea cambios de pista mientras hay render activo.

El esquema estricto de opciones por trabajo acepta:
- none
- default_instrumental
- memorial_track con music_track_id UUID

El navegador envía solo el UUID. El endpoint existente /api/memorials/[id]/render valida el contrato y, cuando se solicita memorial_track, requiere el feature gate. La RPC de migración 042 vuelve a validar que la pista sea ready/selected, pertenezca al memorial y titular del trabajo, y persiste render_jobs.music_track_id de forma transaccional.

**Feature gate:** además debe abrirse el release latch MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED (actualmente false), y deben ser true simultáneamente INMEMORI_MEMORIAL_AUDIO_ENABLED e INMEMORI_MEMORIAL_AUDIO_STORAGE_READY. El latch permanece cerrado aunque las dos variables se configuren. Sin ambos valores:
- la UI no consulta el catálogo y no envía GET/POST/DELETE;
- la API de pistas devuelve 503;
- la API de render rechaza memorial_track;
- las opciones anteriores (sin música/instrumental de InMemori) mantienen su flujo actual.

No se configuraron estas banderas en Render. El release latch impide toda operación incluso si se configuraran. Solo se podrá cambiar en un commit autorizado después de aplicar/verificar migración 042, crear/verificar el bucket privado y contar con la reconciliación necesaria.

CI #50348050497 SUCCESS: TypeScript estricto, helpers 6/6, API 9/9, UI/opciones 4/4. CI #50348050507 y #50348050506 SUCCESS para npm/lockfile. CI #50348005442 y #50348005362 SUCCESS para render audio mix y suites focalizadas.

La validación es de código, tipos y contratos estáticos; no prueba PostgreSQL/Storage real, ni carga real ni worker. Migración 042 no aplicada, bucket no creado. Sin worker, Docker build, FFmpeg real ni deploy. Próximo paso según el diseño: workers de render y limpieza/reconciliación, con autorización separada.

## Bloqueo operativo final del paso D

El helper src/lib/memorial-audio-feature.ts mantiene MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED = false. Esta condición es obligatoria y no depende de las variables de entorno. Las variables INMEMORI_MEMORIAL_AUDIO_ENABLED y INMEMORI_MEMORIAL_AUDIO_STORAGE_READY son controles adicionales, no suficientes para activar la función. Mientras el latch siga cerrado:
- el wizard no consulta ni modifica el catálogo;
- GET/POST/DELETE de la API de audio devuelven 503;
- la API de render rechaza memorial_track;
- las opciones existentes sin pista propia siguen disponibles.

No abrir el latch sin autorización separada y sin verificar migración 042 aplicada, bucket privado creado/configurado y worker de limpieza/reconciliación listo. Ninguna de esas operaciones se realizó en el paso D.


## Estado de construcción — pasos F/G implementados en código (2026-12-18)

### Paso F — uso de pista privada durante el render
El worker resuelve render_jobs.music_track_id contra memorial_audio_tracks usando ID, titular, memorial, estado ready y selección vigente. Antes de FFmpeg vuelve a comprobar path UUID inmutable, MIME/extensión, tamaño real 1–50 MiB, firma binaria y SHA-256. Descarga exclusivamente del bucket privado memorial-audio, escribe a un archivo temporal 0600 y pasa esa ruta local al mezclador existente. El directorio temporal se destruye al finalizar el trabajo. No se registran rutas ni hashes privados.

El worker conserva compatibilidad de jobs históricos none y default_instrumental. Un latch independiente MEMORIAL_AUDIO_WORKER_RELEASED = false bloquea el uso de pistas privadas. El latch de aplicación MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED también sigue en false.

### Paso G — limpieza y reconciliación
El proceso de render inicia un scheduler de limpieza independiente con su propio cliente de base de datos y reconexión automática. Reclama lotes acotados mediante claim_memorial_audio_storage_cleanup, valida la forma de la ruta UUID y elimina únicamente el objeto reclamado. La finalización exige track_id, ruta y token de lease. Los errores de Storage/completion liberan con códigos controlados y backoff; si la respuesta se pierde, la expiración del lease o el siguiente ciclo recuperan el trabajo. Los tombstones y el journal no se eliminan. Un DELETE confirmado se vuelve a comprobar cada 15 minutos para cubrir materializaciones tardías.

Las reservas pending se convierten en tombstones después de 15 minutos de gracia y se reclaman inmediatamente. Los retiros explícitos esperan 15 minutos antes del primer DELETE. Ningún track se reclama mientras exista un render pending o processing que lo referencie.

### Correcciones SQL
La migración 042 ahora tiene delimitadores PL/pgSQL válidos. El enqueue bloquea memorial → pista → trabajo, coherente con finalize/delete. Se validan tipos JSON no nulos y el claim usa la constraint nombrada para evitar la ambigüedad de la variable de salida track_id.

### Validación
CI PostgreSQL 16 desechable aplicó 001–016 y 041–042. Se ejecutaron 6 pruebas SQL, 12 pruebas de audio privado y 19 pruebas del worker de render. CI #50351952862 SUCCESS; contrato SQL #50351952877 SUCCESS. Los contratos npm/lockfile/Dockerfile y generación de lockfile también quedaron verdes (#50351952907 y #50351952874).

### Límites
Código versionado y CI verde no significan infraestructura habilitada. No se aplicó ninguna migración remota, no se creó bucket remoto, no hubo cargas reales, Storage remoto, workers operativos, Docker build, FFmpeg real ni deploy. La suite PostgreSQL ejecutó SQL real en una base efímera, pero las operaciones Storage se simularon. No se aplicó la cadena completa 001–042; se aplicó el subconjunto de prerequisitos directos 001–016, 041 y 042.

La cola general de render conserva el mecanismo heredado de recuperación de trabajos processing por antigüedad de updated_at (20 minutos), sin token de fencing por ejecución. Este cambio no altera ese contrato.

