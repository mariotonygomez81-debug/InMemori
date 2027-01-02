# Matriz integral de seguridad de rutas API — Hito 036

**Alcance:** inventario estático de 72 rutas src/app/api/**/route.ts vigentes en la rama de construcción. Refleja métodos, identidad/autorización por recurso, controles CSRF, tipo y tamaño del cuerpo, y política de caché. No sustituye pruebas de integración con Supabase/Storage reales.

La copia de compatibilidad `docs/API_SECURITY_MATRIX_HITO036.md` se mantiene alineada en el conteo de rutas para el contrato estático de CI.

## Controles transversales verificados

- **CSRF:** middleware.ts aplica isCrossSiteMutation a todos los métodos mutadores bajo /api/**. Rechaza Sec-Fetch-Site: cross-site, Origin/Referer de otro origen y mutaciones de navegador sin metadatos same-origin. Solo permite ausencia de Origin/Referer a solicitudes server-to-server que presenten bearer o metadatos de webhook firmado; cada endpoint valida además su secreto/firma.
- **Caché:** el middleware establece para todas las respuestas API Cache-Control: private, no-store, max-age=0, must-revalidate, CDN-Cache-Control: no-store y Vercel-CDN-Cache-Control: no-store. Las respuestas tempranas de límite global y CSRF también incluyen no-store.
- **Límite global (main):** Content-Length declarado inválido se rechaza 400 y >10 MiB 413. En la rama aislada se agrega una excepción exclusiva para POST /api/memorials/:id/audio de hasta 50 MiB + 256 KiB; el handler aplica el mismo límite streaming a solicitudes chunked. El resto de APIs conserva 10 MiB.
- **Errores de cuerpo JSON:** requestBodyErrorResponse centraliza 413 (exceso de bytes) y 400 (Content-Type/JSON/UTF-8 inválido), sin exponer excepción interna.
- **Sin JSON ilimitado:** las rutas no deben invocar request.json() ni request.formData() directamente; JSON usa readJsonBodyLimited y multipart usa lector de bytes acotado antes de formData().

## Inventario de endpoints

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/ai/restore-photo | POST | Sesión propietaria; consentimiento explícito versionado y persistido; RPC valida memorial/orden/foto; cuota durable 5 por usuario/hora; auditoría de estado/resultado | Same-origin | JSON 8 KiB | No-store global |
| /api/account/export | GET | Sesión Supabase obligatoria; identidad derivada de auth.getUser(); cada colección se limita al user_id/owner_id de sesión o a IDs de historias/órdenes/tickets propios; límite de 4.999 filas por colección y fallo cerrado ante truncamiento/consulta fallida | No aplica (GET) | Sin cuerpo | private/no-store; Vary: Cookie |
| /api/admin/access | POST, DELETE | Sesión de administrador con alcance global; RPC valida actor, usuario objetivo y motivo, impide auto-modificación | Middleware same-origin; sesión cookie | JSON 8 KiB | No-store global |
| /api/admin/condolence-reports | GET, POST | Sesión autenticada con grant admin activo en alcance operations/global; RPC valida actor y alcance; decisiones versionadas y auditadas, sin modificar el mensaje | GET no aplica; POST same-origin | GET sin cuerpo; POST JSON 4 KiB | No-store global |
| /api/admin/audit | GET | Sesión de administrador con alcance global; consulta de auditoría limitada a 100 eventos | No aplica (GET) | Sin cuerpo | No-store global |
| /api/admin/commissions/exceptions | GET, POST | Sesión admin activa operations/global; GET paginado mediante RPC server-only; POST registra una revisión append-only y, cuando corresponde, un ajuste documentado separado; el SQL vuelve a validar el grant activo y el límite acumulado por orden. No transfiere ni descuenta dinero | GET no aplica; POST same-origin | GET offset/status acotados; POST JSON 16 KiB | private/no-store; Vary: Cookie |
| /api/admin/memorials/[memorialId]/qr-plate | GET, POST | Contexto administrativo y autorización del memorial/orden | POST same-origin | Sin cuerpo | No-store global |
| /api/admin/memorials | GET | Contexto administrativo; filas limitadas y alcance del contexto | No aplica | Sin cuerpo | No-store global |
| /api/admin/orders/[id] | PATCH | Contexto admin; pedido validado por ID y transición permitida | Same-origin | JSON 8 KiB | No-store global |
| /api/admin/plans | GET, PATCH | Sesión + contexto admin global; PATCH valida precio y ejecuta RPC transaccional que vuelve a validar grant activo y registra auditoría | M en PATCH | PATCH JSON 8 KiB; GET sin cuerpo | no-store |
| /api/admin/orders | GET | Contexto admin; listado limitado al alcance permitido | No aplica | Sin cuerpo | No-store global |
| /api/admin/overview | GET | Contexto admin; métricas de alcance permitido | No aplica | Sin cuerpo | No-store global |
| /api/admin/runtime | GET | Contexto administrativo activo; consulta solo el supervisor local en loopback; proyección allowlist de estado/proceso/heartbeat/reinicios; no devuelve errores crudos ni configuración | No aplica (GET) | Sin cuerpo; timeout interno 1,5 s | private/no-store; Vary: Cookie |
| /api/admin/users | GET | Sesión de administrador con alcance global; directorio paginado de 200 perfiles y grants, offset validado y búsqueda opcional por nombre/correo o UUID exacto | No aplica | Sin cuerpo; query q hasta 120 caracteres y offset acotado | private/no-store; Vary: Cookie |
| /api/admin/support/tickets | GET | Contexto administrativo activo (operations/global); solo metadatos de las conversaciones, sin cargar mensajes masivos | No aplica | Offset entero acotado; 50 conversaciones por página | private/no-store; Vary: Cookie |
| /api/admin/support/tickets/[ticketId] | GET, PATCH | GET requiere contexto administrativo activo y devuelve mensajes de una conversación en páginas de 50; PATCH registra respuesta append-only y estado permitido mediante RPC que revalida el grant | PATCH same-origin | GET offset entero acotado; PATCH JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/support/tickets | GET, POST | Sesión Supabase; GET limita al user_id autenticado y devuelve solo metadatos paginados; POST crea ticket y primer mensaje atómicamente mediante RPC | POST same-origin | GET 50 conversaciones por página; POST JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/support/tickets/[ticketId]/messages | GET, POST | Sesión Supabase; GET verifica titularidad del ticket y devuelve 50 mensajes por página; POST verifica titularidad y estado replyable antes de añadir mensaje mediante RPC | POST same-origin | GET offset entero acotado; POST JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/admin/render-upload-reviews | GET, POST | Sesión de administrador con alcance global; grant DB verificado por RPC en cada operación | Solo revisiones de renders completados; no expone rutas Storage ni tokens; resolución versionada y auditada append-only | GET no aplica; POST same-origin | GET sin cuerpo; POST JSON 4 KiB | No-store global |
| /api/checkout | POST | Sesión requerida; orden creada/reutilizada con user_id de la sesión; idempotencia y plan/precio validados | Same-origin | JSON 32 KiB | No-store global |
| /api/health | GET | Público; liveness inmediato, sin dependencias externas ni datos secretos | No aplica | Sin cuerpo | No-store global |
| /api/health/ready | GET | Público; readiness agregado de Supabase, supervisor local y FFmpeg; solo booleanos de disponibilidad | No aplica | Sin cuerpo; probes con timeout acotado | No-store global |
| /api/health/live | GET | Público; liveness inmediato del proceso web, independiente de dependencias externas | No aplica | Sin cuerpo | No-store global |
| /api/internal/time-capsules/release | POST | Bearer secreto interno; RPC libera solo cápsulas vencidas; secreto comparado en tiempo constante | Bearer server-to-server admitido; secreto obligatorio en ruta | Sin cuerpo | No-store global |
| /api/time-capsules/[purchaseId]/attachments | GET, POST, DELETE | Sesión Supabase; compra propia, pago aprobado y retención vigente; Storage privado server-side, MIME por firma, límite de catálogo, SHA-256 y URL firmada breve | CSRF M en POST/DELETE | Binario acotado por catálogo y techo 100 MiB; JSON DELETE 4 KiB | Private/no-store; Vary Cookie |
| /api/time-capsules/[purchaseId]/recipients | GET, POST, DELETE | Sesión Supabase; compra propia, pago aprobado y retención vigente; consentimiento explícito; destino AES-256-GCM y fingerprint HMAC; canal draft-only | CSRF M en POST/DELETE | JSON POST 8 KiB; DELETE 4 KiB | Private/no-store; Vary Cookie |
| /api/time-capsules/delivery-checkout | POST | Sesión Supabase; RPC service-role verifica cápsula/memorial propios, precio/retención de catálogo e idempotencia; pago solo por webhook firmado y reconciliado con proveedor | CSRF M | JSON 8 KiB | Private/no-store; Vary Cookie |
| /api/memorials/[id]/biography-ai | POST, PATCH | Sesión propietaria; consentimiento, cuota y memorial propio | Same-origin | JSON 32 KiB | No-store global |
| /api/memorials/[id]/condolences | GET, PATCH, DELETE | Sesión propietaria; GET con offset entero validado, páginas de 50 y orden estable created_at/id; consultas y mutaciones limitadas al memorial propio | Mutaciones same-origin | JSON 16 KiB para mutaciones; offset acotado a 100.000 | private/no-store; Vary: Cookie |
| /api/memorials/[id]/family | GET, POST, PATCH, DELETE | Sesión propietaria; relación familiar validada bilateralmente y por memorial | Mutaciones same-origin | JSON 16 KiB | No-store global |
| /api/memorials/[id]/photos | GET, POST, PATCH, DELETE | Sesión propietaria; borrador propio, plan/pago/cupo; IDs y Storage path cotejados con memorial y propietario | Mutaciones same-origin | POST multipart 6 MiB total / 5 MiB por archivo; PATCH/DELETE JSON 8 KiB | No-store global |
| /api/memorials/[id]/publication | GET, POST, DELETE | Sesión propietaria; pago aprobado y plan verificados; consentimiento explícito; revocación limitada al propietario | POST/DELETE same-origin | POST JSON 32 KiB; GET/DELETE sin cuerpo | No-store global |
| /api/memorials/[id]/render | POST | Sesión propietaria; orden paga y memorial propio, encola trabajo | Same-origin | Sin cuerpo | No-store global |
| /api/memorials/[id]/youtube-approval | POST | Sesión Supabase; auth.getUser(); memorial limitado al user_id autenticado; RPC vuelve a comprobar titularidad, render terminado, MP4 privado y pago aprobado | M | JSON 2 KiB; jobId UUID estricto | private/no-store; Vary: Cookie |
| /api/memorials/[id] | PATCH | Sesión propietaria; solo borrador propio editable | Same-origin | JSON 16 KiB | No-store global |
| /api/memorials/[id]/time-capsules | GET, POST, PATCH, DELETE | Sesión propietaria; cápsulas del memorial y permisos de participantes validados | Mutaciones same-origin | JSON 16 KiB para mutaciones | No-store global |
| /api/memorials/[id]/time-capsules/[capsuleId]/attachments | GET, POST | Sesión Supabase; memorial y cápsula vinculados al titular autenticado; solo cápsulas aún bloqueadas y no vencidas; Storage privado server-side, MIME verificado por firma binaria, límite 100 MiB, SHA-256 y URLs firmadas de 60 segundos | POST same-origin | Binario streaming hasta 100 MiB; Content-Type debe coincidir con firma detectada | private/no-store; Vary: Cookie |
| /api/memorials/[id]/wizard | PATCH | Sesión propietaria; memorial ligado a orden paga y plan/importe verificados | Same-origin | JSON 16 KiB | No-store global |
| /api/memorials | POST | Sesión requerida; owner_id deriva del usuario autenticado; esquema y restricciones de borrador validados | Same-origin | JSON 16 KiB | No-store global |
| /api/orders/[orderId]/memorial | POST | Sesión requerida; orden propia y elegible; memorial creado bajo propietario de sesión | Same-origin | JSON 16 KiB | No-store global |
| /api/orders/[orderId]/status | GET | Sesión requerida; consulta la orden propia por user_id y eventos bajo RLS owner-only; expone solo el código de seguimiento de esa orden; no muta pago ni logística | No aplica | Sin cuerpo | Private, no-store; Vary: Cookie |
| /api/partner/claim-intake | POST | Sesión requerida; claim asociado al usuario autenticado y token/intake válido | Same-origin | JSON 16 KiB | No-store global |
| /api/partner/counter-orders/[id]/claim-link | POST | Sesión de aliado; intake del aliado autenticado y estado reclamable | Same-origin | Sin cuerpo | No-store global |
| /api/partner/counter-orders | POST | Sesión; perfil debe ser partner activo; comisión, plan y clave idempotente validados | Same-origin | JSON 32 KiB | No-store global |
| /api/partner/overview | GET | Sesión Supabase; relación partner_accounts activa; cada sección filtra por partner_id = auth.uid() | No aplica | section orders/counterIntakes/settlements; offset entero 0–100.000; páginas de 50 con orden created_at DESC, id DESC | private/no-store; Vary: Cookie |
| /api/preview-drafts/[id]/claim | POST | Sesión autenticada + propiedad; journal durable por intento/generación; finalización transaccional copia story_purpose/life_status a memorials; fotos desde snapshot uploaded; ambiguos en cuarentena | Same-origin | Sin cuerpo | No-store global |
| /api/preview-drafts/[id]/photos | POST | Token/cookie del borrador verificado; cuota de 3 fotos y rutas privadas del borrador | Same-origin | Multipart 6 MiB total / 5 MiB por archivo | No-store global |
| /api/preview-drafts/[id] | GET | Token/cookie de propiedad; propósito y estado vital explícitos más fotos solo del borrador autorizado | No aplica | Sin cuerpo | No-store global |
| /api/preview-drafts/cleanup | POST | Bearer secreto interno; limpieza de borradores vencidos | Bearer server-to-server admitido; secreto obligatorio | Sin cuerpo | No-store global |
| /api/preview-drafts | POST | Público, rate limit por IP confiable; crea borrador temporal con story_purpose/life_status validados y cookie firmada | Same-origin en navegador | JSON 16 KiB | No-store global |
| /api/public/memorials/[slug]/condolence-reports | POST | Público; slug publicado, consentimiento vigente y condolencia aprobada; motivos acotados, clave idempotente y límites por mensaje/memorial | Same-origin en navegador | JSON 4 KiB | No-store global |
| /api/public/memorials/[slug]/condolences | GET/POST | GET: solo proyección pública de mensajes aprobados, paginación estable acotada; POST: público, rate limit y moderación, no publica directamente | GET read-only; POST same-origin en navegador | GET offset acotado; POST JSON 16 KiB | No-store global |
| /api/public/memorials/[slug]/status | GET | Público; consulta de estado publicado únicamente; GET sin efectos secundarios | No aplica | Sin cuerpo | No-store global |
| /api/public/memorials/[slug]/time-capsule-media | GET | Público; solo devuelve medios incluidos en la proyección server-side tras consentimiento de publicación/liberación; paths nunca se aceptan desde el cliente | No aplica; URL firmada emitida por servidor durante 60 segundos | Sin cuerpo | No-store global |
| /api/referrals/capture | POST | Público, rate limit; código/plan validados y cookie de atribución firmada | Same-origin en navegador | JSON 2 KiB | No-store global |
| /api/webhooks/mercadopago | POST | Server-to-server; firma Mercado Pago y request ID verificados; estado/importe reconciliados con proveedor y orden | Exento solo por cabeceras de firma; endpoint valida firma criptográfica | JSON 64 KiB | No-store global |

## Storage: publicación, revocación y recuperación

- memorial-uploads y memorial-preview-temp permanecen privados. Las URLs firmadas son temporales y solo se entregan tras validar propietario/permiso.
- memorial-public permite lectura pública de objetos expresamente publicados, pero no escritura directa desde sesiones cliente. Las copias se realizan con service role.
- Antes de subir una copia pública, el endpoint persiste public_storage_path en la fila del medio con public_visible=false. Si el proceso se interrumpe, la siguiente publicación/revocación consulta estas rutas pendientes, intenta eliminarlas y solo borra la referencia DB después de que Storage confirma la eliminación.
- La revocación RPC oculta el memorial y las fotos, registra revoked_at y devuelve rutas pendientes internamente. El endpoint no elimina Storage ni limpia referencias: devuelve la revocación confirmada y un indicador booleano `cleanupPending`; el worker con lease es el único responsable del borrado y reconciliación. La publicación consulta si quedan rutas pendientes y responde 503 genérico sin mutarlas.
- El worker ahora reclama pendientes por RPC transaccional con `FOR UPDATE SKIP LOCKED`, lease por fila de 15 minutos y token único; no existe fallback de borrado directo si la RPC no está disponible. La migración 024 agrega el guard de publicación que impide volver visible una fila mientras conserve lease, RPC de claim/completion/release, backoff y antigüedad real `public_storage_cleanup_requested_at`. La referencia DB solo se elimina tras Storage y confirmación del mismo token. Si Storage tuvo éxito y la actualización DB falla, el lease conserva la exclusión; al expirar se vuelve a reclamar y se repite la eliminación antes de completar. La migración 024 está versionada pero no aplicada.

## Límites de verificación

Esta matriz deriva de lectura estática del código y contratos CI. No afirma que se haya probado autorización real contra Supabase, RLS remoto, cookies de navegador, Cloudflare/Render o eliminación efectiva de objetos en Storage. Esas verificaciones quedan para staging, con autorización explícita. Migración 023 no se aplica ni se prueba con pgbench en esta etapa.


## Cotejo individual contra autorización y RLS (17-12-2026)

Se contrastaron las 36 route handlers con `getAdminContext`, políticas y funciones SQL versionadas 009–022, y consultas de propietario/partner/token en el servidor. La app usa service_role en varias rutas, por lo que RLS no sustituye la autorización HTTP: el handler debe validar sesión y recurso antes de cada lectura/escritura privilegiada.

| Familia / rutas | Control efectivo cotejado | RLS / SQL relacionado | Resultado y límite |
|---|---|---|---|
| Admin access, audit, users | `getAdminContext` valida `auth.getUser`, RPC `get_current_admin_access`, nivel y scope; access/audit/users exigen superadmin | 021: grants sin acceso browser; RPC grant/revoke valida actor superadmin y audita | Conforme; auditoría/directorio son globales solo para superadmin |
| Admin overview, memorials, orders, fulfillment, QR plate | Contexto admin; fulfillment usa RPC con actor, pago aprobado y transición; QR valida memorial→orden→titular→plan→pago | 021: RLS de tablas privadas restringida a propietario; 022: trigger valida admin activo, vínculo, pago y plan | Conforme en lectura estática; endpoints administrativos operan con service_role y dependen de sus comprobaciones |
| Checkout y webhook | Checkout exige sesión y crea orden con user_id de sesión; webhook verifica firma + request ID, consulta pago en proveedor y reconcilia orden/importe/moneda por RPC | 010: órdenes/checkout e idempotencia; funciones de aplicación de pago con privilegios de servicio | Conforme; no se probó firma real ni proveedor |
| Memoriales, wizard, render, fotos, biografía, publicación | Sesión y filtro por propietario; wizard/render/publicación comprueban orden, pago y plan; fotos cotejan media_id, owner y Storage path | 013–017: funciones seguras, trigger de publicación solo servidor y Storage privado | Conforme por código; los clientes no reciben permiso de escritura de publicación |
| Familia, condolencias, cápsulas | Propietario del memorial; relaciones bilaterales; moderación/consentimiento y liberación por RPC | 018–020: vínculos y contenido sensible no quedan expuestos directamente; tablas de condolencias/cápsulas solo service_role | Conforme por lectura; los datos públicos salen por vistas consentidas |
| Aliados: counter-orders, overview, claim-link | Sesión; perfil partner; consultas de overview filtradas por partner_id; claim-link usa RPC y comprueba pertenencia | 011–012: columnas sensibles de intake revocadas; token hash, vencimiento, bloqueo FOR UPDATE y claim idempotente | Conforme; el token en claro solo se entrega en enlace de reclamación |
| Claim intake | Sesión autenticada; hash SHA-256 del token; RPC convierte atómicamente y limita recuperación a la misma cuenta | 012: claim_token_hash único, expiración, claimed_by y RPC service_role-only | Conforme; el token no se persiste en claro |
| Preview drafts y fotos | Cookie/token firmado y comparación hash; borrador debe existir y estar vigente; claim exige sesión; fotos permanecen en bucket privado | 009: token hash, expiración y RPC de claim; 003/014: Storage privado | Conforme por código; rutas de objeto no se incluyen en respuestas |
| Público: estado y condolencias | Estado usa vistas públicas consentidas, GET sin side effects; POST condolencia solo vía RPC que exige memorial publicado, consentimiento, validación y rate limits | 017/019/020: vistas públicas limitadas y RPCs de consentimiento/moderación | Conforme; los mensajes nuevos quedan pendientes |
| Limpieza interna | Endpoint preview cleanup exige bearer; el nuevo barrido público corre solo dentro del worker con service_role | Buckets privados/públicos separados; media_items conserva referencia pendiente hasta confirmar borrado | Implementación del worker versionada; operación en producción pendiente de despliegue autorizado |

### Barrido periódico de Storage público pendiente

- El worker revisa cada 15 minutos (configurable por `PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS`) hasta 100 filas por ciclo en `media_items` con `public_visible=false` y `public_storage_path IS NOT NULL`.
- Solo elimina del bucket `memorial-public`; nunca consulta ni elimina `memorial-uploads`, `memorial-preview-temp` ni `memorial-plates`.
- La referencia de base se limpia únicamente después de que Storage confirma la eliminación y mediante actualización condicionada por id, estado oculto y path original. Si falla Storage o DB, la referencia queda intacta para el siguiente ciclo. La operación de Storage es idempotente para reconciliar el caso “objeto borrado, actualización DB fallida”.
- Métricas agregadas: filas revisadas, eliminaciones confirmadas, fallos y antigüedad aproximada del registro más antiguo. No se registran IDs, propietarios ni paths. Fallos o registros con más de 24 h generan alertas de log ERROR; no existe integración externa de alertas configurada.
- Retención/recovery: los objetos ocultos pendientes se conservan referenciados hasta borrar Storage y confirmar DB; no hay borrado por TTL ni descarte automático de referencias. Reintento cada ciclo; después de 24 h requiere atención operativa. Una vez borrado Storage y limpiada la referencia DB, el objeto deja de ser recuperable desde ese bucket; los originales privados no se tocan.
- El intervalo se declara en `.env.example` y `render.yaml` como variable sin secreto, con valor 900 segundos. No se añadieron credenciales, tablas ni migraciones.

### Hallazgos / límites

- No se encontró una ruta que permita a un partner leer pedidos de otro partner ni reclamar un intake con un token ya reclamado por otra cuenta.
- Las rutas administrativas con service_role no heredan RLS; la protección efectiva está en `getAdminContext` y las comprobaciones por recurso de cada handler/RPC. La cobertura estática ahora fija estos contratos, pero no demuestra el comportamiento remoto de PostgreSQL.
- El campo `created_at` se usa como indicador aproximado de antigüedad del registro, no como timestamp exacto de entrada en cola de limpieza; por ello la alerta de 24 h es conservadora y no constituye un SLA medido de Storage.
- Migración 023 sigue excluida de la cadena automática 001–022. No se ejecutó pgbench ni se aplicó ninguna migración.


## Revisión de concurrencia, fallos parciales y exposición de errores (2026-12-17)

- **Concurrencia:** el patrón anterior (SELECT de filas ocultas → borrar Storage → UPDATE condicional) tenía una carrera: una publicación podía hacer visible la fila entre SELECT y DELETE. Se reemplazó por leases DB y guard trigger en la migración 024. La reclamación usa `FOR UPDATE SKIP LOCKED`; el token de lease evita que un worker obsoleto confirme el trabajo de otro. Las nuevas reservas de ruta reciben 15 minutos de gracia para permitir completar la carga en curso; las revocaciones pasan a elegibles inmediatamente.
- **Ejecuciones solapadas:** la exclusión vive en PostgreSQL, no en memoria del proceso. El trigger bloquea `public_visible=true` mientras haya token, incluso si el lease expiró pero aún no fue reclamado/liberado. La expiración permite recuperación tras caída; las llamadas de Storage deben respetar un timeout operativo inferior a 15 minutos.
- **Fallo Storage:** libera lease con backoff exponencial de 30 segundos hasta 1 hora; el objeto y referencia siguen siendo candidatos.
- **Storage exitoso + fallo DB:** no se limpia la referencia ni se declara éxito; se conserva lease hasta expiración y reconciliación. Repetir la eliminación del mismo path es requisito de idempotencia.
- **Límites/prioridad:** RPC limita lotes a 500, worker usa 100; ordena por antigüedad de solicitud y fecha de creación. La métrica de 24 h usa `public_storage_cleanup_requested_at`, no `media_items.created_at`.
- **Alertas:** logs agregados por cantidad de fallos y pendientes ≥24 h; no hay integración externa de alertas ni garantía de notificación fuera de logs. No se emiten paths, IDs ni tokens.
- **Datos personales/respuestas:** se agregó prueba estática sobre las 36 rutas para impedir reflejo directo de `error.message`, stack, objeto error o detalles internos en payloads JSON. Es un detector de patrones, no un análisis semántico exhaustivo; autorización real, RLS y no-exposición efectiva requieren staging autorizado.
- **Pruebas:** suite unitaria aislada cubre claim→delete→complete, fallo Storage con liberación/backoff, Storage exitoso con fallo DB y lease sin confirmar, privacidad de métricas y límite de lote. No se ejecuta pgbench ni PostgreSQL real.
- **Cadena de migraciones:** workflow de PostgreSQL conserva glob explícito 001–022; migraciones 023 y 024 excluidas. `render.yaml` sigue con `autoDeployTrigger: "off"`.
- **Estado:** implementación versionada; pendiente CI estático del commit y validación real en staging (no autorizada). No afirmar que el sweeper esté operativo en producción hasta aplicar 024 y desplegar con autorización.


## Corrección adicional de exclusividad del lease y retención (2026-12-17)

- Se detectó que el endpoint de publicación/revocación todavía conservaba un limpiador inline antiguo (Storage DELETE + UPDATE directo), que podía competir con el worker y cancelar el lease de otro proceso. Se eliminó ese camino: el endpoint de publicación solo consulta si hay pendientes y exige reintento; la revocación oculta inmediatamente el perfil y deja la eliminación exclusivamente al worker.
- La migración 024 inicializa la antigüedad de filas heredadas con el instante de migración (`now()`) en lugar de reutilizar `created_at`, que no representa cuándo entraron a la cola. Las nuevas revocaciones registran el timestamp exacto; las nuevas reservas tienen 15 minutos de gracia para completar la carga.
- Se ampliaron pruebas aisladas para fallos de RPC (fail closed), límites 0/-1/501 y expiración/reclaim con fencing de token. El contrato estático bloquea limpieza directa desde el endpoint.
- Límite: Storage no ofrece fencing por token. La llamada externa debe tener timeout inferior a 15 minutos y un path pendiente no se reutiliza antes de que el worker limpie su referencia.


### Rutas inmutables por intento y fencing del lease (2026-12-17)

- Se detectó que el token PostgreSQL no puede cercar un DELETE externo ya iniciado: un worker pausado podría reanudarse tras expirar/reclamar el lease.
- Las copias públicas usan una clave única por intento: `memorialId/mediaId/publicationAttemptUUID.ext`. El UUID se genera en el servidor y el RPC de publicación valida ese formato. Un worker obsoleto solo conserva la ruta anterior y no puede borrar la nueva.
- El trigger 024 rechaza cambios de `public_storage_path` cuando existe un token de lease; no permite reiniciar el token mediante UPDATE.
- La protección está versionada; no se aplicó la migración ni se probó contra PostgreSQL/Storage real.
- **Pendiente P0:** dos POST simultáneos aún pueden iniciar cargas antes de que la RPC final serialice el memorial. Hace falta una reserva transaccional previa para evitar objetos huérfanos por doble publicación. No se declara resuelta esa carrera.


- La referencia solo se limpia por RPC de completion con flag transaccional interno; trigger rechaza cambios de ruta y nullificación bajo lease desde otros caminos.


### Cobertura estática adicional de CSRF y cuerpos (2026-12-17)

- Se añadió contrato estático que verifica que middleware aplique `isCrossSiteMutation` a todas las mutaciones API, que rechace `Sec-Fetch-Site: cross-site`, `Origin: null` y solicitudes browser sin metadatos, manteniendo excepciones solo para bearer o webhook firmado que la ruta valida.
- El contrato recorre las 36 rutas y bloquea el uso directo de `request.json()` y `request.formData()`; deben usar lectores con límite de bytes y decodificación UTF-8 estricta.
- Verificación estática únicamente; no sustituye pruebas de navegador, cookies, CSRF en staging o validación de autorización/RLS en Supabase.


### Inmutabilidad de las cargas públicas
- El endpoint usa `upsert: false` al copiar a `memorial-public`; las claves se componen por memorial, medio y UUID criptográfico de intento. Si una clave ya existe, la carga falla en lugar de sobrescribir contenido.
- La suite estática exige explícitamente `upsert: false` y prohíbe `upsert: true` en el flujo de publicación.
- **Pendiente P0:** reserva transaccional previa a las cargas para serializar POST simultáneos. La consulta de objetos pendientes no es un lock y puede ser superada por dos solicitudes concurrentes. La cobertura estática no demuestra exclusión real en PostgreSQL.

### Reserva transaccional previa a la publicación (P0 — implementación versionada)

- `POST /api/memorials/[id]/publication` valida sesión, titularidad, orden/pago, plan, consentimiento y selección de medios antes de reservar; no realiza operaciones Storage hasta obtener la reserva.
- Migración 025 agrega `memorial_publication_reservations`, con `memorial_id` como PK (una reserva activa por memorial), UUID único por intento, owner, `reserved_at` y expiración limitada a 60–900 segundos.
- `reserve_memorial_publication` bloquea la fila del memorial con `FOR UPDATE`, valida borrador/propietario, rechaza reserva vigente y bloquea la recuperación si aún hay paths ocultos pendientes de limpieza. Dos POST concurrentes no pueden reservar el mismo memorial.
- El endpoint usa el UUID reservado como namespace de todas las claves del intento y conserva `upsert: false`. La reserva se obtiene antes de cualquier lectura/carga de Storage; cada path se registra oculto en `media_items` antes de subirlo.
- `publish_memorial_secure_reserved` valida memorial/owner/attempt/expiry bajo locks y llama dentro de la misma transacción a la RPC ya definida en 024 (`publish_memorial_secure`). Solo consume la reserva si la publicación confirma éxito. La firma de la RPC 024 se conserva, sin duplicar su lógica de negocio.
- Ante fallo HTTP, el endpoint intenta liberar únicamente el intento actual. Los paths ya registrados permanecen ocultos y son eliminados exclusivamente por el worker con lease; si falla la liberación o el proceso cae, la expiración permite recuperación. La reserva expirada no habilita otro intento mientras queden referencias pendientes.
- Pruebas estáticas nuevas verifican orden reserva→Storage, exclusión por memorial, intento y expiración, wrapper/compatibilidad con 024, liberación y recuperación por worker. No prueban exclusión real de PostgreSQL ni Storage.
- **Estado:** código y migración 025 versionados; 023/024/025 no aplicadas. CI estático #50176582581 (run 214) SUCCESS, 84 pruebas ejecutadas. Pendiente validación PostgreSQL/Storage real autorizada. El límite de 15 minutos presupone que las operaciones Storage finalizan antes del vencimiento; no se afirma fencing nativo de Storage.

- **Fencing de staging:** se añadió `stage_memorial_publication_media_path`, que vuelve a bloquear memorial y reserva y verifica owner/attempt/expiry antes de escribir cada ruta oculta. El POST ya no hace UPDATE directo de `media_items.public_storage_path`; una solicitud antigua que despierte tras expirar o perder su reserva no puede registrar una ruta nueva.
- La recuperación solo limpia paths que fueron registrados por una reserva aún vigente. Esto cierra la ventana entre expiración de reserva y staging tardío; sigue siendo necesario que las llamadas Storage en vuelo respeten el límite operativo del lease.

- **RPC legacy:** migración 025 revoca `EXECUTE` de `publish_memorial_secure` para `service_role`; la función conserva su firma y queda invocable desde el wrapper `SECURITY DEFINER`. La tabla de reservas no concede DML directo a roles de aplicación/servicio; todas las mutaciones se realizan por RPCs validadas.

- El contrato de rollback comprueba que la RPC wrapper ejecuta `publish_memorial_secure` antes de consumir la reserva y no captura excepciones internas; un error aborta la transacción PL/pgSQL completa, revirtiendo publicación y eliminación de la reserva.

### Revisión de continuidad — migración 025 y CI estático
- Se detectó que la primera versión versionada de 025 tenía fragmentos SQL truncados/duplicados. Se reconstruyó el archivo completo con cuatro RPCs declaradas una sola vez, bloques `$$` balanceados, validación estricta del prefijo memorial/media/attempt y extensión permitida, lock de memorial + reserva y revocación de DML directo sobre la tabla.
- El primer CI de esa corrección (#50176282272) ejecutó 82 pruebas y falló en cuatro contratos estáticos desactualizados: expectativa de UPDATE directo sustituido por RPC staging, formato SQL con espacios y una condición de rollback. Se actualizaron los contratos para validar la implementación real y normalizar whitespace; no se ocultaron fallos de producción.
- Se añadió prueba estática para detectar truncamientos/duplicación en 025 y comprobar que la RPC legacy 024 conserva su firma de parámetros y solo se invoca desde el wrapper.
- Estado: reparación y contratos actualizados; CI estático #50176582581 (run 214) SUCCESS, 84 pruebas ejecutadas. Ninguna migración fue aplicada.


### Auditoría estática de continuidad — 35 rutas API (2026-12-17)

- Inventario Git confirmado: exactamente 35 handlers route.ts bajo src/app/api/; la matriz conserva 35 filas y los contratos estáticos comprueban el inventario contra la matriz.
- Hallazgo corregido — exposición de errores: POST /api/memorials/[id]/photos devolvía error.message del proveedor/Storage en la respuesta JSON. Se sustituyó por mensaje genérico, 503 y Cache-Control: no-store. La limpieza compensatoria de reserva y objeto ahora es best-effort y está protegida para que un fallo secundario no reemplace la respuesta segura.
- Hallazgo corregido — limpieza compensatoria: POST /api/preview-drafts/[id]/photos ejecutaba release/remove sin protección dentro del catch; una excepción durante la compensación podía escapar del handler. Ambos pasos ahora están aislados con try/catch, manteniendo el objeto privado y la respuesta genérica.
- Hallazgo corregido — fail-closed de administración: getAdminContext() no capturaba excepciones inesperadas de creación de sesión, auth.getUser, RPC de grants o cliente privilegiado. Ahora toda excepción devuelve null; ninguna ruta administrativa continúa ante una resolución incompleta.
- Hallazgo corregido — integridad de estado QR: GET /api/admin/memorials ignoraba el error de consulta de memorial_qr_plates y convertía una falla en plateReady=false. Ahora devuelve 503 genérico y no presenta un estado no verificado.
- Cobertura incorporada: tests estáticos para fail-closed del contexto administrativo, no eco de errores internos en las 35 rutas, limpieza compensatoria best-effort de fotos y error de lectura de placas QR.
- CSRF: se verificó el middleware global antes de las mutaciones API, rechazo de Sec-Fetch-Site: cross-site, Origin: null, origins/referers inválidos y metadatos ausentes para cookie mutations. Las excepciones sin Origin requieren bearer o cabeceras de webhook; los handlers de mantenimiento verifican el secreto en tiempo constante y el webhook verifica HMAC y request-id. No se amplió la lista de excepciones.
- Autorización: se revisaron los 7 handlers administrativos, partner, preview claims, memoriales/órdenes y webhook. El contexto administrativo consulta la sesión y el grant en servidor; los recursos del titular filtran por owner; los aliados verifican rol y partner_id; previews usan token/cookie de posesión; Mercado Pago reconcilia el pago con el proveedor.
- Verificación estática solamente: no implica prueba de RLS, sesiones, Storage, PostgreSQL ni comportamiento de navegador reales.


### Resultado CI estático de esta auditoría
- **CI #50177362753 — SUCCESS; 88 pruebas ejecutadas**. Commit validado: 4793de12961fe28692e49c1ec69116ea66679655.
- El job fue Docker runtime contract checks (no container execution): checkout + Python 3.11 + unittest de contratos estáticos; no se inició Docker, PostgreSQL ni contenedores.
- Se resolvió un falso positivo inicial del nuevo contrato: el patrón prohibía también el uso de error.message dentro de una condición que traduce códigos conocidos a mensajes genéricos. Se precisó la aserción para prohibir la serialización directa, manteniendo permitida la clasificación interna de códigos.

### Auditoría profunda de autorización y sesiones — 2026-12-17
- Se volvió a verificar el inventario de 35 rutas API y la correspondencia de todas con esta matriz.
- Se amplió el contrato de ownership de recursos: memoriales, órdenes, fotografías pagas, cápsulas del tiempo y árbol familiar deben estar vinculados al ID de usuario autenticado; las consultas de medios y RPCs reciben además owner_id. Se verificó el scope de partner por perfil y por partner_id, incluyendo la comprobación de pertenencia del intake dentro de la RPC SQL.
- Vista previa anónima: el token se genera aleatoriamente, se almacena como SHA-256 y se compara con el valor de la cookie; la consulta exige expires_at futuro y claimed_at nulo. La cookie se emite HttpOnly, Secure en producción, SameSite=Lax, Path específico del borrador y Max-Age de 48 horas. Al reclamar, se elimina con el mismo path.
- Los endpoints de vista previa solo devuelven contenido cuando el token de posesión es válido; las fotos usan bucket privado y URLs firmadas temporales. El endpoint público de estado expone únicamente slug, published_at y revisiones necesarias; el libro de condolencias escribe exclusivamente mediante RPC segura con límites de frecuencia y pendientes.
- Se añadieron cuatro contratos estáticos adicionales: ownership en rutas sensibles; atributos/alcance/expiración de cookie de vista previa; proyección mínima de endpoints públicos y RPC de condolencias; vínculo del claim-link con el aliado autenticado y verificación SQL del propietario.
- No se modificó lógica de producción en este subtramo porque no se encontró un defecto adicional demostrable en los controles revisados. Los fallos intermedios de CI fueron discrepancias de texto en aserciones nuevas, no defectos de aplicación; se corrigieron las expectativas para que reflejen las expresiones reales de ownership y el guard SQL.
- CI estático #50177923315: SUCCESS, 92 pruebas, commit validado 300120cad926c57d43c6001c7b27b67f538089df. Job Docker runtime contract checks (no container execution); no contenedores, Docker, build, E2E ni conexiones a Supabase.
- La revisión de flags reales de cookies, expiración de sesión del proveedor, RLS y Storage en ejecución requiere entorno de integración autorizado; no se declara validación runtime.



## Auditoría adicional Hito 036 — previews, leases y consistencia Storage (2026-12-17)

| Superficie | Hallazgo / control | Estado |
|---|---|---|
| `POST /api/preview-drafts/cleanup` | Antes limpiaba objetos después de SELECT sin lease; podía competir con claim y eliminar fuentes mientras se copiaban. | Corregido en código versionado: RPC claim/complete/release con token; migración 026 pendiente de aplicación. |
| `workers/preview_cleanup.py` | No tenía exclusión transaccional entre workers ni claim de lote. | Corregido: `claim_expired_preview_drafts`, `FOR UPDATE SKIP LOCKED`, límite 500 y token por borrador. |
| `POST /api/preview-drafts/[id]/claim` | Copiaba fotos antes de adquirir el lock final del claim; limpieza concurrente podía borrar la fuente. | Corregido en código versionado: lease de transferencia antes de Storage y RPC final con token. |
| `POST /api/preview-drafts/[id]/photos` | Necesitaba rechazar cargas cuando claim/cleanup ya controla el borrador. | Corregido por helper fail-closed y reserva SQL; límite de ejecución configurado a 300 s. |
| Expiración de previews | Limpieza antes de vencimiento efectivo podía interferir con reintentos. | Gracia de 15 min después de `expires_at`; lease de 15 min con reclaim por expiración. |
| Storage de previews | Confirmación DB previa a Storage o limpieza directa podía perder referencias. | Orden actual: lease → remove → complete. Si Storage falla se libera; si complete falla se conserva referencia/lease. |
| Galería paga — DELETE | Storage remove precede a RPC que borra metadata; fallo de RPC puede dejar fila apuntando a objeto eliminado. | Pendiente P1: cola de borrado privada y reconciliación transaccional. |
| Galería paga — reemplazo | Finalización elimina metadata antigua antes del Storage remove best-effort; fallo Storage deja objeto huérfano no rastreado. | Pendiente P1: misma cola privada, con metadata de limpieza persistente. |
| Publicación de memorial | Reserva por memorial, intento UUID, staging y expiración de 60–900 s. | Contrato estático existente; migraciones 024/025 no aplicadas ni probadas en PostgreSQL. |

### Contratos y verificación

- La migración 026 añade tokens distintos para limpieza y transferencia de claim; claim y upload fallan cerrados si el borrador está bajo lease. Las RPC de complete/release validan ID + token.
- Worker y endpoint de mantenimiento no hacen SELECT de borradores vencidos seguido de Storage DELETE; reclaman primero por RPC. Los objetos de previews continúan en bucket privado.
- CI estático #50179397098: SUCCESS, 101 pruebas; commit validado `2ef124c3498497a146689e37a2446c474b653bc3`. Suite Python unittest de contratos/mocks; no es prueba de concurrencia PostgreSQL/Storage real.
- Riesgo residual: PostgreSQL no puede cercar una llamada Storage ya en vuelo. Se configuró `maxDuration=300` frente a leases de 15 min, pero el timeout efectivo del runtime debe verificarse en staging autorizado.
- Migración 026 versionada y fuera de cadena automática; 023/024/025/026 no aplicadas. Sin Docker, contenedores, build, E2E, pgbench, Supabase remoto ni Render.



## Auditoría adicional Hito 036 — consistencia de galería paga (2026-12-17)

| Superficie | Hallazgo / control | Estado |
|---|---|---|
| `DELETE /api/memorials/[id]/photos` | Antes eliminaba Storage y luego metadata; fallo RPC dejaba fila `ready` con ruta ausente. | Corregido en código versionado: RPC transaccional cambia a `deleting` y encola; API responde 202. |
| Reemplazo de foto paga | Antes se eliminaba fila vieja antes del Storage remove best-effort; fallo dejaba objeto huérfano sin referencia. | Corregido: finalización cambia nueva a `ready`, vieja a `deleting` y encola en la misma transacción. |
| Compensación de carga paga | Antes release borraba fila pending aunque Storage remove pudiera fallar. | Corregido: pending pasa a deleting y queda referenciada en la cola hasta confirmación. |
| Cargas abandonadas | Reserva confirmada y request interrumpido podía dejar pending sin compensación. | Reconciliación en claim RPC: pending con más de 15 min pasa a deleting y se encola. |
| Tabla de limpieza | Requería privacidad, unicidad, leases y trazabilidad del path. | Nueva tabla `paid_photo_storage_cleanup`, RLS enabled, sin permisos anon/authenticated; grants/RPC solo service_role. |
| Worker | Necesitaba retry seguro e independiente de render largo. | `workers/paid_photo_cleanup.py`; scheduler separado en hilo de queue_worker; lote 1–500, lease 15 min, token por fila y backoff 30 s–6 h. |
| Confirmación | Storage puede borrarse y fallar la transacción posterior. | Queue + media se eliminan atómicamente solo con token vigente; si falla, referencia permanece y retry repite remove. |
| RPC legacy DELETE | Podía seguir borrando metadata sin cola. | `delete_paid_memorial_photo` se reemplaza por wrapper hacia la nueva cola. |

### Contratos y verificación

- La migración 027 extiende `upload_status` con `deleting`; GET de galería y consumidores existentes filtran `ready`, por lo que una eliminación pendiente no vuelve a exponerse ni se firma.
- Locks: solicitudes de usuario bloquean memorial antes de media; el completion bloquea media antes de la fila de cola. La tabla de cola tiene FK restrictiva a media para impedir que desaparezca la referencia mientras hay cleanup.
- CI estático #50181849124: SUCCESS, 113 pruebas; commit `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`. Incluye contratos de API, worker, SQL y workflow. No es prueba de PostgreSQL ni Storage reales.
- Riesgos residuales explícitos: validar comportamiento idempotente de Storage remove para paths ausentes; concurrencia real de claim/complete/reclaim y tiempo efectivo del runtime; PostgreSQL no cancela ni cerca llamadas Storage externas ya iniciadas.
- Migraciones 023/024/025/026/027 no aplicadas; no Docker/containers/build/E2E/pgbench/Supabase remoto/Render.



### Addendum de revisión estática final — Hito 036

- Se añadió `guard_paid_photo_cleanup_reference`: mientras existe una fila de cola, bloquea cambios en ruta, owner, memorial o estado de la media. La FK de la cola es restrictiva; el completion elimina primero la cola con token válido y después la fila metadata en la misma transacción.
- El barrido de uploads `pending` abandonados quedó acotado por `p_limit` y usa `FOR UPDATE SKIP LOCKED`, evitando una actualización masiva no acotada en cada ciclo.
- Se corrigieron y verificaron los delimitadores PL/pgSQL de las nueve funciones de la migración 027; el contrato estático valida 18 delimitadores dobles, 9 funciones y ausencia de delimitadores simples.
- **CI estático final #50181849124: SUCCESS, 113 pruebas**, commit validado `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`. El job ejecutó exclusivamente unittest de contratos estáticos.
- Persisten las limitaciones ya declaradas: no se probó Storage/PostgreSQL real; verificar el remove de objetos ausentes, concurrencia de leases y timeout efectivo en staging antes de aplicar/desplegar.



### Cierre de verificación del subtramo

- Se acotó también el backoff para que el primer reintento espere 30 segundos y el máximo crezca hasta 6 horas; la fórmula queda alineada con los parámetros documentados. Se calificaron las columnas del CTE de reconciliación para evitar ambigüedades con variables OUT de PL/pgSQL.
- **CI estático de código y contratos #50181849124: SUCCESS, 113 pruebas**, commit validado `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`. No se ejecutó build, Docker, contenedores, E2E ni pruebas de base de datos real.


### Galería paga ↔ publicación — auditoría de concurrencia (2026-12-17)

| Superficie | Control estático / estado |
|---|---|
| Reserva de foto y límite de plan | reserve_paid_memorial_photo bloquea memorial antes de contar ready/pending, valida plan y pago; el índice único SHA-256 impide duplicados por memorial. |
| DELETE y reemplazo | Las RPC de 027 bloquean memorial antes de media; estado deleting y cola transaccional mantienen referencia hasta Storage remove + completion. |
| Reordenamiento | RPC 014 bloquea memorial y valida que la lista contenga exactamente todas las fotos ready, sin IDs repetidos ni ajenos. |
| Inicio de publicación | Migración 028 reemplaza reserve_memorial_publication y rechaza fotos pagas pending antes de insertar reserva. |
| Mutación durante publicación | Los RPC de galería y reserva bloquean primero el memorial; trigger 028 rechaza INSERT/UPDATE/DELETE de fotos pagas mientras la reserva está vigente, sin adquirir un segundo lock. La actualización exclusiva de campos de publicación (public_storage_path/public_visible) no cambia el estado/orden de galería y permanece permitida para el staging autorizado. |
| Reintento tras respuesta perdida | POST calcula SHA-256; si la reserva informa duplicado y ya existe la misma foto ready del mismo memorial/owner, devuelve 200 alreadyPresent=true. pending/deleting no se reportan como completados. |

**Límites:** el trigger y las RPC están versionados, no ejecutados contra PostgreSQL. Los locks, expiración, triggers concurrentes y comportamiento de Storage deben probarse en staging autorizado. Una llamada Storage externa que ya está en vuelo no puede ser cancelada ni cercada por PostgreSQL; los paths de publicación siguen aislados por UUID de intento. La migración 028 depende de la cadena 025/027, pero ninguna migración 023–028 se aplicó en esta tarea.

- El trigger 028 también protege identidad de filas de foto (memorial, propietario y tipo inmutables) y caption durante una reserva vigente; el worker de cleanup conserva su camino para filas ya en estado deleting.
- CI estático #50184863662: SUCCESS, 113 pruebas (commit 20f71fddd574657485dcc9ea489e9bd7e49ec5b7); la verificación final debe cubrir la última aserción agregada.

- **CI estático de cierre #50185390176: SUCCESS; 118 pruebas ejecutadas; commit validado c9c7c00795aaf482ef54804263fd2489d0a73f49.** La ejecución incluyó los contratos nuevos de reserva/publicación, lock order memorial→media, inmutabilidad y reintento por SHA-256. Sin Docker ni contenedores.


### Recuperación de publicación y limpieza — continuación Hito 036 (2026-12-17)

| Superficie | Control / resultado |
|---|---|
| DELETE publicación / revocación | Migración 029 serializa revocación con publicación por lock de memorial y elimina la reserva activa antes de cambiar visibilidad. Reintentos conservan revoked_at y evitan eventos duplicados. |
| POST publicación interrumpido | Si el proceso cae, la reserva expira; paths staged permanecen ocultos y 024 los recupera con lease. Si llega una revocación antes del wrapper final, 029 elimina la reserva y el wrapper antiguo no puede publicar. |
| Limpieza pública | Claim RPC con error explícito falla cerrado antes de Storage; completion requiere respuesta sin error y data === true. |
| Limpieza privada de galería paga | Completion requiere respuesta sin error y confirmación booleana; referencias/cola permanecen para retry cuando no se confirma. |
| Limpieza privada de previews reclamados | SELECT de metadata y DELETE se verifican; fallo de lectura no toca Storage, y fallo de DELETE no se cuenta como éxito ni elimina la evidencia DB. |

**Migración 029:** solo versionada, requiere 017/024/025; no aplicada. No se aplicó ninguna migración 023–029. Las pruebas añadidas son estáticas/mocks; no demuestran concurrencia real ni semántica de Storage.

- CI estático de cierre de esta continuación: #50186279476 — SUCCESS, 124 pruebas, commit validado ebb14a1fe5ec4e4e6ded7980098301f30dba76a1. Ejecución limitada a unittest de contratos/mocks; sin Docker ni contenedores. El registro final se vuelve a verificar en el commit documental posterior.


### Coordinación cross-bucket de galería paga — Hito 036

| Superficie | Control / resultado |
|---|---|
| Transición de foto paga a deleting | Migración 030 agrega trigger AFTER UPDATE OF upload_status; si existe una copia pública visible, la oculta mediante UPDATE public_visible=false y activa la cola/lease de migración 024. |
| Completion de limpieza privada | Migración 030 agrega trigger BEFORE DELETE; no permite borrar media_items en estado deleting mientras public_storage_path no sea NULL. El rollback transaccional conserva la fila de cola privada para reintento. |
| Worker público vs. privado | Si el privado llega primero, queda bloqueado por la referencia pública; el worker público elimina y confirma con lease, limpia la ruta y permite completar el privado. Si el público termina primero, el privado completa después. |
| Revocación / reemplazo | Las rutas existentes que cambian upload_status a deleting activan el mismo mecanismo; no se hace I/O de Storage dentro de PostgreSQL. |

**Migración 030:** solo versionada, requiere 024 y 027; NO aplicada. Contrato estático agregado. CI #50187023847 SUCCESS, 125 pruebas, commit de código a5bf13769f7239a6c9b973f9e1fcc8c0c9ef1e56. Sin ejecución real PostgreSQL/Storage; requiere staging autorizado. No aplicar 023–030 en este tramo.


### Reservas de fotos de vista previa — carga ambigua / Storage tardío

| Superficie | Control / resultado |
|---|---|
| Reserva nueva | Migración 031 agrega upload_status; filas existentes se inicializan ready y las nuevas reservas comienzan pending. |
| Confirmación upload | finalize_preview_photo_upload bloquea primero el borrador, valida que no esté vencido/reclamado/en cleanup o claim lease y cambia pending→ready. |
| Respuesta perdida / upload tardío | El catch no elimina metadata ni llama Storage remove; release_preview_photo marca deleting y conserva storage_path como tombstone para cleanup posterior. Si el RPC release también falla, pending sigue siendo una referencia durable. |
| Claim de preview | claim_preview_draft rechaza pending/deleting y solo copia ready; evita vincular una imagen cuya carga no se confirmó. |
| Recuperación | La limpieza de borradores vencidos conserva la espera de 15 minutos posterior a expires_at, elimina paths aún referenciados y después confirma por lease. La ruta de upload tiene maxDuration=300 s. |

**Migración 031:** solo versionada, requiere 009/026; NO aplicada. Contratos estáticos agregados. CI #50187780755 SUCCESS, 127 pruebas, commit e3e59986740b4b9341de67790af6185af968a954. No se aplicaron 023–031. El tiempo máximo real de Storage y el comportamiento de uploads que sobreviven al cierre HTTP no se verificaron en runtime; requiere staging autorizado. Una reserva ambigua ocupa el cupo hasta expiración/cleanup para priorizar integridad sobre reutilización prematura.


### Hito 036 — cargas gratuitas/pagas y recuperación de referencias Storage (2026-12-17)

| Superficie | Control / resultado |
|---|---|
| Preview anónimo (preview_draft_photos) | 031 reserva pending antes de Storage; finalización valida lock/leases; fallo deja tombstone deleting y cleanup de borrador vencido elimina paths referenciados. |
| Galería gratuita (media_items, order_id NULL) | Hallazgo corregido: antes subía a Storage y luego insertaba metadata, con remove best-effort en fallo; ahora 032 reserva pending antes de Storage, finaliza a ready y release pasa a deleting + cola. |
| Galería paga (media_items, orden aprobada) | Reserva transaccional 014, hash SHA-256, reemplazo y finalización; 027 conserva metadata/cola hasta Storage remove y completion token-fenced. |
| Respuesta perdida en reserva | La fila pending precede al upload; si la respuesta de reserva se pierde, no comienza Storage y el barrido stale-pending la recupera. |
| Respuesta perdida durante upload | La referencia pending ya existe; nunca se hace remove inline. El worker espera 15 min desde created_at, reclama con SKIP LOCKED y lease, y elimina el path antes de completion. |
| Respuesta perdida al finalizar | El handler consulta la fila ready por ID, owner, memorial, path y estado antes de decidir que falló; release solo afecta pending, no revierte una confirmación persistida. |
| Metadata sin objeto / objeto sin metadata | El camino normal no sube sin metadata previa. Si Storage falla, el tombstone conserva la ruta para cleanup; si release falla, el barrido pending recupera la reserva. No se añade un borrado por listado ciego de bucket. |
| Lease vencido / worker antiguo | Claim 027 vuelve a reclamar solo leases expirados y genera token nuevo; completion exige token vigente, path y media_id. Un worker obsoleto no puede borrar la referencia DB de un lease nuevo. |

**Migración 032:** supabase/migrations/032_free_photo_upload_reservations.sql, versionada únicamente; requiere 014 y 027. La cola compartida apunta a memorial-uploads y usa el worker existente. Los tests nuevos comprueban estáticamente reserva→upload→finalización, autorización por owner, tombstone y sweep bounded de pending >15 min.

**Límites:** CI estático/mocks no prueba Storage real, latencia/timeout del proveedor, semántica de remove para paths inexistentes ni fencing físico de una llamada Storage que sobreviva al lease. No aplicar migraciones 023–032 sin autorización explícita y validación de dependencias en staging.


### Inventario histórico Storage sin metadata — Hito 036 (2026-12-17)

| Bucket | Referencias autoritativas | Regla |
|---|---|---|
| memorial-uploads | media_items.storage_path | No mezclar con public_storage_path ni preview_draft_photos. |
| memorial-public | media_items.public_storage_path | Una referencia privada no acredita una copia pública. |
| memorial-preview-temp | preview_draft_photos.storage_path | Borradores reclamados/expirados conservan referencias hasta completar su flujo. |

Se incorpora workers/storage_orphan_inventory.py: inventario read-only por bucket, paginado y acotado, cruza paths exactos contra sus columnas fuente, exige edad mínima de 24 h y clasifica por separado objetos recientes o sin timestamp. Un error de consulta/listado aborta el inventario; no produce candidatos. El resultado es una lista de revisión, no una orden de borrado. El módulo no contiene remove/upload/delete.

**Leases:** 024 (público), 026 (preview) y 027 (privado) reclaman con SKIP LOCKED, renuevan token al recuperar lease expirado y condicionan completion al token vigente. La repetición de Storage remove tras respuesta perdida es idempotente; metadata/cola se conservan hasta completion confirmado. Contratos estáticos inspeccionan estas condiciones.

**Límite:** la clasificación no prueba propiedad física del objeto ni elimina objetos. Objetos sin timestamp, inventarios incompletos, paths inesperados y referencias no consultables quedan fuera de candidatos. Cualquier borrado histórico requiere revisión humana, evidencia y procedimiento de cuarentena separado por bucket. Ninguna operación remota se ejecutó.


### Hito 036 — inventario Storage, referencias cruzadas y cuarentena (2026-12-17)

| Control | Resultado de auditoría estática |
|---|---|
| Inventario por bucket | Cada bucket consulta solo su columna autoritativa; paths privados no acreditan copias públicas y viceversa. |
| Carpetas y paginación | El recorrido reconoce entradas carpeta (id nulo), desciende por prefijos y pagina cada nivel. El mock de CI reproduce esa respuesta y cubre 501 objetos anidados. |
| Metadata ambigua | Error de consulta, forma inesperada o referencia no nula no string aborta fail-closed. Timestamp ausente/inválido queda indeterminado. |
| Cuarentena | No existe cuarentena automática, movimiento ni borrado en el inventario. El reporte declara deletion_performed=false y quarantine_performed=false. Una futura cuarentena requiere flujo separado, aprobación, registro de origen/destino y verificación de referencias por bucket. |
| Workers anteriores | 024/026/027 conservan claim por lote, token nuevo al recuperar lease vencido y completion condicionado por token. Mantienen referencia/cola ante error o respuesta de completion ambigua; el retry repite remove. |

**Verificación:** se corrige el mock de listado (antes omitía carpetas intermedias y provocaba un IndexError artificial). Se agregan contratos para carpetas anidadas, paginación >500, aislamiento privado/público, metadata malformada y workers legacy. CI estático de este commit pendiente. Sin inventario real ni llamadas remotas.


**Seguimiento CI:** #50189534337 ejecutó 139 pruebas; única falla por nombre esperado distinto al error constante real del worker pago. Se corrige la aserción; el flujo de producción ya conserva la cola y deja que expire el lease.

- **CI estático final #50189644160: SUCCESS — 139 pruebas; commit de código/contratos validado 4e16e7b4b58729568f9bfd70ee0c3db259f13401.** Suite unittest de mocks/contratos; sin runtime, contenedores ni operaciones remotas.


### Hito 036 — reservas activas, objetos staged y duración máxima (2026-12-18)

| Control | Hallazgo / cierre |
|---|---|
| Publicación staged | `stage_memorial_publication_media_path` persiste la ruta oculta en `media_items.public_storage_path` antes del upload público. El inventario de `memorial-public` usa esa columna, por lo que no clasifica el objeto staged como huérfano mientras la referencia siga vigente. |
| Aislamiento de intentos | La ruta incluye memorial, media y UUID de intento; upload usa `upsert:false`. Un worker antiguo no puede borrar la ruta de un intento posterior. |
| Duración de solicitud | Hallazgo: la ruta de publicación no declaraba `maxDuration`, a diferencia de los endpoints de fotos. Se agrega límite explícito de 300 s, inferior a la reserva de 900 s y al período de gracia/lease de 15 min de cleanup. |
| Workers más lentos que el lease | La finalización SQL exige el token vigente. Si el lease fue recuperado, el token viejo no puede limpiar metadata; el worker no informa éxito cuando completion devuelve false/error. La ruta por intento evita colisión con una publicación nueva. |
| Reconciliación histórica | Se agrega prueba: staged path referenciado no es candidato; si una ruta vuelve a aparecer después de completion y queda sin referencia, el inventario la vuelve a mostrar como candidata histórica (edad mínima 24 h). |

**Alcance:** auditoría estática y mocks. No se ejecutó Storage real, ni se inspeccionaron reservas remotas. Migraciones 023–032 permanecen sin aplicar.

**CI estático de cierre:** #50191092172 — SUCCESS, 142 pruebas. La etapa ejecutada fue `python -m unittest` de contratos estáticos; no inició Docker, contenedores, build, E2E real, pgbench ni conexiones remotas.

## Hito 036 — recuperación de uploads staged después del vencimiento de reserva (2026-12-17)
- **Riesgo corregido en código versionado:** 024 podía reclamar una ruta staged al vencer su gracia inicial, coincidente con la reserva de 025; el claim no excluía reservas activas.
- **Migración 033 (NO aplicada):** el claim excluye memoriales con reserva vigente. El staging fija cleanup_next_attempt_at al menos a reservation.expires_at + 15 minutos.
- **Fencing:** las rutas usan UUID por intento y completion exige el token actual. Workers con token antiguo no pueden completar un lease recuperado ni afectar la ruta de otro intento.
- **Respuesta perdida durante remove:** si Storage elimina pero falla la confirmación DB, la referencia/lease se conservan; al expirar se reclama con token nuevo y se repite remove antes de limpiar metadata.
- **Límite no resuelto:** PostgreSQL no puede cancelar/cercar una llamada Storage iniciada. Una carga que sobreviva al margen podría reaparecer; el inventario histórico read-only es detección secundaria. Prueba definitiva requiere staging autorizado.
- Validación exclusivamente estática/mocked. Migración 033 requiere 024 y 025, no aplicada; sin Supabase remoto, Storage real, Render, build, E2E ni pgbench.
## Hito 036 — remove con respuesta perdida y coordinación de revocación (2026-12-18)
- **Orden de locks:** reserva/staging/publicación 025 y revocación 029 serializan primero el memorial. Revocación elimina la reserva antes de ocultar media; staging valida intento y reserva bajo el mismo orden. El claim 033 excluye reservas aún vigentes.
- **Storage remove con respuesta perdida:** el worker puede haber eliminado el objeto aunque reciba timeout. Conserva la referencia, libera lease con backoff y repite remove en el siguiente claim. El path por UUID de intento es inmutable; repetición sobre el mismo path es idempotente.
- **Completion con respuesta perdida/false:** no se reporta removed; el worker mantiene evidencia de retry. Si completion sí se confirmó en DB pero la respuesta se perdió, el estado persistido puede ya estar limpio; si no se confirmó, el lease expira y la ruta se vuelve a reclamar. El inventario histórico detecta reapariciones sin referencia al superar edad mínima.
- **Tests nuevos:** mock de side-effect remoto seguido de respuesta perdida y retry; mock de completion ambiguo; contrato de orden revocación→ocultamiento y exclusión de reserva activa.
- **Límite:** estática/mocked no valida la semántica real de Storage ni PostgreSQL. Migraciones 023–033 sin aplicar; no se ejecutaron operaciones remotas.

**CI estático de este subtramo:** #50192634621 — SUCCESS, 147 pruebas (`unittest` de contratos/mocks). Validó el escenario Storage remove ejecutado con respuesta perdida, retry idempotente, respuesta ambigua de completion y coordinación de revocación. Sin Docker/containers, build, E2E real, pgbench, migraciones aplicadas, Supabase remoto, Storage real ni Render.


### Hito 036 — inventario histórico, timestamps y paginación (subtramo siguiente)
- Auditoría de `workers/storage_orphan_inventory.py`: el inventario histórico recibía `created_at` o `updated_at` con prioridad fija a `created_at`. Un objeto que reapareciera/reemplazara bajo la misma clave y tuviera `created_at` antiguo pero `updated_at` reciente podía clasificarse prematuramente como candidato. Se corrige usando el timestamp más reciente válido entre ambos; si alguno de los timestamps presentes es inválido, la edad queda desconocida y no genera candidato.
- Las respuestas de página con `data=None` se trataban como listas vacías por `or []`, ocultando una lectura incompleta. Ahora metadata DB y páginas Storage deben devolver una lista explícita; de lo contrario el inventario falla cerrado.
- Paginación: se conserva el recorrido paginado de 500 filas/objetos y carpetas anidadas. El reporte declara expresamente `snapshot_consistent=false`: las páginas offset de DB/Storage no constituyen una instantánea transaccional frente a altas/bajas concurrentes. El resultado sigue siendo revisión manual, no autoriza borrado ni cuarentena automática.
- Cotejo de referencias: cada bucket mantiene su propio mapa de columnas (uploads → `media_items.storage_path`; public → `media_items.public_storage_path`; preview → `preview_draft_photos.storage_path`). No se mezclan rutas entre buckets.
- Cotejo workers/migraciones 024/026/027: cleanup público, previews temporales y fotos pagas reclaman con tokens nuevos al recuperar leases vencidos; completion/release exige el token vigente. La eliminación de Storage con respuesta perdida conserva la referencia/cola y permite retry idempotente; completion ambiguo no se contabiliza como éxito. No se detectó otro defecto de producción demostrable en esos flujos durante este subtramo.
- Tests estáticos añadidos: objeto reaparecido con `updated_at` reciente, respuesta de página nula, declaración de consistencia no-snapshot y fencing de tokens antiguos en 024/026/027.
- Límites: no se ejecutaron operaciones contra Storage ni PostgreSQL; los tests usan dobles. No se demuestra consistencia de listado del proveedor ni comportamiento real bajo mutación concurrente. Inventario exclusivamente read-only.


## Hito 036 — inventario histórico y paginación (subtramo)
- Se exige timestamp de actividad más reciente entre `created_at` y `updated_at`; timestamp inválido o página sin lista explícita => edad desconocida/error fail-closed, nunca candidato por defecto.
- Paginación offset (500) recorre carpetas y páginas, pero no representa snapshot estable ante mutaciones concurrentes. El reporte declara `snapshot_consistent=false` y es estrictamente de revisión manual; prohibido automatizar borrado/cuarentena desde sus candidatos.
- Referencias cruzadas aisladas por bucket: `memorial-uploads`, `memorial-public`, `memorial-preview-temp`. Workers 024/026/027 preservan fencing por token nuevo y completion con token vigente.
- Tests estáticos añadidos para timestamp de reaparición, página nula, no-snapshot y rechazo de token antiguo. Validación limitada a mocks/contratos; sin Storage/DB real ni migraciones aplicadas.


### Hito 036 — fail-closed de metadata de previews y consistencia concurrente
- Hallazgo confirmado en `workers/preview_cleanup.py`: la consulta de `preview_draft_photos` convertía `data=None` en lista vacía mediante `or []`. En una respuesta ambigua sin error explícito podía completar y eliminar el borrador sin haber quitado objetos Storage, perdiendo referencias a objetos huérfanos.
- Corrección: la RPC de claim y las lecturas de metadata deben devolver listas explícitas; cada fila y cada `storage_path` se validan antes de llamar a Storage o completar. Metadata nula/malformada no completa el lease; la expiración permite recuperación segura. La lectura de remanentes de borradores ya reclamados también valida lista, filas y rutas antes de borrar.
- Tests nuevos: metadata de fotos nula, ruta malformada y metadata de remanentes nula; se comprueba que no se ejecute Storage remove ni completion. Se añadió cobertura de timestamp `updated_at` inválido y del carácter no-snapshot de la paginación offset.
- Consistencia concurrente: DB range(offset) y Storage list(offset) pueden omitir/repetir filas si hay inserciones/borrados entre páginas. La API de Storage no ofrece snapshot/cursor transaccional en este worker. Se mantiene explícitamente `snapshot_consistent=false`; los candidatos son revisión manual solamente, no autorización de borrado. No se inventa una garantía de consistencia que el proveedor no ofrece.
- Workers 024/026/027: los claims usan `SKIP LOCKED`, leases acotados y tokens nuevos; completion/release valida token vigente. Una respuesta ambigua de Storage/completion conserva referencias/cola y se recupera por lease/reintento. No se aplicaron migraciones ni se contactó Storage real.


### Verificación CI estática — subtramo metadata de previews
- CI GitHub Actions #50195996236: SUCCESS; `workers.tests.test_container_runtime.DockerRuntimeStaticContractTests`, `test_public_storage_cleanup`, `test_preview_cleanup`, `test_paid_photo_cleanup`, `test_storage_orphan_inventory` y `test_api_authorization_contract`; 156 pruebas, 0 fallos.
- El run validó el commit de código `38c0b8741f768bc0d8aaf1cbc9019e7ab9c4cdcc`. El commit documental/CI posterior solo amplía el comentario del workflow estático; no modifica código de producción.
- Único workflow disparado: `Docker runtime contract checks (no container execution)`. No se iniciaron workflows de aplicación, PostgreSQL/containers, Render ni despliegues.
- No se aplicaron migraciones 023–033; no se ejecutó Docker, contenedores, build, E2E real, pgbench, Supabase remoto ni Storage real.


### Hito 036 — respuestas ambiguas de Storage y RPC en workers (2026-12-17)
- Hallazgo confirmado en workers 024/027: `claim.data or []` convertía una respuesta RPC nula en lote vacío válido. Ahora los workers público y privado exigen una lista explícita y rechazan filas no diccionario antes de acceder a campos.
- Hallazgo confirmado en workers 024/026/027: `Storage.remove` sin error pero con `data=None` no acredita resultado. Los tres workers ahora requieren una lista explícita de resultados antes de completar leases; en los flujos con lease, una respuesta no confirmada conserva metadata/cola y libera el lease con el token actual cuando corresponde. El retry vuelve a intentar el mismo path inmutable.
- En previews reclamados, metadata relacional ausente ya no se interpreta como lista vacía; la eliminación de metadata requiere respuesta de lista explícita después del remove. La operación sigue siendo idempotente y no declara limpieza confirmada con respuesta ambigua.
- Tests estáticos agregados para claim nulo público/privado, remove nulo en los tres buckets y metadata relacional faltante en remanentes reclamados.
- No se modificaron migraciones 024/026/027: claims, expiración/rotación de tokens, locks SKIP LOCKED y fencing de completion/release permanecen como contratos versionados. No se ejecutaron pruebas contra PostgreSQL ni Storage reales.
- El inventario histórico conserva aislamiento de referencias por bucket, timestamps de actividad, límites de paginación y declaración no-snapshot; las mutaciones concurrentes pueden omitir/repetir filas, por lo que sus candidatos siguen siendo exclusivamente de revisión manual.
- Validación exclusivamente CI estático. Sin migraciones 023–033, Docker/containers, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.


### Verificación CI — respuestas ambiguas de Storage/RPC
- Commit de código y tests: `0ab7e647492904ea310b155d298936d9ba263539`.
- CI estático #50197479915: SUCCESS; 162 pruebas, 0 fallos. Ejecutó exclusivamente `Docker runtime contract checks (no container execution)`, con `python -m unittest` sobre contratos estáticos y dobles.
- En el commit se disparó únicamente ese workflow estático. No se dispararon workflows de aplicación, PostgreSQL/containers, Render ni despliegues.
- No se aplicaron migraciones 023–033; no Docker, contenedores, build, E2E real, pgbench, Supabase remoto ni Storage real.


### Hito 036 — carreras de cargas tardías, leases recuperados y huérfanos (2026-12-17)
- Hallazgo demostrado en rutas de fotos pagas y gratuitas: el catch convertía una reserva `pending` en `deleting` y encolaba el path inmediatamente. La barrera de 15 minutos de `claim_paid_photo_storage_cleanup` solo protegía reservas que seguían `pending`; al liberar explícitamente se saltaba esa espera. Un upload HTTP de hasta 300 s con respuesta ambigua podía seguir finalizando mientras el worker ya había borrado el objeto y completado el lease.
- Corrección versionada en migración nueva 034 (no aplicada): ambas RPC de release conservan el tombstone y difieren `next_attempt_at` al menos 15 minutos desde la liberación. La claim 027 solo toma filas cuyo `next_attempt_at <= clock_timestamp()`. El retraso supera `maxDuration=300` de la ruta; es una ventana de recuperación, no una garantía sobre semántica/cancelación del proveedor externo.
- En la ruta de vinculación de previews, cada destino de copia se agrega a la lista de compensación ANTES de llamar a Storage. Si la respuesta del upload es ambigua, el catch intenta quitar también ese path de intento único; no afecta paths de otras vinculaciones. Si la compensación falla o el proveedor materializa una escritura después del remove, el inventario histórico puede detectar el objeto sin referencia; sigue siendo revisión manual y nunca borra automáticamente.
- Leases 024/026/027: la rotación de token y el fencing evitan que un worker antiguo complete/libere metadata de una reclamación nueva. Los remove repetidos son idempotentes sobre paths inmutables por intento. El token no cancela una petición Storage ya iniciada; la ventana de gracia y la revisión del inventario mitigan, pero no prueban, esa semántica externa.
- Inventario huérfano: referencias por bucket siguen separadas; objeto tardío sin referencia aparece primero como `young_unreferenced` y solo pasa a candidato de revisión manual tras superar el umbral temporal. La paginación continúa siendo no-snapshot. No se habilita borrado/cuarentena automática.
- Limitación explícita: la copia de destino del claim de preview no tiene una tabla durable de transferencias antes de que `claim_preview_draft` cree `media_items`. Se mitiga registrando todo intento para compensación y con inventario histórico; una escritura materializada después de una compensación fallida requiere revisión manual. No se afirma que el worker actual pueda reconstruir una referencia transaccional que nunca se persistió.
- Tests estáticos nuevos: release pagado/gratuito difiere elegibilidad 15 minutos; worker claim respeta `next_attempt_at`; ruta de claim registra el path antes de upload; objetos tardíos no referenciados en los tres buckets permanecen solo en revisión manual.
- No se alteraron migraciones 023–033 ni se aplicaron migraciones. 034 queda versionada pendiente de autorización. No Docker, contenedores, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.


### Verificación CI — recuperación de cargas tardías (2026-12-17)
- Commit de código, migración versionada 034 y tests: `e3285da9bef20ba97b3e7e18f6813ba9c43c27a8`; ajuste de aserción estática del inventario: `48be64ba2e73f56fd796474a1eb56051ee927aae`.
- CI estático #50198210954: SUCCESS; 165 pruebas, 0 fallos. Ejecutó únicamente `Docker runtime contract checks (no container execution)`; no inició Docker ni contenedores.
- El primer CI estático #50198089768 falló por una aserción nueva que esperaba un campo `review_only` por bucket que el contrato del inventario no expone. Se corrigió el test para verificar el contrato real (`deletion_performed=false`, `consistency=best_effort_non_snapshot_review_only`); el siguiente CI pasó con 165 pruebas.
- Advertencia de alcance: por el patrón de rutas del workflow `.github/workflows/preview-tests.yml`, el cambio de la ruta de claim disparó también CI #50198089779 (`Anonymous preview, commercial landing and partner portal checks`), que completó SUCCESS con `npm install`, TypeScript strict check, `npm run test:preview` y ESLint. No ejecutó build, E2E real, Docker, migraciones, PostgreSQL, Supabase remoto, Storage real ni despliegue. Fue un disparo automático no previsto; no se inició manualmente.
- No se dispararon workflows de PostgreSQL/containers, Render ni deploys. La migración 034 permanece versionada sin aplicar; migraciones 023–033 no fueron modificadas ni aplicadas.


### Hito 036 — auditoría 034 frente a 027/032: releases repetidos y leases activos
- Se contrastó la migración 034 con la cola 027 y las reservas/release de fotos gratuitas de 032. No se encontró un defecto SQL demostrable que justifique cambiar la lógica versionada.
- Los releases 034 actualizan `next_attempt_at` con `greatest(..., now + 15 minutes)` únicamente cuando `lease_token is null`; no limpian ni sustituyen un token activo. La claim 027 exige vencimiento de `next_attempt_at` y lease ausente/expirado, y genera token nuevo. El release del worker 027 exige el token reclamado, por lo que un release tardío no puede modificar la fila reclamada con otro token.
- Release repetido de pago: la transición `pending -> deleting` es condicional y el segundo intento no vuelve a encolar ni reprogramar. Release gratuito: si la transición ocurre, encola y aplica la gracia; si ya está `deleting`, responde idempotentemente sin tocar `next_attempt_at` ni el lease.
- Se reforzaron tests estáticos para fijar esos contratos, incluida la protección de leases activos y el due-time. Son comprobaciones de fuente SQL; no simulan bloqueos, interleavings ni transacciones PostgreSQL reales.
- La revisión de filtros confirma que los cambios se limitan a `workers/tests/test_paid_photo_cleanup.py` y documentación; el único workflow por rutas afectadas es `docker-runtime-contract.yml`, cuyo job ejecuta unittest estático y no inicia contenedores. No se modifican rutas de aplicación ni archivos alcanzados por `preview-tests.yml`.
- La limitación de transferencias de claim de previews sigue abierta: no existe metadata durable de transferencia antes de crear `media_items`; los intentos se compensan por paths únicos y el inventario detecta huérfanos solo para revisión manual. No se afirma recuperación transaccional de una transferencia no registrada.
- No se modificó ni aplicó ninguna migración (023–034). Sin Docker/containers, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.


### Hito 036 — metadata durable para transferencia de claim de previews
- Se verificó el CI estático anterior #50199217619: SUCCESS; job único `docker-runtime-contract`, pasos de checkout/setup Python y unittest estático completados. No inició contenedores.
- Auditoría de la ruta de claim: cada destino es UUID/ID derivado del memorial nuevo y se agrega a `destinations` antes del upload; `upsert:false` impide sobrescritura. Si el RPC de claim tiene resultado ambiguo, `safeToCompensate=false` y se consulta `preview_drafts`; ante error de reconciliación se conservan los objetos privados. Esto evita pérdida por borrar ante commit incierto.
- Hallazgo residual confirmado: el listado de destinos existe solo en memoria del proceso antes de completar `claim_preview_draft`. La migración 026 crea `media_items` dentro de la transacción final, después de que la ruta ya copió los objetos a Storage. Si el proceso termina abruptamente antes de esa transacción, no hay journal durable para descubrir con certeza cada destino intentado; el inventario de Storage solo puede reportar objetos no referenciados como candidatos de revisión, sin asociarlos con seguridad a un claim.
- No se implementó una migración parcial de journal ni se alteró la ruta: una solución real requiere una migración nueva versionada y un protocolo coordinado (crear intento + registrar cada destino antes del upload; finalizar claim y convertir journal en referencias `media_items` atómicamente; lease/fencing y reconciliador para intentos expirados; compensar únicamente después de comprobar que el memorial no quedó committed). Tocar la ruta dispararía `preview-tests.yml`, que instala dependencias y ejecuta TypeScript/tests/lint, incompatible con la instrucción de ejecutar exclusivamente CI estático. Se priorizó no disparar ese workflow ni dejar un backend de journal sin integración.
- Se añadieron tests estáticos que fijan la conservación de objetos ante resultado ambiguo y documentan explícitamente que todavía no existe journal durable antes del Storage copy. No se presenta esa prueba como solución del hueco.
- Los filtros inspeccionados: los cambios de test Python y docs activan solo `docker-runtime-contract.yml`; `preview-tests.yml` no incluye esos paths. No se tocaron rutas ni workflows.
- No se aplicaron migraciones 023–034; no se creó ni aplicó migración 035. Sin Docker/containers, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.

- CI #50199380012 detectó un defecto en la nueva aserción estática: la normalización de espacios no contemplaba el salto de línea entre `.from()` y `.select()`. Se ajustó el patrón para reflejar el formato real de la ruta; no era un fallo de la aplicación ni de la lógica de claim. Se reejecuta el workflow estático.


### Hito 036 — diseño transaccional del journal de claim de previews (evaluación, sin integración de rutas)
- CI de base verificado: #50199447336 SUCCESS; job único `docker-runtime-contract`, incluidos los tests unittest estáticos.
- Se releen Prompt Maestro v6, Historial Maestro y matriz de seguridad; se inspeccionan los filtros completos de `docker-runtime-contract.yml` y `preview-tests.yml`. El segundo incluye `src/app/api/preview-drafts/**`; cualquier integración real en `claim/route.ts` ejecutaría npm install, typecheck, tests de aplicación y lint, expresamente fuera del alcance permitido. No se toca esa ruta ni se crea una migración journal inerte.
- Diseño propuesto para una futura implementación coordinada:
  1. `preview_claim_transfers`: PK UUID de intento; FK a draft; token de claim único; usuario autenticado; memorial UUID reservado; estado `preparing|committed|aborting|quarantined|cleaned`; lease token/expiry, generation monotónica, timestamps y resultado. Restricción de un solo intento activo por draft; unicidad del token y del memorial.
  2. `preview_claim_transfer_items`: PK (attempt_id, photo_id), FK a foto; source path capturado; destination path inmutable y UNIQUE; MIME/tamaño esperados; estado `reserved|uploading|uploaded|referenced|delete_pending|deleted|ambiguous`; timestamps y checksum solo si existe un checksum confiable del objeto. No aceptar paths arbitrarios: SQL los deriva de owner/memorial/photo/extension y verifica ownership y extensión contra metadata.
  3. RPC de reserva bloquea `preview_drafts FOR UPDATE`, valida token_hash, claim lease vigente y ausencia de cleanup lease, crea intento y snapshot de fotos `ready`. RPC por destino registra durablemente el path ANTES de llamar Storage; repetición con misma clave/datos es idempotente y cualquier cambio de path/owner/metadata se rechaza. Upload usa `upsert:false`.
  4. RPC de confirmación de cada destino exige attempt ID + lease token + generation vigentes y transición monotónica. Una respuesta Storage ambigua no se marca `uploaded`: queda `ambiguous` y se reconcilia consultando el objeto exacto y validando owner/path/metadata. Si la evidencia es insuficiente, conservar en cuarentena; no borrar por inferencia.
  5. RPC final de claim ejecuta en una transacción: lock de draft e intento; valida usuario, memorial reservado, fencing/lease, que cada item esté confirmado y el snapshot íntegro; inserta memorial y `media_items` desde journal; actualiza draft claimed y journal `committed`; limpia lease. Todo o nada. La repetición devuelve el mismo memorial solo al mismo usuario/attempt; otros usuarios reciben conflicto.
  6. Reconciliador reclama intentos vencidos con `FOR UPDATE SKIP LOCKED` y nuevo lease/generation; token viejo no puede marcar, finalizar, liberar ni borrar. Comprueba primero si el claim está committed y si el path está referenciado por `media_items` o por otro intento activo. Nunca borra referencias committed/activas.
  7. Para abortar, primero transición durable a `aborting` y fencing de workers antiguos. Los destinos ambiguos se conservan en `quarantined` hasta poder probar que no hay upload tardío pendiente y que el objeto exacto no es referenciado. Storage y PostgreSQL no comparten transacción: una lectura "no existe" antes de que una petición upload en vuelo termine no es prueba suficiente para borrar/reconciliar; se requiere ventana de seguridad, re-verificación y, si no hay garantía de finalización del request, retención/manual review. No se promete atomicidad distribuida inexistente.
- Hallazgo de arquitectura: un journal SQL solo no resuelve por sí mismo la carrera entre un request Storage en vuelo y una limpieza posterior. Para no borrar objetos válidos, los intentos ambiguos no pueden tratarse como huérfanos automáticos; la política inicial debe ser fail-closed/quarantine.
- Decisión en este turno: no crear migration 035 ni modificar rutas. El diseño solo es seguro cuando la ruta registra el intento/destinos antes de cada upload y finaliza por el nuevo RPC; sin esa integración el journal no observaría los objetos reales. Se añadieron tests estáticos que bloquean una migración aislada sin integración y fijan el orden actual de referencias.
- Cambios limitados a `workers/tests/test_preview_cleanup.py` y los tres documentos. Esos paths disparan solo `docker-runtime-contract.yml`; `preview-tests.yml` no incluye tests Python ni docs. Ningún workflow no estático fue habilitado ni ejecutado.
- No se aplicaron migraciones 023–035. Sin Docker, contenedores, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.


### Hito 036 — auditoría profunda de leases y journal durable de claim
- Se verificó desde el commit anterior el CI #50199630589: SUCCESS; job `docker-runtime-contract` y paso de pruebas estáticas completos.
- Se releen Prompt Maestro v6, Historial Maestro y matriz de seguridad. Se inspeccionan filtros completos de `docker-runtime-contract.yml` y `preview-tests.yml` antes de editar. Los cambios permitidos (test Python + docs) activan únicamente el workflow estático.
- Auditoría del protocolo existente:
  - `reserve_preview_draft_claim` guarda un UUID como fencing token y un vencimiento fijo de 15 minutos. El RPC final compara token y expiración; esto protege la mutación SQL contra un intento viejo después de que otro claim adquirió un token nuevo.
  - No hay heartbeat/renovación del claim lease ni generación monotónica durable. El UUID da unicidad práctica, pero no identifica una secuencia auditable de intentos ni permite reconciliar cada destino creado.
  - La ruta genera un `memorialId` nuevo por intento y deriva destinos únicos; el inventario de destinos (`destinations`) solo vive en memoria. No hay tabla durable de intentos/items ni RPC previo al Storage para registrar cada destino.
  - La ruta hace compensación de los destinos al recibir fallos de upload/RPC. Si el proceso muere, no queda lista durable para reconciliar. Si Storage informa un error ambiguo y una escritura remota puede finalizar después de la compensación, el objeto puede reaparecer sin referencia. La capa SQL no puede cancelar ni cercar una operación Storage ya enviada.
  - `claim_preview_draft` inserta memorial y `media_items` atómicamente y consume el lease en una transacción. Es una buena frontera SQL, pero no incluye la fase Storage previa y no hace atómica la operación distribuida.
  - La expiración del lease permite un nuevo intento mientras un request remoto antiguo podría seguir ejecutándose. Un token viejo impide finalizar el claim, pero no impide que el proveedor Storage complete un upload previamente aceptado.
- Conclusión: una migración aislada no resuelve el defecto. Para registrar destinos antes de Storage, la ruta debe reservar attempt/item y confirmar cada paso; para que sea durable y útil, la finalización debe aceptar attempt ID y generación y reconciliar con la misma identidad. Sin cambios coordinados en `src/app/api/preview-drafts/**`, la migración sería un journal ciego/inutilizado.
- La implementación completa requiere: (a) tabla de attempts con draft, usuario, memorial reservado, estado, lease token, generation monotónica, timestamps; (b) tabla de items con photo FK, source path snapshot, destination derivado e inmutable, MIME/size y estado monotónico; (c) RPC idempotentes reserve/register/ack/finalize/abort; (d) claim SQL final que consume snapshot completo y crea memorial+media_items+commit journal atómicamente; (e) reconciliador con SKIP LOCKED, lease/generation nueva y comprobación de referencias; (f) estado quarantine para operaciones Storage ambiguas. Los destinos deben registrarse ANTES de cada upload y usar upsert=false.
- Restricción distribuida esencial: lease/generation solo cerca operaciones SQL futuras; no cancela requests Storage en vuelo. Un objeto ausente observado durante una request todavía activa no puede declararse eliminado. Para objetos ambiguos se necesita una ventana conservadora de retención y re-verificación; cuando no exista una prueba fiable de fin de request, cuarentena/revisión manual, nunca borrado automático inferido.
- Decisión: detener implementación antes de crear migración versionada, porque la integración exige cambiar la ruta y eso dispararía `preview-tests.yml` (npm install, typecheck, test:preview y lint), prohibido en esta ejecución. No se tocó ninguna ruta ni se disparó workflow no estático. Se amplían tres pruebas estáticas sobre token/lease sin generation, ausencia de inventario durable y dependencia de la ruta.
- No se aplicaron migraciones 023–035. Sin Docker, contenedores, build, E2E real, pgbench, Supabase remoto, Storage real ni Render.

- El CI inicial #50199816793 falló por dos errores de forma en las aserciones nuevas, no por defectos de la aplicación: el SQL usa `claim_lease_expires_at=` sin espacios alrededor de `=`, y la reserva se invoca mediante `admin.rpc`, no `userClient.rpc`. Se corrigieron ambas expectativas para que reflejen el código real; se vuelve a ejecutar solo el workflow estático.


## Hallazgo residual — cargas Storage tardías frente a cleanup (2026-12-18)
- Workers 024/026/027 ejecutan operaciones de eliminación. Sus respuestas tardías no recrean objetos; el token de lease solo cerca las mutaciones SQL y no cancela requests remotas.
- La migración 027 barre pending después de 15 minutos. maxDuration=300 en la ruta no garantiza que una operación Storage ya aceptada no se materialice después. En ese caso puede aparecer un objeto sin metadata tras completar cleanup.
- Los paths por UUID/intento impiden que el objeto tardío sobrescriba una carga nueva o vuelva a asociarse a otro registro. El impacto residual es un huérfano; en memorial-public podría existir un objeto público no enlazado. El inventario read-only por bucket lo detecta después de >=24 h con timestamp fiable y lo deja para revisión manual.
- No automatizar borrado de objetos ambiguos ni afirmar que un lease SQL resuelve el ciclo de vida de una request Storage en vuelo. Falta una garantía de duración máxima del proveedor y un tombstone/reconciliador duradero para intentos de carga expirados.
- Verificación del ajuste de contrato estático: CI #50200278428 SUCCESS, 175 pruebas; solo unittest estático, sin Docker ni contenedores.


### Addendum — restauración IA de fotografías (2026-12-18)
- Se agrega `POST /api/ai/restore-photo` al inventario: sesión autenticada, propiedad del memorial y foto, borrador privado, pago y plan verificados, consentimiento literal `true`, origen privado y límite binario de 5 MiB.
- La ruta solo devuelve una vista restaurada temporal en memoria HTTP; no modifica Storage ni la fila original. El usuario puede descargar el original y, si acepta el resultado, reemplazarlo usando el endpoint existente de galería, que conserva la limpieza privada reintentable.
- El endpoint externo se configura como URL HTTPS de Hugging Face Inference Endpoint dedicado (`*.endpoints.huggingface.cloud`). El servidor no permite URLs arbitrarias; el token es opcional para endpoints públicos y permanece solo en servidor. Sin endpoint/modelo configurado, la función falla cerrada y la original permanece intacta.
- La matriz y los contratos estáticos pasan de 35 a 36 rutas; se incorpora cobertura de body limit y autorización/consentimiento de restauración.
- Límite: no se configuró token/endpoint ni se llamó al proveedor; la restauración real no está operativa hasta que se despliegue/configure un endpoint compatible con GFPGAN o CodeFormer y se valide su licencia para uso comercial. No se modificó ni aplicó ninguna migración.


### Addendum — consentimiento y cuota durable de restauración IA
- La migración versionada 035 registra cada intento consentido en `photo_restoration_requests`, con versión de texto, usuario, memorial, foto, modelo, timestamps y estado; no guarda imagen, path, IP ni payload del proveedor.
- RPC `begin_photo_restoration_request`: valida consentimiento literal/versionado, propiedad del memorial y foto ready, orden paga; serializa por usuario con advisory lock y limita a cinco intentos efectivos por usuario en ventana móvil de una hora. Los rechazos por cuota también quedan auditados.
- RPC `finish_photo_restoration_request`: transición controlada de processing a completed/failed, con códigos de fallo allowlist. Tabla sin acceso directo; funciones disponibles solo para service_role.
- La ruta registra antes de enviar bytes al proveedor y finaliza el evento antes de devolver la vista restaurada. Si no puede persistir el inicio o la cuota está agotada, no llama al proveedor.


### Addendum Hito 036 — transferencia durable del claim de previews (migración 036)
- `preview_claim_transfers` y `preview_claim_transfer_items` registran intento, usuario, memorial reservado, generación monotónica, snapshot de fotos, source path y destination path inmutable antes de cualquier upload permanente.
- La ruta invoca begin → mark uploading → Storage upload (upsert:false) → ack → finalize. La finalización SQL bloquea draft e intento en orden consistente y crea memorial, referencias `media_items`, marca draft claimed y journal committed dentro de una sola transacción.
- La ruta ya no elimina destinos de `memorial-uploads` por compensación. Fallos o respuestas ambiguas se preservan como `quarantined`; una generación nueva cerca las confirmaciones anteriores. No se promete cancelación de una petición Storage ya enviada ni se borran objetos por una lectura de ausencia.
- La tabla no expone acceso directo; las RPC de preparación/ack/cuarentena son service_role-only; la finalización es authenticated y verifica `auth.uid()`. La RPC legacy `claim_preview_draft` queda revocada para evitar omitir el journal.
- Migración 036 versionada y NO aplicada remotamente.


### Hito 036 — inventario de cuarentena del claim (solo lectura)
- Fuente: `preview_claim_transfers` filtrada por estado `quarantined`; detalle agregado desde `preview_claim_transfer_items`.
- Permisos: requiere cliente DB con capacidad de lectura de las tablas privadas (service_role en el worker); el inventario no concede ni modifica permisos.
- Efectos: SELECT paginado únicamente. Sin Storage API, INSERT/UPDATE/DELETE, cambios de lease, cuarentena ni limpieza.
- Respuesta: conteos por estado, generación, edad y consistencia del snapshot; omite IDs de usuario/memorial y rutas de Storage.
- Seguridad: fallo cerrado ante error, respuesta nula, timestamp o estado inválido; máximo 10.000 transferencias por ejecución. El reporte es no destructivo y no constituye autorización para borrar.


### Hito 036 — reconciliación de destinos de claim en cuarentena (SQL read-only)
- Tablas de lectura permitidas: preview_claim_transfers, preview_claim_transfer_items y media_items (columna storage_path).
- Método: SELECT paginado y consultas IN en lotes de hasta 500 destinos; máximo 10.000 transferencias y tres items por transferencia.
- Resultado: conteos agregados de destinos con referencia SQL visible y sin referencia visible. Los paths no se devuelven.
- Los destinos referenciados deben conservarse. Los destinos sin referencia visible quedan en revisión manual; no son candidatos autorizados para borrado.
- Sin Storage API, escritura SQL, cambios de estado/lease, limpieza o mutación de cuarentena. Lecturas no transaccionales: el reporte no demuestra ausencia concurrente de referencias ni finalización de una carga remota.


### Hito 036 — control de cambios concurrentes en reconciliación read-only
- Cada inventario repite dos veces las lecturas paginadas de `preview_claim_transfers`, `preview_claim_transfer_items` y `media_items.storage_path`.
- Se calcula una huella SHA-256 interna y no expuesta al usuario; huellas distintas abortan con `PREVIEW_CLAIM_QUARANTINE_CONCURRENT_CHANGE`.
- Se declara explícitamente que no es snapshot transaccional ni bloqueo: cambios posteriores o cambios ocurridos y revertidos entre lecturas no quedan cubiertos.
- Sin Storage API ni mutaciones SQL. Los destinos sin referencia visible siguen en revisión manual, no en cola de borrado.


### Hito 036 — controles de identidad y snapshot
- Campos de transferencia: id, draft_id, memorial_id, generation, status y source_photo_count. Campos de item: transfer_id, photo_id, source_storage_path, destination_storage_path, mime_type, byte_size, sort_order y status.
- Rechaza items de otro transfer, photo_id/sort_order duplicados, valores fuera de constraints y colisiones (draft_id,generation) dentro del conjunto observado.
- Un número de items distinto del esperado se marca como snapshot incompleto y desactiva reference_check_complete.
- La validación generacional cubre filas en cuarentena observadas, no el historial completo. Solo SELECT; sin Storage ni limpieza.


### Hito 036 — reconciliación histórica de generaciones
- Lectura SQL read-only de todas las filas de transferencias para los drafts afectados; lotes de 250 IDs, páginas de 500 y límite global de 100.000 filas con fallo cerrado.
- Comprueba estados, committed_at, unicidad de transfer ID/memorial ID/(draft_id,generation) y orden lógico de estados.
- Las incompatibilidades se exponen como códigos de revisión, sin mutación ni conclusión de seguridad de borrado. El historial forma parte de la doble lectura/hash.
- No consulta Storage ni tablas de fotos de origen; solo SELECT sobre journal, items y referencias SQL.


- Orden determinista por draft_id/generation antes de paginar el historial.


### Hito 036 — lease_generation y máquina de estados del journal (auditoría estática)

| Invariante versionado | Evidencia esperada |
|---|---|
| Generación monotónica | bigint no negativo; incremento en reserva aceptada |
| Inicio de transferencia | captura generación/token del lease vigente; cuarentena generaciones previas `preparing` |
| Upload / ACK | token y generación coinciden en journal y draft; lease no vencido |
| Cuarentena antigua | solo libera lease con coincidencia exacta de token y generación |
| Finalización | requiere `preparing`, token/generación vigentes; committed_at coherente |
| Idempotencia | usuario, memorial, token y generación ligados al commit |
| Ruta heredada | RPC `claim_preview_draft` revocada; ruta invoca journal |

La suite `workers.tests.test_preview_claim_lease_generation_contract` comprueba el contrato estático de migración y ruta en CI. No accede a leases remotos, Storage ni base de datos; no acredita estado operativo ni ausencia de carreras runtime.


### Hito 036 — transferencias preparing vencidas y recuperación

| Estado correlacionado | Diagnóstico read-only | Disposición |
|---|---|---|
| Lease coincide y sigue vigente | `lease_still_active` | Esperar; no recuperar |
| Token/generación coinciden y venció | `lease_expired` | Revisión manual antes de recuperar |
| Borrador tiene generación superior | `superseded_generation` | Revisar intento antiguo; no reintentar |
| Lease liberado o token/expiración incompletos | `lease_released` / mismatch / missing | Revisión manual |
| Borrador inexistente | `draft_missing` | Reconciliar journal y referencias por separado |

El worker `preview_cleanup` no es un reconciliador de transferencias. El nuevo inventario `inventory_stale_preparing_preview_claim_transfers` hace dos lecturas completas y falla cerrado ante cambios; no consulta Storage ni muta estado. No hay recuperación automática periódica en el contrato versionado actual. La futura recuperación debe ser fenced por id/token/generación y tener una política explícita para destinos posiblemente subidos; no se debe reintentar una generación antigua ni borrar destinos por antigüedad.


### Hito 036 — guard de cleanup contra transferencias durablemente registradas

| Control | Contrato |
|---|---|
| Candidato cleanup | Excluye cualquier `preview_claim_transfers.draft_id` coincidente |
| Última barrera de borrado | `complete_expired_preview_draft_cleanup` repite `NOT EXISTS` |
| Worker | Consulta journal antes de leer fotos fuente o llamar Storage |
| Journal presente | Libera cleanup lease con token actual; conserva borrador y fotos fuente |
| Error/nulo/formato inválido | Fail-closed; no Storage ni completion |
| Estados protegidos | `preparing`, `quarantined`, `committed` |
| Destinos ambiguous/uploading | Nunca reintentar ni borrar por antigüedad; revisión separada |
| Migración 037 | Versionada, no aplicada remotamente |

La protección cubre el borrado de fuentes; no cancela uploads ya enviados ni confirma si un destino existe. Si el borrador ya fue eliminado, el journal debe permanecer como evidencia para revisión. La recuperación de destinos requiere un protocolo fenced separado con verificación de referencias y manejo de operaciones Storage tardías.


### Hito 036 — decisión por destino y borradores eliminados (read-only)

| Evidencia observable | Disposición | ¿Puede cerrar/borrar? |
|---|---|---|
| `media_items.storage_path` referencia el destino | `preserve_referenced` | No |
| Item `uploading` o `ambiguous`, incluso con lease vencido | `manual_review_upload_may_be_inflight` | No; una request antigua puede materializarse tarde |
| Snapshot de items incompleto | `manual_review_incomplete_snapshot` | No; inventario incompleto |
| Historial incompatible (committed anterior a una generación posterior en cuarentena) | `manual_review_generation_history_conflict` | No; inconsistencia cronológica, no prueba de ausencia |
| Generación antigua/superada | `manual_review_old_generation` | No; jamás reintentar generación antigua |
| Borrador ausente y destino no referenciado | `manual_review_draft_missing` | No; conservar journal como evidencia |
| Destino no referenciado sin prueba concluyente de fin de request | `manual_review_unreferenced_no_storage_proof` | No |

El inventario extendido lee `preview_drafts` además del journal/items/referencias `media_items`, y agrega esa metadata a la doble lectura. Los tokens no se exponen y los paths siguen ocultos. La referencia SQL positiva obliga a conservar. Todas las ausencias permanecen manual-review; no hay estado de cierre automático. Una futura operación de cierre necesitaría una prueba independiente y durable de terminación de cada request Storage (incluidas respuestas perdidas), fencing por generación/token y comprobación SQL transaccional de ausencia de referencias/operaciones activas. El sistema no puede cancelar una llamada Storage ya enviada y no tiene actualmente evidencia suficiente para esa garantía. Sin Storage, escrituras, leases remotos o ejecución de migraciones.


### Hito 036 — destinos de transferencias preparing vencidas (read-only)

| Evidencia por item | Disposición | Acción automática |
|---|---|---|
| Referencia en media_items.storage_path | preserve_referenced | Ninguna; conservar |
| uploading / ambiguous | manual_review_upload_may_be_inflight | Ninguna; posible request tardía |
| uploaded sin referencia SQL | manual_review_unreferenced_no_storage_proof | Ninguna; no prueba ausencia en Storage |
| Snapshot incompleto | manual_review_incomplete_snapshot | Ninguna; revisión manual |
| Generación reemplazada / borrador ausente | manual_review_old_generation / manual_review_draft_missing | Ninguna; conservar journal |

El inventario inventory_stale_preparing_preview_claim_transfers ahora incluye items y referencias SQL para transferencias cuyo updated_at supera el umbral. Los items, referencias y metadata de lease se incorporan a la doble lectura; cambios observados entre pasadas fallan cerrado. Sigue siendo diagnóstico read-only, no una recuperación ni un snapshot transaccional. No consulta Storage, no muta leases/estados y no cierra transferencias.


### Hito 036 — borrador preparing ya reclamado
- El inventario de transferencias `preparing` lee `preview_drafts.claimed_at`, valida el timestamp y lo incluye en la huella de doble lectura.
- Si `claimed_at` existe, la lease se clasifica `draft_claimed`; el diagnóstico permanece `manual_review_before_recovery`. No se recupera ni cierra el journal.
- Timestamp inválido o lectura inconsistente => fail-closed. La señal de claim no prueba por sí sola la ausencia/presencia de objetos Storage.


### Hito 036 — preparing vencidas: integridad del historial generacional
- El inventario de transferencias `preparing` no se limita a la generación/token del borrador: cruza todo el journal del mismo `draft_id`.
- Valida unicidad de transferencia, memorial y generación, estados y consistencia `committed_at`; límite/paginación de historial compartidos con el inventario de cuarentena.
- Una generación histórica/superada o cronología incompatible se etiqueta como revisión manual. La clasificación `uploading/ambiguous` mantiene precedencia por riesgo de request en vuelo.
- El historial entra en el fingerprint de dos lecturas; errores, límite excedido o cambios abortan el reporte. Sin cierre ni mutación.


### Hito 036 — guard cronológico del journal
- El inventario valida `created_at`, `updated_at` y `committed_at` de todas las generaciones leídas.
- `updated_at >= created_at`; para `committed`, `created_at <= committed_at <= updated_at`; otros estados requieren `committed_at IS NULL`.
- Violaciones temporales o timestamps sin zona horaria => fail-closed, sin recomendación de cierre ni recuperación.


### Hito 036 — estabilidad de paginación
- Las consultas paginadas deben imponer orden estable; claves: transferencias id, historial (draft_id,generation,id), items (sort_order,photo_id), media_items.storage_path, drafts.id.
- Toda nueva consulta con .range/.in_ que pueda exceder PAGE_SIZE debe tener orden explícito y desempate único cuando la clave no sea única.
- La doble lectura/fingerprint no garantiza consistencia si la paginación carece de orden; cambios o límites ambiguos deben fallar cerrado. Solo SELECT; sin Storage ni mutación.


### Hito 036 — integridad del fence token histórico
- `claim_token` es parte de la identidad durable de cada transferencia y debe leerse en todas las generaciones afectadas.
- Rechazar token ausente/no-string/vacío y divergencia entre la fila candidata y su registro histórico.
- Incluir el token en fingerprint; no exponerlo en respuesta ni logs.
- La verificación estática de identidad no prueba vigencia runtime del lease ni cancela requests Storage.


### Hito 036 — retención del journal y ciclo de vida de Auth
- `preview_claim_transfers.user_id` es un UUID histórico opaco, no una FK a `auth.users`.
- Migración 038 elimina la FK con `ON DELETE CASCADE` para impedir que borrar una cuenta elimine evidencia de uploads ambiguos/tardíos y sus items.
- Esta retención no autoriza finalización por usuarios eliminados ni concede acceso al journal; las RPC mantienen sus controles actuales.
- Migración versionada, no aplicada. Validación estática solamente.


### Hito 036 — retención e integridad del snapshot de items
- `preview_claim_transfer_items.transfer_id` debe usar `ON DELETE RESTRICT`, nunca `CASCADE`.
- DELETE directo de `preview_claim_transfers` o `preview_claim_transfer_items` está bloqueado por triggers. Los updates de estado permitidos por RPC continúan habilitados.
- `draft_id` y `photo_id` son identificadores históricos sin FK a `preview_drafts`/`preview_draft_photos`; las cascadas de fuentes no deben alcanzar el journal.
- Migración 039 versionada, no aplicada. Validación estática; no se inspecciona runtime.


### Hito 036 — identidad del snapshot y máquina de estados
- Transferencias: draft_id, user_id histórico, memorial_id, claim_token, generation, source_photo_count, id y created_at son inmutables tras INSERT.
- Solo se permite preparing→committed o preparing→quarantined; committed/quarantined son terminales. committed_at debe concordar con committed y quedar dentro de la vida temporal de la fila.
- Items: transfer_id, photo_id, source/destination paths, MIME, byte_size, sort_order, id y created_at son inmutables.
- Transiciones de items: reserved→uploading; uploading→uploaded/ambiguous. uploaded/ambiguous son terminales.
- Migración 040 versionada y no aplicada. Pruebas estáticas solamente; la validación real de triggers requiere staging autorizado.

## Addendum — Etapa 3 Paso C: ruta privada de audio (rama chore/reproducible-npm-lock, 2026-12-18)

Este addendum documenta la nueva ruta que existe únicamente en la rama aislada/PR #1; no altera la fotografía histórica de 36 rutas que contiene main; la rama ya tiene 42 handlers (36 originales + 6 rutas nuevas) y la tabla extendida los documenta. No está desplegada ni habilitada operativamente porque la migración 042 y el bucket siguen sin aplicar/crear.

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/memorials/[id]/life-status-publication | GET, POST, DELETE | Sesión Supabase; solo titular; exige publicación activa; RPC service_role valida fila, estado vital y versión de consentimiento | POST/DELETE same-origin mediante middleware; POST exige consentimiento true y versión inmemori-life-status-v1 | JSON POST 2 KiB; GET/DELETE sin cuerpo | private/no-store; revocación inmediata |
| /api/memorials/[id]/audio | GET, POST, DELETE | Sesión SSR obligatoria; owner_id derivado de auth.getUser; memorial propio privado y editable; orden propia con pago aprobado; importe, catálogo de plan, max_photos y elegibilidad de video cotejados; RPC service_role-only vuelve a validar owner/pago/plan/estado | GET no aplica; POST/DELETE same-origin en middleware y defensa en handler | GET sin cuerpo; POST multipart/form-data, exactamente un archivo, 50 MiB + 256 KiB overhead (bytes streaming); DELETE sin cuerpo y trackId UUID único en query | private/no-store |
| /api/admin/commissions | GET, POST | Sesión + contexto admin; `section=accounts` y gestión de relaciones comerciales exigen alcance global; la RPC vuelve a validar actor global y que el objetivo sea una cuenta `user` | Lectura paginada; alta/edición/suspensión de `partner_accounts` por RPC transaccional con auditoría append-only; liquidación conserva validación de actor, aliado, órdenes y pago, incluso si la relación está suspendida | M en POST | POST JSON 16 KiB; GET con búsqueda y offset acotado | private, no-store; Vary: Cookie |
| /api/admin/render-upload-review-history | GET | Sesión + contexto superadmin global; RPC vuelve a validar actor no revocado | No aplica | Query UUID reviewId, límite 1–25 y cursor keyset timestamp/event UUID | no-store |
| /api/admin/videos | GET, POST | Sesión + contexto admin | Inventario limitado de subidas privadas; reintento YouTube por RPC con actor superadmin/admin autorizado y job validado | M en POST | POST JSON 4 KiB | no-store |
| /api/memorials/by-slug/[slug]/private-video | GET | Sesión Supabase | Solo titular; memorial publicado propio, pago y plan de video cotejados; job completado y ruta validada; URL firmada temporal del bucket privado | — | — | private/no-store |
| /api/preview-drafts/[id]/recover | POST | Token bearer de recuperación | Rate limit por IP, hash comparado en tiempo constante; rechaza vencidos, reclamados y leases activos; emite cookie HttpOnly | M | JSON 2 KiB | no-store |
| /api/preview-drafts/[id]/recovery-link | POST | Cookie HttpOnly del borrador | Solo titular de cookie; rota token mediante compare-and-swap y fences de claim/cleanup/vencimiento | M | Sin cuerpo | no-store |

### Contratos específicos de audio

- GET selecciona solo id, MIME, tamaño, selección y timestamps de filas ready del mismo owner/memorial; no consulta ni devuelve storage_path o content_sha256.
- POST ejecuta validación MIME/extensión/firma/tamaño/SHA-256 sobre bytes reales; reserva por reserve_memorial_audio_track antes de Storage; sube a bucket privado con upsert:false; finaliza por finalize_memorial_audio_track y confirma leyendo el estado DB.
- Upload/finalización ambiguos no producen DELETE inline ni liberación de reserva; la fila pending queda para el sweeper SQL que la convierte a tombstone tras 15 minutos. No se exponen path, hash, URL, token ni queue ID.
- DELETE llama request_delete_memorial_audio_track; no borra Storage. SQL rechaza el retiro cuando existe render job pending/processing; limpieza/reconciliación pertenece al worker separado aún no implementado.
- Las respuestas usan no-store y errores genéricos. El middleware solo amplía el límite de Content-Length para el POST de la ruta exacta; las demás APIs mantienen el límite global anterior.
- Tests contractuales estáticos: 8/8; TypeScript estricto PASS; helpers de audio 6/6 en CI #50346593848. No sustituye validación PostgreSQL/Storage real.
- PR #1 en borrador, sin merge; migración 042 no aplicada y bucket remoto no creado. No hay deploy ni cargas reales.

## Addendum — evolución de UI y contrato de render por pista privada (rama aislada, 2026-12-18)

No se agregan rutas API. El inventario de rutas de main se conserva como fotografía histórica. En la rama chore/reproducible-npm-lock, la ruta existente /api/memorials/[id]/render recibe ahora JSON limitado a 4 KiB con voice_id e include_narration y uno de estos modos:
- music_track=none;
- music_track=default_instrumental;
- music_track=memorial_track + music_track_id UUID.

Para memorial_track, el endpoint exige las dos banderas INMEMORI_MEMORIAL_AUDIO_ENABLED e INMEMORI_MEMORIAL_AUDIO_STORAGE_READY. La RPC de migración 042 valida owner, memorial, pista ready/selected y vínculo de trabajo; persiste music_track_id en render_jobs. No se aceptan rutas ni URLs del cliente. La funcionalidad se mantiene deshabilitada por un release latch de código MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED=false y dos banderas runtime adicionales; las variables por sí solas no pueden activarla.

La ruta /api/memorials/[id]/audio mantiene GET/POST/DELETE y su contrato anterior; los tres métodos ahora fallan cerrados con 503 si no están activas ambas banderas. No se añadió ruta ni se cambió la política de autenticación/CSRF.

La UI de wizard lista/carga/retira pistas únicamente con el gate activo; sin gate no consulta el catálogo ni emite requests. Las mutaciones se deshabilitan durante render activo. CI #50348050497 verificó TypeScript, helpers 6/6, API 9/9 y UI/opciones 4/4. No hay validación runtime PostgreSQL/Storage. Migración 042 y bucket siguen sin aplicar/crear; no hay cargas reales ni deploy.

El release latch de código MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED permanece en false; por ello, incluso si ambas variables runtime estuvieran presentes, la UI/API no realizan operaciones. No se configuraron variables ni se verificó infraestructura remota.

| /api/memorials/[id]/qr-plate | GET, POST | Sesión SSR obligatoria; memorial y orden filtrados por el usuario autenticado; pago aprobado con fecha/ID/provider status y plan con placa cotejados; paths de Storage comparados con identidad order/memorial antes de firmar | POST same-origin mediante middleware | Sin cuerpo; slug del memorial obtenido de DB; artefactos generados en directorio temporal acotado | private/no-store; signed URLs privadas de 60 segundos |


### Hito 088 — edición segura de datos básicos del homenaje publicado

| /api/memorials/[id]/details | PATCH | Sesión Supabase | Solo titular del homenaje publicado; orden propia con pago aprobado y plan/importe cotejados; campos básicos acotados; slug QR y categoría inmutables | M | JSON 16 KiB | private/no-store |

- El endpoint no acepta slug, categoría, user_id, order_id, estado de publicación ni flags de consentimiento desde el cliente. El titular se deriva de Auth y el servidor vuelve a verificar orden propia, pago aprobado, catálogo y estado publicado antes de actualizar campos permitidos.
- La edición no cambia el enlace QR ni las selecciones de visibilidad/consentimiento. La vista pública y el endpoint de revisión offline derivan sus datos del registro actualizado; el fingerprint de contenido provoca que las copias offline se reconcilien cuando vuelvan a conectarse.
- La ruta no aplica migraciones ni realiza escrituras remotas durante la construcción; la escritura ocurre únicamente cuando el titular autenticado usa el formulario en producción.


## Hito 153 — archivo reversible de borradores

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/memorials/[id]/archive | POST | Sesión propietaria; RPC service_role limita a borrador privado gratuito sin order_id; bloqueo transaccional por fila; no elimina contenido ni Storage | Middleware same-origin | JSON 2 KiB | No-store global |


## Hito 160 — recuperación owner-scoped de pagos terminales

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/checkout/retry | POST | Sesión Supabase; orden filtrada por ID y user_id autenticado; solo pending_payment con provider status rejected/cancelled, sin mp_payment_id y con preferencia previa; plan/importe leídos de DB | Middleware same-origin para mutaciones cookie-authenticated | JSON 4 KiB; solo orderId UUID | private, no-store; Vary: Cookie |

- El cliente no envía plan, precio, preferencia previa ni identidad de titular. El servidor resuelve todo desde la orden propia y el catálogo persistido.
- La clave de idempotencia de Mercado Pago deriva del ID de orden y de la preferencia terminal anterior. Solicitudes concurrentes convergen en la misma preferencia; la actualización compara la preferencia anterior y vuelve a leer la orden ante conflictos.
- Solo se habilita el reintento después de estado terminal rejected/cancelled consultado y aplicado por webhook verificado. pending/in_process/authorized/in_mediation no permiten crear otro intento. Un pago aprobado mantiene la protección de pago único.
- El endpoint no cambia titular, importe, plan, memorial asociado, pago aprobado ni consentimiento de publicación. El nuevo intento no marca la orden como pagada; el webhook sigue siendo la única autoridad de confirmación.


## Hito 162 — solicitudes de eliminación de cuenta y retenciones

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/account/deletion | GET, POST | Sesión Supabase; GET consulta solo la solicitud cuyo user_id coincide con Auth; POST exige consentimiento literal y confirmación del correo de la sesión; cancelación filtra por user_id + request_id; las cuentas admin quedan fuera del autoservicio | Middleware same-origin para mutaciones cookie-authenticated | JSON 8 KiB | private, no-store; Vary: Cookie |
| /api/admin/account-deletions | GET, PATCH | Exclusivo alcance global; lectura de solicitudes, retenciones, eventos y evidencias; RPC comprueba nuevamente actor y scope; aprobación solo prepara el tratamiento; no existe acción HTTP para marcar completada | Middleware same-origin para PATCH cookie-authenticated | JSON 8 KiB | private, no-store; Vary: Cookie |

- La solicitud guarda el ID opaco del titular, hash SHA-256 del correo confirmado y versión de consentimiento; no conserva el correo en claro. El ledger de solicitud y los eventos no dependen de una FK a auth.users.
- Las retenciones registran categoría, fundamento, motivo, fecha de revisión y vencimiento opcional. No se inventan plazos legales ni se liberan automáticamente; toda liberación exige motivo y evento append-only.
- La finalización solo puede ejecutarse mediante RPC service_role. Requiere que Auth ya no contenga la identidad, que el perfil no conserve PII, que no queden historias del titular, que no existan retenciones activas y que ocho verificaciones recientes estén aprobadas: identidad, perfil, historias, pedidos, soporte, Storage, journal de transferencias y auditoría.
- Las tablas no son accesibles por roles browser. El rol service_role no tiene UPDATE directo sobre solicitudes ni retenciones; las transiciones se realizan por RPC. Eventos y verificaciones son inmutables.
- No se elimina ni modifica el journal protegido por las migraciones 038–039. El módulo de solicitud/revisión no ejecuta por sí mismo borrados en Auth, Storage o contenido; la solicitud no se presenta como completada hasta que el procesador confiable haya realizado el tratamiento y emitido evidencias verificables.


## Hito 164 — bandeja privada de notificaciones internas

| Ruta | Métodos | Autenticación y autorización por recurso | CSRF | Content-Type / límite de cuerpo | Cache-Control |
|---|---|---|---|---|---|
| /api/notifications | GET, PATCH | Sesión Supabase obligatoria; GET limita feed y conteo unread al user_id autenticado; PATCH solo actualiza read_at con user_id + id propio o todos los avisos propios; no acepta identidad del titular en el body | Middleware same-origin para PATCH cookie-authenticated | JSON 2 KiB; UUID de aviso o markAll boolean | private, no-store; Vary: Cookie |

- Las notificaciones se generan exclusivamente desde eventos persistidos: cambios de estado de pedidos y respuestas de administradores en conversaciones de soporte. El contenido de mensajes de soporte no se copia al aviso.
- source_key único hace idempotente la generación. La tabla no es accesible a roles browser; las funciones trigger no son invocables desde API. El titular solo puede leer y marcar como leído desde el endpoint autenticado.
- Los campos de contenido, destino, titular y fecha son inmutables; el estado de lectura solo puede pasar de no leído a leído. No hay notificaciones para terceros ni canales externos.
| /api/dashboard/stories | GET | Sesión Supabase Auth; el titular se deriva exclusivamente de la sesión y la consulta filtra por `user_id` autenticado; offset entero no negativo y acotado; páginas de 50 con orden estable por `created_at, id` | Sin mutación; lectura de sesión | Query offset; sin identidad aportada por cliente | private/no-store; Vary: Cookie |
| /api/dashboard/orders | GET | Sesión Supabase Auth; titular derivado exclusivamente de la sesión; consulta de órdenes filtrada por `user_id` autenticado; offset entero no negativo y acotado; páginas de 50 con orden estable por `created_at, id`; eventos limitados a los IDs de órdenes de la página | Sin mutación; lectura de sesión | Query offset; sin identidad aportada por cliente | private/no-store; Vary: Cookie |

 
## Hito 183 — revisión del contrato GET de biblioteca personal

La entrada histórica de `/api/dashboard/stories` queda preservada. La implementación vigente amplía el contrato sin cambiar la identidad del titular: `GET` admite `q` de hasta 120 caracteres validados, filtros allowlisted `status`, `category` y `sort`, conteo exacto owner-scoped y paginación de 50. La sesión Supabase Auth determina siempre el titular y la consulta mantiene `user_id = user.id`; la elegibilidad de órdenes se limita a los IDs de la página. Se conservan `private, no-store` y `Vary: Cookie`. No acepta identidad del titular desde el cliente.


## Hito 184 — corrección de paginación del Centro de soporte

Las rutas GET de la bandeja del titular y de la bandeja administrativa aceptan offsets decimales de 1 a 6 dígitos, validados además como enteros seguros y limitados a 100.000. El tamaño efectivo de página es 50, con fila anticipada, orden estable, hasMore y nextOffset. La validación no depende de identidad aportada por el cliente; se mantienen sesión/ownership para titulares, contexto administrativo para el panel, respuestas private, no-store y Vary: Cookie. Esta nota aclara el contrato vigente frente a descripciones históricas de límites anteriores.

 
### Hito 197 — verificación pública para caché PWA (2026-12-26)
- La ruta `GET /api/public/memorials/[slug]/status` consulta exclusivamente la vista pública `public_memorial_profiles`; incorpora `story_purpose` y el `life_status` ya filtrado por consentimiento en la migración 058.
- Ambos valores forman parte de `contentRevision`, por lo que una modificación del propósito o el consentimiento de estado vital invalida las copias offline al reconectar. El endpoint valida los enums y no lee tablas privadas ni amplía el conjunto de campos sensibles.
- No se modifica RLS, grants, roles, publicación ni almacenamiento; el cache continúa limitado a perfiles públicos y recursos expresamente autorizados.
- Contratos de seguridad/CI del Hito 197: consulta pública allowlisted actualizada y verificada por los workflows automáticos; no hubo escrituras remotas.

 
### Hito 198 — contrato de orquestación del procesador de privacidad (2026-12-26)
- Se agregan contratos automatizados para la secuencia de ejecución del worker: manifiesto, limpieza de Storage, tratamiento de datos, eliminación Auth y verificación final.
- La prueba de revisión manual confirma que `manual_review_required` no continúa hacia las fases destructivas.
- No se amplían permisos, grants, RPC, RLS, buckets ni acceso a datos. No se habilita la compuerta operativa; los tests usan dependencias simuladas.
- CI final: 10/10 workflows SUCCESS; TypeScript estricto; 414/414 pruebas de aplicación PASS; 114 pruebas de workers PASS; 34 pruebas PostgreSQL PASS.


## Hito 199 — autorización de generación de placa QR por el titular (2026-12-26)
- `POST /api/memorials/[id]/qr-plate` exige sesión Auth y consulta el memorial con `id = params.id` y `user_id = auth.uid()`; la orden vinculada se vuelve a limitar al mismo titular. La elegibilidad verifica estado de orden, fecha y referencia de pago, `mp_provider_status = approved`, coincidencia de importe/precio y al menos una placa en el plan.
- La migración 073 actualiza el trigger de `memorial_qr_plates`: permite a `generated_by` si coincide exactamente con `memorials.user_id`, o si dispone de grant administrativo activo `admin` con alcance `operations` o `global`. Un tercero sin grant es rechazado. En todos los casos, el trigger vuelve a validar memorial/orden/titular/pago/plan en PostgreSQL.
- No se concede SELECT/INSERT/UPDATE/DELETE a anon ni authenticated sobre `memorial_qr_plates`; service_role conserva la única vía de escritura. `memorial-plates` sigue privado y sin políticas cliente; los endpoints solo emiten URLs firmadas de 60 segundos tras validar bucket y paths esperados.
- Los contratos PostgreSQL ejercitan titular propio, titular ajeno, pago no aprobado, orden no vinculada, administrador y privacidad del bucket/tabla. Los workflows aplican 073 únicamente a PostgreSQL desechable de CI; ninguna migración o escritura remota se ejecutó.


## Hito 200 — fencing del worker de subida privada a YouTube (2026-12-26)
- `render_jobs.youtube_upload_claim_token` identifica cada intento de subida; `youtube_upload_lease_expires_at` mantiene un lease renovable de 15 minutos, separado de `updated_at`.
- `claim_next_youtube_upload(integer)` rota el token en cada claim/reclaim. `renew_youtube_upload_lease(uuid,uuid)`, `complete_youtube_upload(uuid,text,uuid)` y `fail_youtube_upload(uuid,uuid,text,text,timestamptz)` exigen el token vigente y lease no vencido. La antigua firma de finalización sin token queda eliminada.
- Trigger `render_jobs_guard_youtube_upload_writes` impide escrituras directas de estado, ID/URL, fecha, error, intentos, próximo reintento, token y lease. Admite únicamente las transiciones del claim, renovación, cierre/fallo con token, la transición render completado → YouTube pending bajo claim de render y el reintento administrativo auditado.
- Todas las RPC nuevas permanecen revocadas para `public`, `anon` y `authenticated`; solo `service_role` tiene EXECUTE. `admin_retry_youtube_upload(uuid,uuid)` conserva la autorización administrativa por grant vigente `admin` en alcance `operations` o `global`, y registra auditoría.
- El worker ya no escribe columnas YouTube directamente: renueva antes de descargar, tras cada chunk y antes de completar; los errores de intento obsoleto no modifican el trabajo. La privacidad `private` y la reconciliación por marcador único se mantienen.
- La migración 074 se valida solo en PostgreSQL desechable. No aplicar remotamente ni iniciar el worker hasta drenar la versión anterior y coordinar migración 074 + versión nueva.
- CI final: 3/3 push y 7/7 pull_request SUCCESS; PostgreSQL full-schema 64 OK (4 skips), queue PostgreSQL 34 OK, worker lifecycle/supervisor 117 OK, migration-chain 34 OK, account deletion unit 10 OK. Sin pruebas locales, usuarios, YouTube real, Supabase remoto ni despliegues.


## Hito 201 — Reconciliación de estados posteriores del proveedor (26-12-2026)

- `POST /api/webhooks/mercadopago`: conserva la verificación de firma, request ID, lookup directo del pago, referencia externa, importe y moneda; la clave de evento interno incorpora el digest del payload para no colapsar cambios de estado del mismo pago.
- RPC `apply_verified_mercadopago_payment`: sigue siendo `SECURITY DEFINER`, con ejecución exclusiva de `service_role`. Permite reconciliar el mismo ID de pago en órdenes pagadas o con estados logísticos posteriores. Los estados `refunded`, `partially_refunded` y `charged_back` quedan registrados en el journal privado y actualizan el estado del proveedor con precedencia monotónica.
- Las excepciones conservan estado logístico, fecha e ID de pago y snapshot de comisión; no producen reversos ni liquidaciones automáticas. Las operaciones que exigen proveedor `approved` dejan de considerar verificada la orden.
- `GET /api/admin/orders?status=payment_exception`: requiere contexto administrativo activo; devuelve órdenes filtradas por estados excepcionales, sin incluir `mp_payment_id`. La UI ofrece revisión de solo lectura.
- `GET /api/admin/overview`: agrega un contador de órdenes con excepción, bajo el mismo contexto administrativo.
- La migración 075 se valida en PostgreSQL desechable de CI; no se aplica a Supabase remoto en esta etapa.

## Hito 202 — protección server-side de colas tras excepciones de pago (2026-12-27)

No se agregan rutas HTTP ni se amplían permisos browser. La migración 076 restringe las RPC de claim/avance/fallo y la renovación de leases a trabajos vinculados a órdenes con pago aprobado y verificado. El trigger de render impide la transición a completed cuando el pago está en estado excepcional. Las operaciones permanecen dentro de funciones SECURITY DEFINER con EXECUTE solo para `service_role`; `public`, `anon` y `authenticated` no reciben acceso nuevo. La finalización sigue exigiendo una intención de Storage privada verificada por el token del claim actual. Los trabajos afectados pasan a revisión manual sin alterar logística ni comisiones históricas.

La migración 076 se aplica solo en PostgreSQL desechable de CI; no se ejecuta en Supabase remoto. CI final: 11/11 checks SUCCESS; 66 full-schema (4 skips), 37 queue PostgreSQL y 117 worker lifecycle PASS. Sin cambios de RLS, buckets, Storage policies, roles de cuenta ni endpoints.

## Hito 203 — RPC de finalización YouTube vuelve a verificar el pago (2026-12-27)

La migración 077 redefine `public.complete_youtube_upload(uuid,text,uuid)` como función `SECURITY DEFINER` con `search_path=public`; revoca EXECUTE de `public`, `anon` y `authenticated`, y conserva EXECUTE solo para `service_role`. La RPC bloquea el trabajo por claim/lease y luego llama a `render_job_has_verified_payment`, que bloquea la orden vinculada. La verificación financiera queda serializada con la actualización atómica de `render_jobs` y `memorials`. No se agregan rutas HTTP, grants de tabla, políticas RLS ni permisos de Storage.

Si el pago no está aprobado, la RPC rechaza la finalización; el worker existente invoca la RPC cercada de fallo, que convierte el trabajo en revisión manual sin reintento ni lease. La migración 077 se aplica solo en PostgreSQL desechable de CI. CI final: 11/11 SUCCESS; 38 pruebas PostgreSQL de cola, 66 full-schema (4 skips), 117 worker lifecycle y 416 pruebas de aplicación.

## Hito 204 — RPC de reintento YouTube bloqueada por estado financiero (2026-12-27)

La migración 078 redefine `public.admin_retry_youtube_upload(uuid,uuid)` como `SECURITY DEFINER` con `search_path=public`; revoca EXECUTE de `public`, `anon` y `authenticated`, y mantiene EXECUTE solo para `service_role`. Revalida un grant vigente de tipo `admin` y alcance `operations` o `global`, bloquea la fila del trabajo y llama a `render_job_has_verified_payment`, que bloquea la orden vinculada. La mutación a `retry` y el evento append-only solo ocurren después de verificar pago aprobado. Un estado excepcional produce `YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED` sin alterar trabajo ni auditoría. El flag local `inmemori.youtube_claim_operation=admin_retry` mantiene la compatibilidad con el trigger de escritura de 074. No se agregan grants de tabla, rutas nuevas ni permisos browser.

Migración aplicada solo en PostgreSQL desechable de CI. CI final: 11/11 SUCCESS; 417 pruebas de aplicación, 66 full-schema (4 skips), 40 queue, 117 workers y 34 migration-chain.

## Hito 205 — autorización de RPC de fulfillment (2026-12-27)

La migración 079 redefine `public.admin_advance_order_fulfillment(uuid,uuid,text,text,text,text)` como `SECURITY DEFINER`, `search_path=public`; exige concesión vigente con `access_level='admin'`, `scope in ('operations','global')` y `revoked_at is null`. Elimina el overload histórico de cuatro argumentos y revoca EXECUTE de `public`, `anon` y `authenticated`, manteniendo EXECUTE solo para `service_role`. Se conservan lock de orden, validación de pago aprobado, transiciones permitidas, tracking HTTPS y auditoría append-only. Un perfil con `role='admin'` sin grant vigente queda rechazado sin mutación. CI final: 9/9 SUCCESS; 417 app, 67 full-schema (4 skips), 40 queue, 117 workers y 34 migration-chain PASS. Migración aplicada solo en PostgreSQL efímero.


## Hito 351 — entrega privada y limpieza por retención (2027-01-01)

Se agregan las rutas de checkout, destinatarios y adjuntos privados al inventario. La ruta de destinatarios no revela plaintext ni habilita canales; la ruta de adjuntos usa bucket privado y acceso temporal; checkout no acepta estado de pago desde el navegador. La nueva limpieza de Storage por vencimiento permanece versionada y fail-closed, pendiente de migración y habilitación autorizada.
