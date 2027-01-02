# Matriz integral de seguridad de rutas API — Hito 036

Base revisada: main, 2027-01-01. Matriz estática del inventario vigente; el inventario contiene 72 rutas API. La autorización real se ejecuta en el handler y/o RPC; el middleware CSRF es defensa adicional.

## Convenciones
- CSRF M: middleware aplica a métodos mutadores. Rechaza Sec-Fetch-Site cross-site, Origin distinto y Referer distinto. Sin Origin/Referer exige Bearer o x-signature + x-request-id (firma verificada por el webhook). GET/HEAD/OPTIONS no requieren CSRF.
- JSON: application/json o tipo +json; lector streaming con máximo por endpoint y cancelación. JSON/content-type inválido = 400; exceso = 413.
- Multipart: stream acotado antes de formData; total 6 MiB y archivo individual 5 MiB; exceso = 413.
- No-store: next.config.mjs aplica Cache-Control: private, no-store, max-age=0, must-revalidate y Pragma: no-cache globalmente a /api/:path*. Los handlers privados también declaran no-store/Vary en respuestas sensibles.

| Ruta | Método(s) | Autenticación | Autorización / alcance | CSRF | Content-Type / límite | Cache-Control |
|---|---|---|---|---|---|---|
| /api/ai/restore-photo | POST | Sesión Supabase | Titular del memorial y foto; borrador privado, orden paga y plan verificados; consentimiento literal; origen privado | M | JSON 8 KiB | no-store |
| /api/account/export | GET | Sesión Supabase obligatoria; identidad derivada de auth.getUser(); cada colección se limita al user_id/owner_id de sesión o a IDs de historias/órdenes/tickets propios; límite de 4.999 filas por colección y fallo cerrado ante truncamiento/consulta fallida | No aplica (GET) | Sin cuerpo | private/no-store; Vary: Cookie |
| /api/admin/access | POST, DELETE | Sesión Supabase | Administrador global; RPC audita grants/revocaciones y bloquea auto-modificación | M | JSON 8 KiB | no-store |
| /api/admin/commissions/exceptions | GET, POST | Sesión Supabase + grant admin activo operations/global | GET paginado por RPC server-only; POST revisión append-only y ajuste documentado con límite acumulado por orden; RPC revalida actor y audita; no mueve ni descuenta dinero | M en POST | GET offset/status acotados; POST JSON 16 KiB | private/no-store; Vary: Cookie |
| /api/admin/condolence-reports | GET, POST | Sesión + contexto de administrador; RPC valida grant activo operations/global, versión y auditoría; no altera el mensaje | M en POST | GET sin cuerpo; POST JSON 4 KiB | no-store |
| /api/admin/audit | GET | Sesión + contexto admin | Administrador global; últimos eventos auditados | — | — | no-store |
| /api/admin/memorials/[memorialId]/qr-plate | GET, POST | Sesión + contexto admin | Admin autorizado; memorial y orden pagada/plan/placas verificados | M en POST | — (POST sin body) | no-store |
| /api/admin/memorials | GET | Sesión + contexto admin | Admin autorizado; listado institucional | — | — | no-store |
| /api/admin/orders/[id] | PATCH | Sesión + contexto admin | Admin autorizado; RPC valida transición, pago y orden | M | JSON 8 KiB | no-store |
| /api/admin/plans | GET, PATCH | Sesión + contexto admin global; PATCH valida precio y ejecuta RPC transaccional que vuelve a validar grant activo y registra auditoría | M en PATCH | PATCH JSON 8 KiB; GET sin cuerpo | no-store |
| /api/admin/orders | GET | Sesión + contexto admin | Admin autorizado; listado y compradores acotados | — | — | no-store |
| /api/admin/overview | GET | Sesión + contexto admin | Métricas agregadas según alcance administrativo | — | — | no-store |
| /api/admin/runtime | GET | Sesión Supabase + contexto admin activo | Lee únicamente el supervisor local en loopback y proyecta estado, proceso, heartbeat y reinicios de cuatro workers; no devuelve errores crudos ni configuración | — | Sin cuerpo; timeout 1,5 s | private/no-store; Vary: Cookie |
| /api/admin/users | GET | Sesión + contexto admin global; directorio paginado de 200 perfiles y grants, búsqueda opcional server-side por nombre/correo o UUID exacto | — | Query q hasta 120 caracteres y offset acotado; sin cuerpo | private/no-store; Vary: Cookie |
| /api/admin/support/tickets | GET | Contexto administrativo activo (operations/global); solo metadatos de las conversaciones, sin cargar mensajes masivos | No aplica | Offset entero acotado; 50 conversaciones por página | private/no-store; Vary: Cookie |
| /api/admin/support/tickets/[ticketId] | GET, PATCH | GET requiere contexto administrativo activo y devuelve mensajes de una conversación en páginas de 50; PATCH registra respuesta append-only y estado permitido mediante RPC que revalida el grant | PATCH same-origin | GET offset entero acotado; PATCH JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/support/tickets | GET, POST | Sesión Supabase; GET limita al user_id autenticado y devuelve solo metadatos paginados; POST crea ticket y primer mensaje atómicamente mediante RPC | POST same-origin | GET 50 conversaciones por página; POST JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/support/tickets/[ticketId]/messages | GET, POST | Sesión Supabase; GET verifica titularidad del ticket y devuelve 50 mensajes por página; POST verifica titularidad y estado replyable antes de añadir mensaje mediante RPC | POST same-origin | GET offset entero acotado; POST JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/admin/render-upload-reviews | GET, POST | Sesión + contexto admin | Administrador global; RPC vuelve a validar grant vigente, exclusión de ruta referenciada, versión/lease y auditoría append-only | M en POST | GET sin cuerpo; POST JSON 4 KiB | no-store |
| /api/checkout | POST | Sesión Supabase | Usuario autenticado; orden propia, catálogo e idempotencia | M | JSON 32 KiB | no-store |
| /api/health | GET | Público; liveness inmediato | Sin dependencias externas; solo status ok | — | — | no-store |
| /api/health/ready | GET | Público; readiness agregado de Supabase, supervisor local y FFmpeg; solo booleanos de disponibilidad | No aplica | Sin cuerpo; probes con timeout acotado | no-store |
| /api/health/live | GET | Público; liveness inmediato del proceso web, independiente de dependencias externas | No aplica | Sin cuerpo | no-store |
| /api/internal/time-capsules/release | POST | Bearer secreto | Tarea interna; secreto comparado en tiempo constante | M; excepción Bearer | — | no-store |
| /api/time-capsules/[purchaseId]/attachments | GET, POST, DELETE | Sesión Supabase | Compra propia, pago aprobado y retención vigente; Storage privado server-side; MIME por firma binaria, tamaño del catálogo y SHA-256; URL firmada de 60 s | M en POST/DELETE | Binario acotado por catálogo y techo 100 MiB; JSON DELETE 4 KiB | private/no-store; Vary: Cookie |
| /api/time-capsules/[purchaseId]/recipients | GET, POST, DELETE | Sesión Supabase | Compra propia, pago aprobado y retención vigente; consentimiento explícito; destino cifrado AES-256-GCM y fingerprint HMAC; sin exponer plaintext; canal siempre draft-only | M en POST/DELETE | JSON POST 8 KiB; DELETE 4 KiB | private/no-store; Vary: Cookie |
| /api/time-capsules/delivery-checkout | POST | Sesión Supabase | RPC service-role reserva compra para cápsula y memorial propios, precio/retención desde catálogo y clave idempotente; Mercado Pago solo inicia preferencia; pago se activa únicamente por webhook verificado | M | JSON 8 KiB | private/no-store; Vary: Cookie |
| /api/memorials/[id]/biography-ai | POST, PATCH | Sesión Supabase | Titular; consentimiento y cuota IA | M | JSON 32 KiB | no-store |
| /api/memorials/[id]/condolences | GET, PATCH, DELETE | Sesión Supabase Auth; GET offset entero no negativo acotado a 100.000, páginas de 50 con orden estable created_at/id; titular/moderador y filas limitadas al memorial propio | M en mutaciones | JSON 16 KiB en PATCH/DELETE; offset acotado | private/no-store; Vary: Cookie |
| /api/memorials/[id]/family | GET, POST, PATCH, DELETE | Sesión Supabase | Titular; solicitudes y vínculos bilaterales por consentimiento | M en mutaciones | JSON 16 KiB en POST/PATCH/DELETE | no-store |
| /api/memorials/[id]/photos | GET, POST, PATCH, DELETE | Sesión Supabase | Titular; preview propio o memorial pago con orden/plan verificados | M en mutaciones | POST multipart 6 MiB total/5 MiB archivo; PATCH/DELETE JSON 8 KiB | no-store |
| /api/memorials/[id]/publication | GET, POST, DELETE | Sesión Supabase | Titular; publicación requiere pago verificado, consentimiento y fotos propias; DELETE revoca | M en POST/DELETE | POST JSON 32 KiB; resto — | no-store |
| /api/memorials/[id]/render | POST | Sesión Supabase | Titular; RPC verifica memorial y orden paga | M | — | no-store |
| /api/memorials/[id]/youtube-approval | POST | Sesión Supabase; auth.getUser(); memorial limitado al user_id autenticado; RPC vuelve a comprobar titularidad, render terminado, MP4 privado y pago aprobado | M | JSON 2 KiB; jobId UUID estricto | private/no-store; Vary: Cookie |
| /api/memorials/[id] | PATCH | Sesión Supabase | Titular; solo borrador propio editable | M | JSON 16 KiB | no-store |
| /api/memorials/[id]/time-capsules | GET, POST, PATCH, DELETE | Sesión Supabase | Titular; cápsulas filtradas por memorial/propietario; RPC valida transiciones | M en mutaciones | JSON 16 KiB en POST/PATCH/DELETE; GET — | no-store |
| /api/memorials/[id]/time-capsules/[capsuleId]/attachments | GET, POST | Sesión Supabase | Titular del memorial y cápsula bloqueada/no vencida; bucket privado; MIME validado por firma binaria, SHA-256 y URL firmada de 60 s | M en POST | Binario streaming hasta 100 MiB | private/no-store; Vary: Cookie |
| /api/memorials/[id]/wizard | PATCH | Sesión Supabase | Titular; orden propia, pago y wizard verificados | M | JSON 16 KiB | no-store |
| /api/memorials | POST | Sesión Supabase | Crea memorial para usuario autenticado; slug único y RLS | M | JSON 16 KiB | no-store |
| /api/orders/[orderId]/memorial | POST | Sesión Supabase | Orden propia; pago, importe y plan reconciliados | M | JSON 16 KiB | no-store |
| /api/orders/[orderId]/status | GET | Sesión Supabase | Solo titular de la orden; tracking_code y eventos consultados bajo RLS owner-only; no modifica pagos ni logística | — | — | private, no-store; Vary: Cookie |
| /api/partner/claim-intake | POST | Sesión Supabase | Usuario autenticado; token hasheado, vencimiento, uso único, plan/importe verificados | M | JSON 16 KiB | no-store |
| /api/partner/counter-orders/[id]/claim-link | POST | Sesión Supabase | Solo aliado; RPC comprueba propiedad del intake | M | — | no-store |
| /api/partner/counter-orders | POST | Sesión Supabase | Perfil partner; comisión/catálogo e idempotencia por aliado | M | JSON 32 KiB | no-store |
| /api/partner/overview | GET | Sesión Supabase; relación partner_accounts activa; cada sección filtra por partner_id = auth.uid() | — | section orders/counterIntakes/settlements; offset entero 0–100.000; páginas de 50 con orden created_at DESC, id DESC | private/no-store; Vary: Cookie |
| /api/preview-drafts/[id]/claim | POST | Sesión + cookie token preview | Claim durable; conserva story_purpose/life_status del borrador en memorials y valida token/lease | M | — | no-store |
| /api/preview-drafts/[id]/photos | POST | Cookie token preview | Solo draft propio y vigente; bucket temporal privado | M | multipart 6 MiB total/5 MiB archivo | no-store |
| /api/preview-drafts/[id] | GET | Cookie token preview | Solo draft propio y vigente; story_purpose/life_status explícitos y signed URLs breves | — | — | no-store |
| /api/preview-drafts/cleanup | POST | Bearer secreto | Tarea interna; solo drafts vencidos/no reclamados y objetos temporales | M; excepción Bearer | — | no-store |
| /api/preview-drafts | POST | Anónimo + rate limit | Preview de persona/mascota con propósito y estado vital validados; token aleatorio, cookie HttpOnly/SameSite y hash DB | M | JSON 16 KiB | no-store |
| /api/public/memorials/[slug]/condolence-reports | POST | Anónimo; memorial publicado, consentimiento de condolencias vigente y mensaje aprobado; clave idempotente y rate limit por mensaje/memorial | M | JSON 4 KiB | no-store |
| /api/public/memorials/[slug]/condolences | GET/POST | GET anónimo read-only sobre vista pública aprobada y paginada; POST anónimo + rate limit | GET offset acotado; POST mensaje validado y moderación pendiente | GET sin cuerpo; POST JSON 16 KiB | no-store |
| /api/public/memorials/[slug]/status | GET | Anónimo | Solo perfil público publicado; GET read-only, sin liberar cápsulas | — | — | no-store |
| /api/public/memorials/[slug]/time-capsule-media | GET | Anónimo | Solo medios de la proyección pública tras consentimiento y liberación; paths internos nunca se aceptan; URL firmada temporal de 60 s | — | — | no-store |
| /api/referrals/capture | POST | Anónimo + rate limit | Código aliado activo consultado en DB; cookie firmada | M | JSON 2 KiB | no-store |
| /api/webhooks/mercadopago | POST | Firma HMAC + consulta API proveedor | Pago, referencia, importe, moneda y estado reconciliados; no confía en body para aprobar | M; excepción headers firma/ID, firma obligatoria | JSON 64 KiB | no-store |
| /api/admin/commissions | GET, POST | Sesión + contexto admin; `section=accounts` y gestión de relaciones comerciales exigen alcance global; la RPC vuelve a validar actor global y que el objetivo sea una cuenta `user` | Lectura paginada; alta/edición/suspensión de `partner_accounts` por RPC transaccional con auditoría append-only; liquidación conserva validación de actor, aliado, órdenes y pago, incluso si la relación está suspendida | M en POST | POST JSON 16 KiB; GET con búsqueda y offset acotado | private, no-store; Vary: Cookie |
| /api/admin/render-upload-review-history | GET | Sesión + contexto admin global; RPC vuelve a validar actor no revocado | No aplica | Query UUID reviewId, límite 1–25 y cursor keyset timestamp/event UUID | no-store |
| /api/admin/videos | GET, POST | Sesión + contexto admin | Inventario limitado de subidas privadas; reintento YouTube por RPC con actor admin autorizado y job validado | M en POST | POST JSON 4 KiB | no-store |
| /api/memorials/[id]/life-status-publication | GET, POST, DELETE | Sesión Supabase; solo titular; exige publicación activa; RPC service_role valida fila, estado vital y versión de consentimiento | POST/DELETE same-origin mediante middleware; POST exige consentimiento true y versión inmemori-life-status-v1 | JSON POST 2 KiB; GET/DELETE sin cuerpo | private/no-store; revocación inmediata |
| /api/memorials/[id]/audio | GET, POST, DELETE | Sesión Supabase | Titular del memorial privado; orden propia paga y plan elegible; reserva/finalización/retiro por RPC service-role | M en POST/DELETE | POST multipart 50 MiB + 256 KiB; resto sin cuerpo | private/no-store |
| /api/memorials/by-slug/[slug]/private-video | GET | Sesión Supabase | Solo titular; memorial publicado propio, pago y plan de video cotejados; job completado y ruta validada; URL firmada temporal del bucket privado | — | — | private/no-store |
| /api/preview-drafts/[id]/recover | POST | Token bearer de recuperación | Rate limit por IP, hash comparado en tiempo constante; rechaza vencidos, reclamados y leases activos; emite cookie HttpOnly | M | JSON 2 KiB | no-store |
| /api/preview-drafts/[id]/recovery-link | POST | Cookie HttpOnly del borrador | Solo titular de cookie; rota token mediante compare-and-swap y fences de claim/cleanup/vencimiento | M | Sin cuerpo | no-store |

