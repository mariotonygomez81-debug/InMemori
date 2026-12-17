# Vista previa gratuita sin registro

## Alcance implementado

La landing ofrece un formulario para crear un homenaje temporal de Persona o Mascota sin iniciar sesión ni introducir datos de pago. El visitante ingresa nombre, fechas, epitafio e historia y puede cargar hasta tres fotografías.

- Cada archivo debe ser JPG, PNG o WebP, con firma binaria comprobada y máximo 5 MiB.
- Los borradores vencen a las 48 horas.
- El identificador del borrador es UUID y la autorización usa un token aleatorio de 256 bits, guardado en cookie HttpOnly, Secure en producción y SameSite=Lax. En PostgreSQL solo se almacena SHA-256 del token.
- El bucket `memorial-preview-temp` es privado. Las operaciones de Storage y las consultas de borradores usan el cliente servidor con `SUPABASE_SERVICE_ROLE_KEY`; esa clave nunca se entrega al navegador.
- Las tablas `preview_drafts` y `preview_draft_photos` no conceden lectura/escritura a `anon` ni `authenticated`; las RPC de reserva están limitadas a `service_role`.
- La vista previa recibe URLs firmadas de corta duración (10 minutos), no URLs públicas.
- Al crear una cuenta, la API copia las fotos al bucket privado `memorial-uploads` y llama a `claim_preview_draft`. La RPC valida el hash del token, el usuario autenticado y el vencimiento, y crea memorial + media_items + estado de claim en una sola transacción. Los reintentos del mismo usuario devuelven el memorial ya creado; otros usuarios no pueden apropiarse del borrador.
- El worker de render limpia los borradores no reclamados vencidos y elimina primero los objetos privados; si falla la eliminación de Storage, conserva las filas para reintentar en la siguiente pasada.

## Variables necesarias

Configurar únicamente en el entorno servidor, nunca en variables `NEXT_PUBLIC_*`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — imprescindible para crear borradores anónimos, firmar fotos, cargar/eliminar objetos y consultar sus datos.
- `PREVIEW_CLEANUP_INTERVAL_SECONDS` — opcional; predeterminado 3600 segundos (una hora).

`PREVIEW_CLEANUP_SECRET` es opcional y solo protege la ruta manual `POST /api/preview-drafts/cleanup`. La limpieza normal se ejecuta dentro de `workers/queue_worker.py` y no necesita este secreto adicional.

## Rutas

- `POST /api/preview-drafts`: crea borrador y cookie HttpOnly.
- `POST /api/preview-drafts/:id/photos`: valida y reserva slot transaccional, luego carga al bucket privado.
- `GET /api/preview-drafts/:id`: valida cookie, comprueba vencimiento y genera URLs firmadas.
- `POST /api/preview-drafts/:id/claim`: requiere sesión autenticada y token de la cookie; vincula el borrador.
- `POST /api/preview-drafts/cleanup`: limpieza manual opcional protegida por `PREVIEW_CLEANUP_SECRET`.
- `GET /preview/:id`: vista previa temporal.
- `GET /preview-claim?id=:id`: finalización de la vinculación luego de confirmar el correo.

## Migración

La migración `supabase/migrations/009_anonymous_preview_drafts.sql` debe aplicarse después de 001–008 en el proyecto Supabase elegido antes de habilitar la función en un entorno desplegado. En este hito solo se ejecutó en PostgreSQL 16 efímero de GitHub Actions; no se aplicó en Supabase remoto.

## Verificación y límites

- PostgreSQL efímero: migraciones 001–009, RLS/grants, límite de tres fotos, vencimiento, claim transaccional/idempotente, rechazo de hash falso y apropiación entre usuarios.
- Node: esquema Zod, límites de campos y firmas de archivos JPG/PNG/WebP.
- Python: limpieza de objetos privados antes de borrar filas y conservación de filas si falla Storage.
- TypeScript estricto y ESLint en CI.

No se probaron transferencias binarias contra Storage real, Auth/GoTrue real ni el flujo navegador completo porque no se configuraron credenciales ni se conectó Supabase remoto. No se aplicó ninguna migración remota ni se desplegó Render. Docker build y pruebas reales de contenedor continúan pendientes por ausencia de Docker Engine.
