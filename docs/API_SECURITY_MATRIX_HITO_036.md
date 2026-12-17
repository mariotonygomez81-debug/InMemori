# Matriz integral de seguridad de rutas API — Hito 036

**Alcance:** inventario estático de las 35 rutas src/app/api/**/route.ts existentes en main. Refleja métodos, identidad/autorización por recurso, controles CSRF, tipo y tamaño del cuerpo, y política de caché. No sustituye pruebas de integración con Supabase/Storage reales.

## Controles transversales verificados

- **CSRF:** middleware.ts aplica isCrossSiteMutation a todos los métodos mutadores bajo /api/**. Rechaza Sec-Fetch-Site: cross-site, Origin/Referer de otro origen y mutaciones de navegador sin metadatos same-origin. Solo permite ausencia de Origin/Referer a solicitudes server-to-server que presenten bearer o metadatos de webhook firmado; cada endpoint valida además su secreto/firma.
- **Caché:** el middleware establece para todas las respuestas API Cache-Control: private, no-store, max-age=0, must-revalidate, CDN-Cache-Control: no-store y Vercel-CDN-Cache-Control: no-store. Las respuestas tempranas de límite global y CSRF también incluyen no-store.
- **Límite global:** Content-Length declarado inválido se rechaza 400 y >10 MiB 413. Cada endpoint que consume cuerpo tiene además límite streaming propio, por lo que el límite se aplica también a solicitudes chunked sin Content-Length.
- **Errores de cuerpo JSON:** requestBodyErrorResponse centraliza 413 (exceso de bytes) y 400 (Content-Type/JSON/UTF-8 inválido), sin exponer excepción interna.
- **Sin JSON ilimitado:** las rutas no deben invocar request.json() ni request.formData() directamente; JSON usa readJsonBodyLimited y multipart usa lector de bytes acotado antes de formData().

## Inventario de endpoints

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/admin/access | POST, DELETE | Sesión administrativa; exclusivamente superadmin; RPC valida actor, usuario objetivo y motivo, impide auto-modificación | Middleware same-origin; sesión cookie | JSON 8 KiB | No-store global |
| /api/admin/audit | GET | Sesión admin/superadmin; eventos limitados al alcance administrativo permitido | No aplica (GET) | Sin cuerpo | No-store global |
| /api/admin/memorials/[memorialId]/qr-plate | GET, POST | Contexto administrativo y autorización del memorial/orden | POST same-origin | Sin cuerpo | No-store global |
| /api/admin/memorials | GET | Contexto administrativo; filas limitadas y alcance del contexto | No aplica | Sin cuerpo | No-store global |
| /api/admin/orders/[id] | PATCH | Contexto admin; pedido validado por ID y transición permitida | Same-origin | JSON 8 KiB | No-store global |
| /api/admin/orders | GET | Contexto admin; listado limitado al alcance permitido | No aplica | Sin cuerpo | No-store global |
| /api/admin/overview | GET | Contexto admin; métricas de alcance permitido | No aplica | Sin cuerpo | No-store global |
| /api/admin/users | GET | Contexto admin; listado limitado de perfiles operativos | No aplica | Sin cuerpo | No-store global |
| /api/checkout | POST | Sesión requerida; orden creada/reutilizada con user_id de la sesión; idempotencia y plan/precio validados | Same-origin | JSON 32 KiB | No-store global |
| /api/health | GET | Público; solo estado de salud no secreto | No aplica | Sin cuerpo | No-store global |
| /api/internal/time-capsules/release | POST | Bearer secreto interno; RPC libera solo cápsulas vencidas; secreto comparado en tiempo constante | Bearer server-to-server admitido; secreto obligatorio en ruta | Sin cuerpo | No-store global |
| /api/memorials/[id]/biography-ai | POST, PATCH | Sesión propietaria; consentimiento, cuota y memorial propio | Same-origin | JSON 32 KiB | No-store global |
| /api/memorials/[id]/condolences | GET, PATCH, DELETE | Sesión propietaria; operaciones sobre condolencias del memorial propio | Mutaciones same-origin | JSON 16 KiB para mutaciones | No-store global |
| /api/memorials/[id]/family | GET, POST, PATCH, DELETE | Sesión propietaria; relación familiar validada bilateralmente y por memorial | Mutaciones same-origin | JSON 16 KiB | No-store global |
| /api/memorials/[id]/photos | GET, POST, PATCH, DELETE | Sesión propietaria; borrador propio, plan/pago/cupo; IDs y Storage path cotejados con memorial y propietario | Mutaciones same-origin | POST multipart 6 MiB total / 5 MiB por archivo; PATCH/DELETE JSON 8 KiB | No-store global |
| /api/memorials/[id]/publication | GET, POST, DELETE | Sesión propietaria; pago aprobado y plan verificados; consentimiento explícito; revocación limitada al propietario | POST/DELETE same-origin | POST JSON 32 KiB; GET/DELETE sin cuerpo | No-store global |
| /api/memorials/[id]/render | POST | Sesión propietaria; orden paga y memorial propio, encola trabajo | Same-origin | Sin cuerpo | No-store global |
| /api/memorials/[id] | PATCH | Sesión propietaria; solo borrador propio editable | Same-origin | JSON 16 KiB | No-store global |
| /api/memorials/[id]/time-capsules | GET, POST, PATCH, DELETE | Sesión propietaria; cápsulas del memorial y permisos de participantes validados | Mutaciones same-origin | JSON 16 KiB para mutaciones | No-store global |
| /api/memorials/[id]/wizard | PATCH | Sesión propietaria; memorial ligado a orden paga y plan/importe verificados | Same-origin | JSON 16 KiB | No-store global |
| /api/memorials | POST | Sesión requerida; owner_id deriva del usuario autenticado; esquema y restricciones de borrador validados | Same-origin | JSON 16 KiB | No-store global |
| /api/orders/[orderId]/memorial | POST | Sesión requerida; orden propia y elegible; memorial creado bajo propietario de sesión | Same-origin | JSON 16 KiB | No-store global |
| /api/partner/claim-intake | POST | Sesión requerida; claim asociado al usuario autenticado y token/intake válido | Same-origin | JSON 16 KiB | No-store global |
| /api/partner/counter-orders/[id]/claim-link | POST | Sesión de aliado; intake del aliado autenticado y estado reclamable | Same-origin | Sin cuerpo | No-store global |
| /api/partner/counter-orders | POST | Sesión; perfil debe ser partner activo; comisión, plan y clave idempotente validados | Same-origin | JSON 32 KiB | No-store global |
| /api/partner/overview | GET | Sesión; perfil debe ser partner; pedidos/intakes filtrados por partner ID | No aplica | Sin cuerpo | No-store global |
| /api/preview-drafts/[id]/claim | POST | Sesión autenticada más prueba de propiedad del borrador; claim idempotente | Same-origin | Sin cuerpo | No-store global |
| /api/preview-drafts/[id]/photos | POST | Token/cookie del borrador verificado; cuota de 3 fotos y rutas privadas del borrador | Same-origin | Multipart 6 MiB total / 5 MiB por archivo | No-store global |
| /api/preview-drafts/[id] | GET | Token/cookie de propiedad del borrador; datos y fotos solo del borrador autorizado | No aplica | Sin cuerpo | No-store global |
| /api/preview-drafts/cleanup | POST | Bearer secreto interno; limpieza de borradores vencidos | Bearer server-to-server admitido; secreto obligatorio | Sin cuerpo | No-store global |
| /api/preview-drafts | POST | Público, rate limit por IP confiable; crea borrador temporal y cookie firmada | Same-origin en navegador | JSON 16 KiB | No-store global |
| /api/public/memorials/[slug]/condolences | POST | Público, rate limit y moderación; slug publicado, contenido validado, no publica directamente | Same-origin en navegador | JSON 16 KiB | No-store global |
| /api/public/memorials/[slug]/status | GET | Público; consulta de estado publicado únicamente; GET sin efectos secundarios | No aplica | Sin cuerpo | No-store global |
| /api/referrals/capture | POST | Público, rate limit; código/plan validados y cookie de atribución firmada | Same-origin en navegador | JSON 2 KiB | No-store global |
| /api/webhooks/mercadopago | POST | Server-to-server; firma Mercado Pago y request ID verificados; estado/importe reconciliados con proveedor y orden | Exento solo por cabeceras de firma; endpoint valida firma criptográfica | JSON 64 KiB | No-store global |

## Storage: publicación, revocación y recuperación

- memorial-uploads y memorial-preview-temp permanecen privados. Las URLs firmadas son temporales y solo se entregan tras validar propietario/permiso.
- memorial-public permite lectura pública de objetos expresamente publicados, pero no escritura directa desde sesiones cliente. Las copias se realizan con service role.
- Antes de subir una copia pública, el endpoint persiste public_storage_path en la fila del medio con public_visible=false. Si el proceso se interrumpe, la siguiente publicación/revocación consulta estas rutas pendientes, intenta eliminarlas y solo borra la referencia DB después de que Storage confirma la eliminación.
- La revocación RPC oculta el memorial y las fotos, registra revoked_at y devuelve rutas pendientes. El endpoint reutiliza el limpiador; si Storage o el cierre DB fallan, devuelve 503 genérico y conserva la referencia para reintentar. No devuelve rutas de Storage al cliente.
- Esta recuperación es reintentable al reintentar la publicación/revocación; todavía no hay un worker/cron dedicado para barrer automáticamente rutas pendientes de borradores abandonados. Se requiere monitoreo/operación futura.

## Límites de verificación

Esta matriz deriva de lectura estática del código y contratos CI. No afirma que se haya probado autorización real contra Supabase, RLS remoto, cookies de navegador, Cloudflare/Render o eliminación efectiva de objetos en Storage. Esas verificaciones quedan para staging, con autorización explícita. Migración 023 no se aplica ni se prueba con pgbench en esta etapa.