## Hallazgos y límites residuales
1. El límite global middleware de 10 MiB valida Content-Length declarado; los lectores streaming por endpoint protegen también cuerpos chunked. Multipart conserva 6 MiB.
2. Preview anónimo y referrals ahora usan el lector JSON común, validan Content-Type y devuelven 413 sin duplicar lógica.
3. Todas las respuestas API heredan no-store global desde next.config.mjs; las respuestas privadas GET de preview, portal aliado y galería también declaran no-store/Vary a nivel de handler.
4. Limpieza de previews devuelve contadores de fallos por categoría (metadatos, Storage, borrado), sin IDs ni paths. El worker conserva metadata cuando una fase falla y registra solo fase/tipo de excepción, nunca identificadores ni rutas.
5. Revocación de publicación primero oculta perfil/fotos y conserva paths en media_items; si Storage falla, Retirar se puede reintentar. Tras borrar objetos, limpia los paths. No validado contra Storage remoto.
6. El middleware rechaza mutaciones cookie-authenticated sin Origin/Referer, salvo integraciones server-to-server con Bearer o headers de webhook; el webhook verifica firma HMAC.
7. Errores de negocio siguen siendo 400; el lector reserva 413 para exceso y 400 para JSON/Content-Type inválido.

No ejecutado: pgbench, migración 023, migraciones remotas, Docker build, contenedores, Next build, E2E real, credenciales ni despliegues.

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
- La ruta `GET /api/public/memorials/[slug]/status` consulta exclusivamente la vista pública `public_memorial_profiles`; incorpora `story_purpose` y el `life_status` filtrado por consentimiento en la migración 058.
- Ambos valores forman parte de `contentRevision`; la copia local se invalida al reconectar si cambia el propósito o se otorga/revoca el consentimiento de estado vital. La consulta sigue siendo una allowlist de datos públicos.
- No se modifica RLS, grants, roles, publicación ni Storage. La CI automática del Hito 197 valida el contrato; no hubo operaciones remotas.

 
### Hito 198 — contrato de orquestación del procesador de privacidad (2026-12-26)
- Se verifican por CI el orden de tratamiento de datos y eliminación Auth, y la salida inmediata de las solicitudes que requieren revisión manual.
- Sin cambios de autorización, grants, RLS, datos remotos o Storage. La compuerta de tratamiento sigue cerrada.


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


## Hito 351 — inventario de entrega privada de cápsulas y retención (2027-01-01)

Se incorporan al inventario las tres rutas versionadas de checkout, destinatarios y adjuntos privados. Los destinatarios se almacenan cifrados con autenticación AEAD y quedan en estado borrador; no se habilita ningún canal ni se crean trabajos de entrega mientras falte un adaptador oficial. Los adjuntos se almacenan en bucket privado, con límites, inspección de firma binaria, hash SHA-256 y enlaces firmados breves. La migración de limpieza por vencimiento y el worker de Storage se versionan para validación, pero permanecen sin aplicar ni liberar en Supabase remoto. No se agregan permisos browser ni acceso público a datos o Storage.
