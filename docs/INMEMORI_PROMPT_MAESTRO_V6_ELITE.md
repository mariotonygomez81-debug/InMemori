# INMEMORI — BLUEPRINT ÉLITE AUDITADO V6
## Arquitectura maestra de producción

**Plataforma SaaS:** InMemori — Cola Asíncrona IA, Generador STL 3D Matemático, Modo Offline PWA y Portal B2B.

> Transcripción estructurada del PDF fuente `Prompt_Maestro_InMemori_v6_Elite.pdf` (7 páginas). SHA-256 del original: `0087ab09c20ac2089d8313e231e37870bbc4273058cf6daada239c8968db05b1` (103.914 bytes). El PDF original fue aportado en la conversación; este Markdown conserva su contenido textual para consulta y búsqueda en GitHub.

## Mejoras de ingeniería v6
1. Procesamiento de video por cola asíncrona `render_jobs`, worker en segundo plano y progreso en tiempo real vía Supabase Realtime para evitar timeouts y caídas de RAM en Render.
2. Vista previa gratuita antes de pagar.
3. Mallas 3D `.stl` sólidas (watertight) en Python para cambio de filamento bicolor.
4. Modo Cementerio Sin Conexión (PWA) y geolocalización GPS exacta de la lápida.
5. Restauración facial IA de fotos antiguas y Portal de Aliados B2B (marmolerías/funerarias).

## 1. Identidad oficial y diferenciales
- Marca: **InMemori**.
- Subtítulo: **HOMENAJES DIGITALES • MEMORIAS QUE TRASCIENDEN**.
- Eslogan para familias: **Sus historias viven para siempre.**
- Eslogan para redes: **Escanea, recuerda y vuelve a sentir.**
- URL corta QR: `/m/[slug]`, con baja densidad de módulos QR para impresión 3D nítida en ASA/PETG.
- Infraestructura prevista: GitHub (InMemori), Supabase (InMemori), Render (InMemori).
- Paleta: Alabastro `#FAF9F6`, Pizarra `#0F172A`, Dorado `#D97706`.
- Tipografías: Playfair Display (títulos) e Inter (UI).
- Logo: isotipo vectorial cuadrado de QR estilizado en azul pizarra, tres esquinas de posicionamiento y módulos que enmarcan una llama eterna dorada; texto InMemori en Playfair Display. Variantes `default`, `inverted`, `icon-only`. El documento indica el componente `/src/components/brand/InMemoriLogo.tsx`; el nombre del componente aparece omitido en el PDF.
- Diseño 100% mobile-first, alto contraste y legibilidad bajo luz solar directa en cementerios.

### Paquetes comerciales indicados en el documento (ARS)
- **Esencial — $35.000:** 1 placa 3D + 15 fotos + biografía IA.
- **Homenaje — $50.000:** 1 placa 3D + video IA + GPS de lápida.
- **Legado — $70.000:** 2 placas 3D + llavero + voz IA + árbol familiar + cápsula del tiempo.

## 2. PROMPT 0 — Arquitectura Staff-Level, identidad y reglas cero fallos

Actuar como Staff Full-Stack Software Architect y DevOps Principal. El documento declara que ya existen el repositorio GitHub InMemori, el proyecto Supabase InMemori y el servicio Render InMemori. Construir la plataforma SaaS Memorial Tech **InMemori**.

### Identidad y diseño obligatorio
- Marca, subtítulo y eslogan según la sección anterior.
- `/src/components/brand/InMemoriLogo.tsx`: QR estilizado en `#0F172A`, llama eterna `#D97706`, Playfair Display; variantes `default`, `inverted`, `icon-only`.
- Fondo `#FAF9F6`, primario `#0F172A`, acento `#D97706`.
- Mobile-first y legibilidad en exterior.

### Decisiones de arquitectura críticas
1. Stack: Next.js 14+ (App Router, TypeScript estricto), Tailwind CSS, Shadcn/UI, Lucide Icons, Zod (validación de esquemas en todas las APIs), Supabase (`@supabase/ssr`, PostgreSQL, Auth, Storage, Realtime).
2. Video sin timeouts: nunca ejecutar FFmpeg dentro de una respuesta HTTP síncrona. Tabla cola `render_jobs` en Supabase procesada por worker en segundo plano, concurrencia controlada (`CONCURRENCY=1`), liberación explícita de memoria y progreso 0–100% vía Supabase Realtime. **Al finalizar cada video homenaje, el sistema debe subirlo automáticamente al canal de YouTube autorizado por InMemori mediante YouTube Data API, con `privacyStatus=private` (nunca público ni no listado por defecto), y guardar el ID/URL y estado de sincronización en Supabase.** La integración debe usar OAuth 2.0 y credenciales/tokens almacenados únicamente como secretos; contemplar consentimiento/autorización del titular del canal, renovación/revocación de tokens, reintentos idempotentes, límites/cuota de API, errores y reconciliación. No considerar la carga completada hasta confirmar la respuesta de YouTube; si falla, conservar el MP4 en almacenamiento privado y permitir reintento. No publicar automáticamente ni cambiar la privacidad sin autorización explícita.
3. Prueba gratis antes de pagar (Draft Memorial): borrador interactivo gratuito con 3 fotos y biografía IA antes de pedir tarjeta/pago.
4. Manufactura 3D: archivos `.stl` sólidos (watertight), script Python (`qrcode` + `numpy-stl`), base Z 0.0–2.0 mm y relieve QR + texto `inmemori.ar` Z 2.0–3.2 mm para cambio bicolor `M600`.
5. Diferenciadores: GPS de parcela (“Cómo llegar a la lápida”), modo offline PWA/Cache API, restauración de fotos antiguas con IA, cápsulas del tiempo programadas, árbol genealógico enlazado y portal de comisiones B2B para marmolerías/funerarias.

### Regla de ejecución
Código completo, tipado estricto, manejo de errores estructurado (`try/catch` y respuestas JSON estándar), sin `// TODO` ni fragmentos truncados.

## 3. Prompts ejecutables por etapa

### ETAPA 1 — Base de datos blindada, cola Realtime, Auth y roles B2B
**PROMPT 1 — Migración SQL Supabase, cola asíncrona y configuración base**

Ejecutar en el repositorio InMemori:
1. Crear `.env.example` con:
   - `NEXT_PUBLIC_APP_URL=https://inmemori.onrender.com`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `HUGGINGFACE_API_TOKEN` (opcional para restauración facial)
   - `MERCADOPAGO_ACCESS_TOKEN`
   - `MERCADOPAGO_WEBHOOK_SECRET`
   - `ADMIN_EMAIL`
2. Crear `supabase/migrations/001_inmemori_elite_schema.sql` listo para revisión y ejecución en SQL Editor:
   - `profiles`: id (uuid PK ref auth.users), full_name, email, phone, role (`user | admin | partner`), partner_code unique, commission_rate numeric default 0.20, created_at. Trigger `handle_new_user` asigna `admin` si email coincide con `ADMIN_EMAIL`.
   - `plans`: id, slug (`esencial | homenaje | legado`), name, price_ars (35000, 50000, 70000), max_photos, includes_ai_video, includes_voice_narration, plaques_count, features jsonb e INSERT inicial de los tres planes.
   - `orders`: id, user_id, plan_id, partner_id ref profiles, status (`draft | pending_payment | paid | queued_render | ready_to_print | printed | shipped`), amount_ars, commission_ars integer default 0, mp_preference_id, mp_payment_id, shipping_data jsonb, tracking_code, created_at.
   - `memorials`: id, user_id, order_id, slug unique not null, category (`person | pet | historical`), full_name, birth_date, death_date, epitaph, biography_raw, biography_ai_enhanced, cover_photo_url, cemetery_name, grave_lat, grave_lng, grave_sector_notes, is_public default true, is_preview_draft default true, access_pin, youtube_unlisted_url, generated_video_url, linked_family_slugs text[] default '{}', created_at.
   - `render_jobs`: id uuid PK, memorial_id ref memorials on delete cascade, status (`pending | processing | completed | failed`), progress integer default 0, current_step default 'En cola', error_log, options jsonb (voice_id, music_track, include_restoration), created_at, updated_at. Habilitar publicación `supabase_realtime` para `render_jobs`. Persistir también el estado de subida a YouTube (pendiente/procesando/subido/error), `youtube_video_id`, URL, fecha de subida y último error, con restricciones de acceso; los tokens OAuth nunca se guardan en estas tablas.
   - `media_items`, `condolences` (is_approved default false) y `time_capsules` (unlock_date).
   - RLS estrictas para todas las tablas y buckets `memorial-uploads` (privado) y `memorial-public` (público).
3. Implementar clientes Supabase, configuración Playfair Display + Inter, paleta oficial y `middleware.ts` de protección de rutas `/dashboard`, `/admin`, `/partner`.

### ETAPA 2 — Landing page, prueba gratis y Mercado Pago
**PROMPT 2 — Landing Page, demo interactiva sin registro y checkout B2B/B2C**
1. `/src/app/page.tsx`:
   - Navbar con logo y CTA **Crear Vista Previa Gratis**.
   - Hero con simulador interactivo del escaneo de placa QR 3D sobre lápida.
   - Formulario sin registro para hasta 3 fotos, nombre y fechas; genera vista previa real en `/preview/[tempId]`. CTA **Activar Homenaje de por Vida y Pedir Placa 3D** enlaza registro/pago y vincula el borrador.
   - Comparativa de planes Esencial, Homenaje y Legado Familiar; referido `?ref=MARMOLERIA_X` guardado en cookie para comisión automática.
   - Tecnología ASA/PETG resistente UV, adhesivo 3M VHB, GPS, lectura offline y sección B2B.
2. Checkout y webhook: `/src/app/api/checkout/route.ts`, `/src/app/api/webhooks/mercadopago/route.ts`. Validación Zod, comisión por `partner_code` válido, preferencia Mercado Pago y verificación criptográfica/API en webhook antes de marcar `orders.status='paid'`.
3. Portal `/src/app/partner/page.tsx`: enlace/código de referido, ventas, comisiones acumuladas y carga de pedidos para clientes en mostrador.

### ETAPA 3 — Wizard IA y worker asíncrono
**PROMPT 3 — Wizard con progreso Realtime y worker Python**
1. Wizard `/src/app/dashboard/create/[orderId]/page.tsx`:
   - Paso 1: identidad, categoría Persona/Mascota, fechas, epitafio, slug corto `/m/...`, PIN opcional, mapa o captura GPS actual y notas de sector/manzana.
   - Paso 2: botón **Redactar Historia Emotiva con IA**, endpoint `/src/app/api/ai/enhance-bio/route.ts`, modelo `gemini-2.5-flash`, tono cálido, respetuoso y sin clichés.
   - Paso 3: galería drag-and-drop, compresión en navegador con `browser-image-compression`; toggle restauración IA con consentimiento explícito por foto, endpoint `/src/app/api/ai/restore-photo/route.ts`, GFPGAN por defecto (CodeFormer solo con derechos comerciales) mediante un Inference Endpoint dedicado de Hugging Face configurado por `HUGGINGFACE_RESTORATION_ENDPOINT`; token opcional solo servidor. Sin endpoint/token, se conserva la foto original y no se llama al proveedor. La API devuelve una vista previa temporal; el original no se reemplaza hasta confirmación expresa del usuario. Música instrumental y voces `es-AR-ElenaNeural` o `es-AR-TomasNeural`.
   - Paso 4: crear `render_jobs(status='pending')`; barra suscrita a Supabase Realtime con progreso por etapa.
2. Worker `/workers/queue_worker.py`: daemon Python consulta cada 5 segundos trabajos `pending`, uno a la vez. Progreso: descarga imágenes (15%), Edge-TTS (35%), FFmpeg 720p HD con Ken Burns, crossfade, audio ducking y marca de agua InMemori (65%), guarda primero el MP4 en Storage privado y luego lo sube automáticamente al canal YouTube conectado mediante YouTube Data API OAuth 2.0 con privacidad `private` (85%). Persistir el ID/URL y resultado de YouTube; confirmar la subida antes de marcar el tramo como completado. Implementar reintentos idempotentes y recuperación sin duplicar videos, manejo de cuota/token expirado y estado de error recuperable. Si YouTube no está autorizado o la subida falla, conservar el MP4 privado y dejar el job en estado recuperable; nunca hacerlo público ni no listado como fallback. Limpiar `/tmp`, actualizar pedido y job al finalizar (100%).

### ETAPA 4 — Perfil público PWA offline-first y generador STL
**PROMPT 4 — Experiencia en cementerio y manufactura STL 3D**
1. Perfil `/src/app/m/[slug]/page.tsx`:
   - SSR rápido. El video homenaje se aloja automáticamente en YouTube con privacidad **Privado**. Importante: un video privado solo puede verlo el propietario del canal y las cuentas que este autorice; por tanto, no debe prometerse reproducción abierta a familiares/visitantes desde una página pública. Para mostrarlo a cualquier visitante será necesaria una decisión explícita de privacidad distinta, con consentimiento y explicación previa; nunca cambiarlo automáticamente a no listado/público. La página debe detectar el estado de acceso y ofrecer una alternativa segura (por ejemplo, reproducción del archivo autorizado desde almacenamiento privado para el propietario). Mantener `rel=0&modestbranding=1` cuando corresponda y botón **Guardar para ver sin señal (Offline)** con Service Worker/Cache API para página, textos y fotos.
   - GPS **Cómo llegar a la lápida** si hay coordenadas: ruta peatonal Google Maps y notas sector/manzana.
   - Historia, galería Lightbox, audios, árbol genealógico conectado, cápsula del tiempo con contador hasta `unlock_date`, libro de condolencias con vela virtual y moderación previa.
2. Panel `/src/app/admin/page.tsx` y worker `/workers/generate_stl.py`: pedidos, liquidación de comisiones B2B y estado/URL del video privado de YouTube; mostrar errores de autorización/subida y permitir reintentar sin duplicar el video. No ofrecer publicación pública/no listada sin consentimiento expreso.
   - Endpoint `/api/admin/generate-3d/[memorialId]/route.ts`, Python `qrcode` (error correction H, 30%) + `numpy-stl`, malla watertight.
   - Placa 80 × 80 × 2.0 mm, esquinas redondeadas, margen silencioso 5 mm.
   - Relieve QR Z=2.0–3.2 mm; pausa impresión capa 2.2 mm para cambio blanco/negro mate; dominio `inmemori.ar` en borde inferior.
   - Descarga STL y SVG.

### ETAPA 5 — Docker, arranque dual y Render
**PROMPT 5 — Dockerfile con supervisor (web + worker), render.yaml y tests**
1. `/start.sh` y Dockerfile multi-stage basado en `node:20-slim`; instalar ffmpeg, Python 3, pip y `edge-tts`, `qrcode[pil]`, `numpy`, `numpy-stl`, `supabase`, `requests`.
2. Arranque paralelo del worker `python3 /app/workers/queue_worker.py` con reinicio automático si falla y servidor `npm run start`; propagar SIGTERM correctamente.
3. `render.yaml`: servicio InMemori, `env: docker`, `healthCheckPath: /api/health`, auto-deploy desde `main`; endpoint `/src/app/api/health/route.ts` valida Supabase, ffmpeg y worker.
4. `GUIA_LANZAMIENTO_INMEMORI.md`: pasos exactos para activar Supabase, subir GitHub, desplegar Render y probar E2E.

## 4. Flujo operativo diario esperado
1. **Captación:** cliente o aliado B2B crea borrador gratis; pago y comisión calculados automáticamente.
2. **Cola IA:** worker restaura fotos, genera voz argentina, renderiza MP4 con FFmpeg y publica progreso Realtime; sin bloquear servidor web.
3. **Placa STL:** administración descarga STL extruido con QR + `inmemori.ar`; intervención humana mínima para laminar con pausa bicolor e imprimir.
4. **Cementerio:** visitante escanea QR, navega por GPS y guarda perfil offline; QR dinámico vitalicio.


## HITO 036 — Reconciliación segura de Storage público (regla obligatoria añadida 2026-12-17)

La limpieza de objetos de `memorial-public` debe ser segura ante concurrencia, caídas parciales y reintentos:

1. **Prohibido borrar con un SELECT seguido de Storage DELETE sin exclusión transaccional.** El worker debe reclamar lotes mediante RPC PostgreSQL con `FOR UPDATE SKIP LOCKED`, token de lease por fila y límite validado (1–500). No debe existir fallback directo a `media_items`: si la migración/RPC no está disponible, fallar cerrado sin borrar objetos.
2. **Serialización con publicación:** una fila con lease de limpieza no puede volver a `public_visible=true`. El trigger de base de datos rechaza esa transición mientras el lease exista. La publicación/revocación y la limpieza se coordinan por locks de fila y el lease persistido.
3. **Orden irreversible controlado:** reclamar lease → eliminar objeto del bucket público → confirmar por RPC usando ID, ruta y token de lease → limpiar referencia DB. Nunca limpiar la referencia antes de que Storage confirme la eliminación. Ningún endpoint de publicación/revocación puede borrar objetos ni limpiar referencias por fuera del worker con lease; la publicación solo consulta si hay pendientes y devuelve 503 para reintentar, mientras que la revocación oculta inmediatamente el memorial y deja el borrado al worker.
4. **Fallo parcial:** si Storage falla, liberar lease con backoff exponencial acotado. Si Storage elimina y la confirmación DB falla, conservar referencia y lease; al expirar el lease, reclamar y repetir la eliminación idempotente antes de completar. Un token vencido/reemplazado no puede confirmar el trabajo de otro worker.
5. **Concurrencia multiworker:** `SKIP LOCKED` y tokens DB son obligatorios; un mutex de proceso no es suficiente. Los leases duran 15 minutos y las operaciones deben tener timeout inferior al lease en el despliegue. La publicación sigue bloqueada mientras exista token, incluso vencido, hasta completar/liberar/reclamar.
6. **Lotes y retención:** máximo 500 por RPC; worker por defecto 100. `public_storage_cleanup_requested_at` registra antigüedad real de pendiente; las filas antiguas se priorizan. Backoff de 30 segundos a 1 hora evita que fallos persistentes monopolicen cada lote. Las reservas de nuevas rutas ocultas reciben 15 minutos de gracia para que finalice la carga de publicación; las revocaciones son elegibles inmediatamente. Alerta agregada si hay fallos o pendientes de 24 horas; nunca registrar rutas, IDs, datos personales ni tokens.
7. **Privacidad API:** las 35 rutas deben devolver errores genéricos y seguros; no reflejar `error.message`, stacks, hints, rutas de Storage ni detalles internos. Los controles estáticos no sustituyen pruebas de autorización/RLS/Storage reales.
8. **Migraciones:** la migración 024 queda versionada y requiere revisión/autorización antes de aplicarse. Migración 023 y 024 deben permanecer fuera de cualquier cadena automática de migración hasta autorización expresa. Render AutoDeploy permanece OFF.
9. **Restricciones de validación:** no ejecutar Docker build, iniciar contenedores, `npm run build`, E2E real, pgbench, migraciones remotas ni configurar credenciales salvo autorización expresa. Los tests unitarios/mocks y CI estático no prueban el comportamiento real de PostgreSQL o Storage.
10. **Cierre de etapa:** actualizar este Prompt Maestro e Historial Maestro. Señalizar visualmente el cierre con 🔔; el chat no debe afirmar que emitió audio físico si la interfaz no ofrece reproducción de sonido.

---
**InMemori — Homenajes Digitales • Memorias que Trascienden.** Blueprint Ejecutivo de Ingeniería v6 (Edición Élite).


### Endurecimiento adicional Hito 036 — claves de Storage no reutilizables
- Cada intento de copiar una fotografía a `memorial-public` genera una clave inmutable y única (`memorialId/mediaId/publicationAttemptUUID.ext`). No reutilizar claves históricas: Storage no implementa fencing por token.
- La RPC SQL valida el UUID del intento y el trigger rechaza cualquier cambio de ruta mientras exista un token de lease, incluso si expiró pero no fue reclamado/liberado.
- No declarar resuelta la concurrencia de dos POST hasta que una reserva transaccional previa a las cargas serialice el intento y evite objetos huérfanos.

- El trigger de lease debe rechazar cualquier cambio de ruta (incluido NULL) mientras exista token, excepto dentro de la RPC de completion que verifica media_id, path y token y habilita una marca local de transacción no reutilizable fuera de esa RPC.


### Hito 036 — inmutabilidad de objetos publicados
- Las cargas a `memorial-public` deben usar claves UUID únicas por intento y `upsert: false`. No sobrescribir nunca un objeto existente; una colisión o reutilización debe fallar de forma cerrada.
- La prueba estática de publicación comprueba que el endpoint no habilite sobrescrituras.
- Límite P0 conservado: dos POST simultáneos pueden superar la consulta inicial de pendientes antes de reservar rutas. La clave única evita que un DELETE obsoleto alcance una ruta posterior, pero no sustituye una reserva transaccional previa por memorial. No declarar resuelta la concurrencia hasta implementar y verificar esa reserva en PostgreSQL.


### Hito 036 — reserva transaccional de publicación (P0)
- Antes de cualquier operación de Storage en el POST de publicación, adquirir mediante RPC una reserva PostgreSQL por memorial, owner y UUID criptográfico de intento. La fila de memorial se bloquea con `FOR UPDATE`; `memorial_id` es clave primaria de la reserva, de modo que solo un intento vigente puede existir por memorial.
- La reserva expira como máximo a los 15 minutos. El UUID de reserva forma parte de todas las claves inmutables `memorialId/mediaId/attemptUUID.ext`; mantener `upsert: false`. Registrar cada path oculto en `media_items` antes de cargarlo.
- No permitir que una reserva vencida se reemplace mientras queden paths ocultos pendientes de limpieza. La recuperación depende exclusivamente del worker de Storage con lease; nunca borrar Storage inline desde el endpoint.
- La RPC `publish_memorial_secure_reserved` debe validar memorial, owner, UUID y expiración bajo locks, llamar en la misma transacción a la RPC de negocio `publish_memorial_secure` definida en 024 y consumir la reserva solo al confirmar éxito. Mantener compatibilidad de la firma 024; no duplicar ni debilitar sus validaciones.
- Ante error, liberar únicamente la reserva del intento actual; los paths registrados permanecen ocultos y el worker los reconcilia. Si el proceso cae o la liberación falla, la expiración permite recuperación, pero no habilita otro intento hasta limpiar las referencias pendientes.
- Añadir contratos estáticos para concurrencia/exclusión, orden reserva antes de Storage, expiración, rollback, recuperación y compatibilidad 024. Diferenciar siempre pruebas estáticas de validación PostgreSQL/Storage real.
- Migración 025 queda versionada y no aplicada. Mantener 023/024/025 fuera de cualquier ejecución de migraciones; no iniciar contenedores, Docker build, `npm run build`, E2E real, pgbench, Supabase remoto ni Render sin autorización expresa.
- Al cerrar cada subtramo, actualizar Historial Maestro, matriz de seguridad y este Prompt Maestro; reportar el estado real del CI y señalizar con 🔔.

- Cada registro de ruta en `media_items` debe pasar por `stage_memorial_publication_media_path`, que revalida y bloquea memorial + reserva + intento + expiración en la misma transacción. Prohibido el UPDATE directo desde el handler: evita que un POST antiguo despierte después del vencimiento y registre paths fuera de su reserva.

- La tabla de reservas no debe conceder DML directo a `service_role`; la ejecución directa de la RPC legacy `publish_memorial_secure` debe revocarse a `service_role`, manteniendo su firma y permitiendo su invocación únicamente desde el wrapper `SECURITY DEFINER` validado.

- Antes de validar o aplicar 025, comprobar que el archivo no contiene funciones duplicadas/truncadas, que cada bloque `as $$` tiene su cierre `$$;`, que los cuatro RPC están completos y que el path se valida contra memorial/media/attempt + extensión. Las pruebas estáticas deben describir RPC staging y no exigir UPDATE directo desde el handler. Resolver fallos reales del CI sin debilitar aserciones.

### Estado de continuidad 2026-12-17 — migración 025 reconstruida
- La versión truncada/duplicada de 025 fue reemplazada por una definición completa. No aceptar commits intermedios ni archivos concatenados como versión válida.
- CI estático final #50176665604 (run 215) SUCCESS, 84 pruebas ejecutadas, sobre el commit de matriz `3bc8f7fcf0580a8d100822a0fbe7c2cdad0707d0`. No se ejecutó PostgreSQL ni Storage real; no confundir contratos estáticos con integración.
- Mantener 023/024/025 sin aplicar hasta autorización expresa. El siguiente tramo continúa la auditoría estática de privacidad, errores, CSRF y autorización de las 35 rutas API; al terminar cada tramo, actualizar este Prompt, matriz e Historial y ofrecer botón Continuar.


### Auditoría de privacidad/API — continuación 2026-12-17
- Mantener inventario de exactamente 35 rutas y matriz sincronizada.
- Toda excepción de proveedor, Storage o base de datos debe convertirse en respuesta genérica; nunca serializar error.message, stack, detalles de proveedor ni rutas internas. Las compensaciones de Storage deben ser best-effort y no reemplazar la respuesta segura.
- getAdminContext() debe fallar cerrado ante cualquier excepción de sesión, RPC de autorización o inicialización del cliente privilegiado.
- Las consultas cuyo resultado determina estado de elegibilidad (por ejemplo, placas QR) deben devolver error genérico 503 ante fallo; nunca convertir un error de consulta en estado falso/ausente.
- No ampliar excepciones CSRF: mutaciones con cookies requieren metadatos same-origin; integraciones server-to-server conservan autenticación de bearer o firma criptográfica verificada en el handler.
- Los tests estáticos nuevos deben ejecutarse dentro de DockerRuntimeStaticContractTests, no dentro de la suite de integración live. CI exclusivamente estático y sin contenedores.


- Resultado de auditoría API 2026-12-17: CI estático #50177362753 SUCCESS, 88 pruebas; commit de código/pruebas validado 4793de12961fe28692e49c1ec69116ea66679655. La matriz documenta los hallazgos corregidos. No declarar pruebas de integración ni validación real de PostgreSQL/Storage.

### Auditoría de autorización por recurso y sesiones — 2026-12-17
- Mantener comprobación estática del inventario de 35 rutas API.
- Toda lectura/escritura privilegiada de recursos del titular debe vincular memorial/order/media/capsule/family resource con user.id y owner_id; los recursos partner deben usar partner_id de la sesión y RPC debe volver a validar propiedad.
- La vista previa anónima requiere token aleatorio de 256 bits, hash persistido, cookie HttpOnly + Secure en producción + SameSite=Lax + path por borrador + TTL explícito, comparación de hash, expiración y rechazo de borradores reclamados.
- Endpoints públicos deben proyectar solo campos estrictamente necesarios; escritura de condolencias únicamente por RPC segura con rate limit.
- CI estático de esta ampliación #50177923315 SUCCESS, 92 pruebas, commit validado 300120cad926c57d43c6001c7b27b67f538089df. No se ejecutaron contenedores ni pruebas runtime.
- Pendiente integración autorizada para confirmar comportamiento real de cookie/session refresh, expiración del proveedor, políticas RLS y bucket privado; no inferirlo de contratos estáticos.



### Hito 036 — leases de recuperación y limpieza de vistas previas (2026-12-17)

- Hallazgo real: la limpieza de previews vencidos seleccionaba borradores, eliminaba fotos en Storage y recién después intentaba borrar la fila con condición `claimed_at IS NULL`. La condición final no impedía que una reclamación copiara fotos al mismo tiempo que el limpiador las eliminaba.
- Se versionó `supabase/migrations/026_leased_preview_draft_cleanup.sql` (no aplicada). Agrega leases separados para limpieza y transferencia de claim, con tokens por operación, expiración y recuperación.
- `claim_expired_preview_drafts` reclama lotes con `FOR UPDATE SKIP LOCKED`, máximo 500, tras una gracia de 15 minutos desde el vencimiento. La confirmación y liberación validan el token exacto; un worker obsoleto no puede completar el lease nuevo.
- `reserve_preview_photo` rechaza borradores bajo lease. Antes de copiar fotos temporales a `memorial-uploads`, el endpoint de claim obtiene `reserve_preview_draft_claim`; la RPC final exige el token y consume el lease en la misma transacción que vincula el memorial.
- Worker `workers/preview_cleanup.py` y endpoint protegido `/api/preview-drafts/cleanup` usan exclusivamente claim → Storage remove → complete. Fallos Storage liberan el lease; fallos de confirmación conservan referencia/lease para reintento. Se mantienen fotos y borrador si Storage no confirma.
- Los handlers de claim, carga y limpieza declaran `maxDuration = 300`; la duración efectiva del runtime debe verificarse antes de producción. El lease dura 15 minutos y no constituye fencing nativo de Storage ante una llamada externa que continúe después de vencer.
- Se añadieron contratos estáticos para el orden claim/Storage/complete, exclusión de claim y upload, expiración, token no nulo, límites de lote y fail-closed de RPC. El workflow CI ahora ejecuta también `test_preview_cleanup`.
- **CI estático #50179397098: SUCCESS, 101 pruebas**, commit de código validado `2ef124c3498497a146689e37a2446c474b653bc3`. El job ejecutó unittest estático; no inició Docker, PostgreSQL ni contenedores.
- **Pendiente de consistencia en galería paga:** el DELETE de foto elimina Storage antes de confirmar la baja del registro; un fallo posterior de RPC puede dejar metadata apuntando a un objeto ausente. En reemplazos, la fila anterior se elimina en la RPC de finalización y el borrado del objeto viejo es best-effort, por lo que puede quedar un objeto huérfano. Requiere cola privada de limpieza/reconciliación separada; no se declara corregido en este subtramo.
- Las migraciones 023/024/025/026 permanecen sin aplicar. No se ejecutaron Docker, contenedores, build, E2E real, pgbench, Supabase remoto ni Render.



### Hito 036 — cola privada transaccional para fotografías pagas (2026-12-17)

- Hallazgos confirmados en `src/app/api/memorials/[id]/photos/route.ts` y migración 014: DELETE eliminaba primero el objeto Storage y luego la fila; un fallo de la RPC dejaba metadata `ready` apuntando a un objeto inexistente. En reemplazos, `finalize_paid_memorial_photo` eliminaba la fila anterior antes del borrado best-effort del objeto viejo. La compensación de una carga fallida también eliminaba la fila `pending` aunque la eliminación del objeto pudiera fallar.
- Se versionó `supabase/migrations/027_paid_photo_storage_cleanup_queue.sql` (no aplicada). Crea `paid_photo_storage_cleanup` privada con RLS habilitada, acceso solo service_role, unicidad por media_id/ruta, intentos, vencimiento de lease, backoff y códigos de error controlados. `media_items.upload_status` admite `pending`, `ready` y `deleting`.
- DELETE ahora es una transición DB atómica: fila pasa a `deleting`, se encola el objeto y la API responde 202. La galería y el render consultan solo filas `ready`; metadata y ruta permanecen hasta que Storage confirme y la RPC complete elimine cola + fila en una transacción.
- Reemplazo conserva la foto anterior como `ready` mientras se sube la nueva. La RPC de finalización publica la nueva y cambia la anterior a `deleting`/cola dentro de la misma transacción. El endpoint ya no borra directamente el objeto viejo.
- `release_paid_memorial_photo` conserva la ruta y encola cargas `pending` fallidas. El claim del worker reconcilia cargas abandonadas tras 15 minutos, recuperando solicitudes que terminaron abruptamente antes de ejecutar compensación.
- Worker `workers/paid_photo_cleanup.py` reclama lotes 1–500 con `FOR UPDATE SKIP LOCKED`, token aleatorio y lease de 15 minutos. Storage remove precede a complete; error libera lease con backoff exponencial hasta 6 h; fallo de confirmación conserva cola/metadata para retry tras expiración. Token antiguo no completa una reclamación nueva.
- El scheduler de limpieza es un hilo independiente dentro del render worker para que trabajos FFmpeg largos no retrasen la limpieza. Intervalo configurable `PAID_PHOTO_CLEANUP_INTERVAL_SECONDS` (mínimo efectivo 60 s). API de galería limita ejecución a 300 s frente al lease de 15 min.
- Se reemplazó también el RPC legacy `delete_paid_memorial_photo` para que encole en lugar de borrar metadata directamente. El endpoint DELETE usa `request_delete_paid_memorial_photo`.
- Contratos estáticos nuevos: flujo DELETE y reemplazo, metadata retenida, cola privada, RLS/grants, leases y token fencing, backoff, barrido de uploads abandonados, orden de locks, scheduler independiente, límites y fallos Storage/RPC. CI estático #50181849124: SUCCESS, 113 pruebas, commit validado `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`.
- Riesgo residual: la semántica real de Storage `remove` ante un objeto ya inexistente, los tiempos reales de lease y la concurrencia PostgreSQL/Storage requieren prueba de integración en staging autorizada. El contrato estático no prueba el comportamiento del proveedor. Un objeto externo que permanezca en vuelo más allá del lease no puede ser cercado por PostgreSQL; la ruta tiene límite configurado de 300 s, pero debe verificarse en runtime.
- Migraciones 023/024/025/026/027 no aplicadas. No se ejecutaron Docker, contenedores, build, E2E real, pgbench, Supabase remoto ni Render; AutoDeploy sin cambios.



### Addendum de revisión estática final — Hito 036

- Se añadió `guard_paid_photo_cleanup_reference`: mientras existe una fila de cola, bloquea cambios en ruta, owner, memorial o estado de la media. La FK de la cola es restrictiva; el completion elimina primero la cola con token válido y después la fila metadata en la misma transacción.
- El barrido de uploads `pending` abandonados quedó acotado por `p_limit` y usa `FOR UPDATE SKIP LOCKED`, evitando una actualización masiva no acotada en cada ciclo.
- Se corrigieron y verificaron los delimitadores PL/pgSQL de las nueve funciones de la migración 027; el contrato estático valida 18 delimitadores dobles, 9 funciones y ausencia de delimitadores simples.
- **CI estático final #50181849124: SUCCESS, 113 pruebas**, commit validado `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`. El job ejecutó exclusivamente unittest de contratos estáticos.
- Persisten las limitaciones ya declaradas: no se probó Storage/PostgreSQL real; verificar el remove de objetos ausentes, concurrencia de leases y timeout efectivo en staging antes de aplicar/desplegar.



### Cierre de verificación del subtramo

- Se acotó también el backoff para que el primer reintento espere 30 segundos y el máximo crezca hasta 6 horas; la fórmula queda alineada con los parámetros documentados. Se calificaron las columnas del CTE de reconciliación para evitar ambigüedades con variables OUT de PL/pgSQL.
- **CI estático de código y contratos #50181849124: SUCCESS, 113 pruebas**, commit validado `42a267d0574c2b7427a35106d9f51f2bd31f7ba2`. No se ejecutó build, Docker, contenedores, E2E ni pruebas de base de datos real.


### Hito 036 — serialización de galería paga y publicación (2026-12-17)

- La reserva de publicación debe excluir mutaciones de galería durante su vigencia. La migración versionada 028 añade un trigger que rechaza INSERT/UPDATE/DELETE de fotografías pagas que cambien contenido, estado, orden o reemplazo mientras exista una reserva de publicación vigente.
- reserve_memorial_publication ahora rechaza el inicio si existe una foto paga en estado pending; los RPC de galería y la reserva de publicación comparten el lock del memorial; el trigger no toma un segundo lock para evitar invertir memorial→media. Así se evita publicar una instantánea mientras una carga anterior aún no terminó y se impide iniciar nuevas mutaciones durante la publicación.
- El POST de galería reconoce como repetición idempotente una carga cuyo SHA-256 ya existe en estado ready: devuelve 200 con alreadyPresent=true y la metadata existente, cubriendo el caso de respuesta HTTP perdida después de la confirmación DB. Una fila pending o deleting no se presenta como éxito y continúa el flujo de recuperación.
- Los límites del plan y la unicidad de hash siguen centralizados en la reserva transaccional SQL de 014; reorder, DELETE y reemplazo mantienen el lock de memorial. La migración 028 queda versionada, no aplicada.
- Verificación estática únicamente. No se afirma exclusión real PostgreSQL/Storage ni fencing de llamadas Storage en vuelo; debe validarse en staging autorizado antes de aplicar migraciones.

- Endurecimiento complementario de 028: la identidad de una foto (memorial, owner y media_type) es inmutable y caption también se considera mutación de galería; la protección no puede eludirse moviendo una fila a otro memorial/tipo durante una reserva.
- CI estático #50184863662: SUCCESS, 113 pruebas, commit validado 20f71fddd574657485dcc9ea489e9bd7e49ec5b7. La última ampliación de aserciones de identidad/caption queda incluida en el siguiente CI de cierre.

- **CI estático de cierre #50185390176: SUCCESS; 118 pruebas ejecutadas; commit validado c9c7c00795aaf482ef54804263fd2489d0a73f49.** La ejecución incluyó los contratos nuevos de reserva/publicación, lock order memorial→media, inmutabilidad y reintento por SHA-256. Sin Docker ni contenedores.


### Hito 036 — recuperación de publicación y limpieza (continuación 2026-12-17)

- La revocación explícita debe serializarse con la reserva y finalización de publicación. La migración versionada 029 reemplaza unpublish_memorial_secure: bloquea primero el memorial, elimina cualquier reserva de publicación asociada y recién después revoca el consentimiento/visibilidad. Si la revocación obtiene el lock primero, el wrapper de una solicitud antigua ya no encuentra su attempt_id y no puede republicar; si la publicación obtiene el lock primero, la revocación se ejecuta después y prevalece.
- La revocación repetida es idempotente: conserva revoked_at, no duplica eventos revoked y devuelve las rutas todavía registradas para que el worker las elimine. Las rutas staged pero aún ocultas conservan su gracia de 15 minutos; no se adelanta la limpieza sobre una posible carga Storage todavía en vuelo.
- workers/public_storage_cleanup.py ahora falla cerrado si el RPC de claim devuelve un error en la respuesta, aunque no lance excepción; también exige ausencia de error y confirmación booleana estricta antes de contabilizar completion.
- workers/paid_photo_cleanup.py aplica la misma validación estricta a la respuesta de completion.
- workers/preview_cleanup.py verifica los errores de lectura y borrado de metadata de fotos remanentes de borradores ya reclamados. Si Storage elimina pero el DELETE de metadata falla, no contabiliza éxito y deja la metadata para repetir la limpieza; si falla la lectura, no toca Storage.
- La migración 029 y los cambios de workers/tests están versionados. No se aplicaron migraciones 023–029. Solo CI estático; las garantías PostgreSQL/Storage reales requieren staging autorizado.

- CI estático de cierre de esta continuación: #50186279476 — SUCCESS, 124 pruebas, commit validado ebb14a1fe5ec4e4e6ded7980098301f30dba76a1. Ejecución limitada a unittest de contratos/mocks; sin Docker ni contenedores. El registro final se vuelve a verificar en el commit documental posterior.


### Hito 036 — coordinación entre limpieza pública y privada (2026-12-17)

- Hallazgo P0: el completion de la cola privada 027 podía borrar la fila media_items al terminar la eliminación en memorial-uploads aunque todavía existiera public_storage_path en memorial-public. La revocación pública o una foto reemplazada podía quedar con un objeto público huérfano y sin referencia DB.
- Corrección versionada en supabase/migrations/030_coordinate_paid_photo_public_cleanup.sql (NO aplicada): al pasar una foto paga a deleting, un trigger oculta su copia pública y activa el cleanup inmediato de 024. Un trigger BEFORE DELETE impide borrar metadata mientras public_storage_path siga presente. La transacción de completion privada revierte también la eliminación de su fila de cola si encuentra esa protección, por lo que el retry privado conserva la referencia hasta que el worker público confirme y limpie la ruta.
- El diseño admite concurrencia en ambos órdenes: si el worker privado llega primero, la eliminación de metadata se bloquea y la cola queda reintentable; si el público llega primero, limpia la ruta y el privado puede completar después. La confirmación de cada bucket sigue separada y token-fenced.
- Contrato estático agregado en workers/tests/test_paid_photo_cleanup.py; workflow estático actualizado para incluir migración 030. CI #50187023847 SUCCESS: 125 pruebas, commit validado a5bf13769f7239a6c9b973f9e1fcc8c0c9ef1e56. Solo unittest de contratos/mocks; no Docker ni contenedores.
- Migración 030 solo versionada. No se aplicaron 023–030. No build, E2E real, pgbench, Supabase remoto ni Render. El comportamiento concurrente real PostgreSQL/Storage sigue pendiente de staging autorizado.


### Hito 036 — protección de cargas Storage tardías en vistas previas (2026-12-17)

- Hallazgo demostrado: el POST de fotos de preview llamaba release_preview_photo, que eliminaba la fila de preview_draft_photos, y luego intentaba remove inline. Ante timeout/respuesta perdida, Storage podía terminar una carga después de que el remove hubiera ocurrido; el objeto quedaba sin referencia durable para el worker.
- Nueva migración versionada 031_preview_photo_upload_fencing.sql (NO aplicada): las filas preexistentes se inicializan ready; las nuevas reservas quedan pending. finalize_preview_photo_upload confirma pending→ready después de upload exitoso y bajo lock del borrador. release_preview_photo deja un tombstone deleting en vez de borrar metadata. claim_preview_draft rechaza cualquier fila no-ready y solo copia ready.
- El route POST de fotos ahora confirma la carga con finalize_preview_photo_upload. En el catch conserva la fila y no ejecuta Storage remove inline; aun si falla release, la fila pending sigue referenciando la ruta. El cleanup del borrador vencido espera 15 minutos adicionales y elimina todos los paths referenciados antes de borrar el borrador. maxDuration de la ruta es 300 segundos, inferior a la gracia.
- Contratos estáticos agregados en workers/tests/test_preview_cleanup.py y workers/tests/test_container_runtime.py; workflow incorpora migración 031. CI estático #50187780755 SUCCESS: 127 pruebas, commit validado e3e59986740b4b9341de67790af6185af968a954.
- Migración 031 solo versionada. No se aplicaron 023–031. No Docker/containers, npm build, E2E real, pgbench, Supabase remoto ni Render. No se probó Storage/PostgreSQL real.
- Tradeoff explícito: una foto con carga ambigua queda marcada deleting/pending y consume su cupo hasta que expire y se limpie el borrador; evita perder la referencia y no se expone para claim, aunque puede requerir crear una nueva vista previa para reintentar antes del vencimiento.


## HITO 036 — regla adicional: fotografías gratuitas/pagas y respuestas ambiguas (2026-12-17)

1. Toda carga de fotografía debe persistir una referencia durable pending antes de iniciar Storage. Está prohibido Storage upload → INSERT metadata y borrar metadata o ejecutar Storage.remove inline como compensación de una carga cuyo resultado pueda seguir en vuelo.
2. Una carga confirmada pasa a ready únicamente después de respuesta positiva de Storage y finalización transaccional. Los consumidores/galerías solo exponen filas ready.
3. Ante fallo o respuesta perdida, conservar la ruta y cambiar a deleting/cola cuando sea posible. Si release también falla, pending debe seguir siendo recuperable por sweep acotado y FOR UPDATE SKIP LOCKED.
4. El borrado exige claim con lease/token, Storage remove y completion condicionado por media_id + storage_path + token vigente. Lease vencido puede reclamarse con token nuevo; un worker antiguo nunca completa un lease nuevo.
5. Una respuesta ambigua de finalización debe reconciliarse por ID, propietario, memorial, path y estado antes de liberar; nunca marcar éxito basándose solo en ausencia de excepción ni presentar pending/deleting como listo.
6. No usar listados globales de Storage para borrar objetos sin metadata sin protocolo de cuarentena/edad y prueba de propiedad. El camino normal evita huérfanos al reservar metadata primero; futura reconciliación de objetos verdaderamente huérfanos debe ser acotada, auditable y separada por bucket.
7. Las migraciones 023–032 permanecen versionadas pero no aplicadas salvo autorización explícita. CI de este subtramo será exclusivamente estático; no Docker, contenedores, build, E2E real, pgbench, Supabase remoto ni Render.


## HITO 036 — reconciliación histórica no destructiva (2026-12-17)

- Inventariar cada bucket con su propia fuente DB: memorial-uploads -> media_items.storage_path; memorial-public -> media_items.public_storage_path; memorial-preview-temp -> preview_draft_photos.storage_path.
- No mezclar namespaces ni inferir que un path existe en otro bucket. Paginar Storage y metadata; si hay error, truncamiento, límite alcanzado o estructura inesperada, abortar y no declarar huérfanos.
- Solo clasificar para revisión los objetos sin referencia exacta y con timestamp fiable de al menos 24 h. Sin timestamp, recientes o referencias incompletas quedan indeterminados.
- Inventario histórico es read-only. No usar listados para borrar automáticamente. Cuarentena/borrado requiere evidencia, aprobación y flujo independiente por bucket.
- Leases 024/026/027: expiración permite nuevo claim con token distinto; completion debe comparar ID/path/token. Respuestas perdidas se reconcilian repitiendo operaciones idempotentes sin eliminar metadata/cola antes de completion confirmado.
- No aplicar migraciones 023–032 ni ejecutar escrituras remotas. CI de esta fase es solo unittest estático/mocks; no Docker, contenedores, build, E2E real, pgbench ni Render.


## HITO 036 — inventario histórico, cuarentena y workers legacy (2026-12-17)

- El inventario recorre carpetas de Storage por prefijos y pagina cada nivel; un listado fallido, inválido o una referencia DB no nula malformada aborta fail-closed.
- Las referencias no se comparten entre buckets: memorial-uploads usa media_items.storage_path; memorial-public usa media_items.public_storage_path; memorial-preview-temp usa preview_draft_photos.storage_path.
- El inventario es solo lectura: no borra, mueve, renombra ni pone en cuarentena. Declara deletion_performed=false y quarantine_performed=false. Los candidatos son una lista de revisión con edad fiable >=24 h.
- No implementar cuarentena dentro del inventario. Una cuarentena futura debe ser un proceso independiente con aprobación explícita, journal append-only, bucket/path exactos, retención y verificación de referencias antes y después del movimiento. No borrar el origen hasta verificar destino y reconciliar DB.
- Workers 024/026/027 deben mantener claim bounded, fencing por token renovado al recuperar lease, y completion explícito. Si Storage remove o completion produce error/respuesta ambigua, conservar metadata/cola y permitir retry idempotente; no tratar ausencia de excepción como éxito.
- Contratos estáticos deben simular carpetas reales, paginación, namespaces privados/públicos, timestamps ausentes y errores de lectura. Sin llamadas reales de Storage.


- La suite debe comprobar el código de error real del worker paid_photo_cleanup: PAID_PHOTO_CLEANUP_LEASE_NOT_CONFIRMED. No inventar alias para los contratos estáticos.

- Cierre validado: CI estático #50189644160 SUCCESS (139 pruebas), commit `4e16e7b4b58729568f9bfd70ee0c3db259f13401`. Registrar el resultado final en Historial Maestro y matriz; no confundir esta suite de contratos con una prueba de Storage/PostgreSQL real.


## HITO 036 — reservas activas, objetos staged y uploads tardíos (2026-12-18)

- Mantener `maxDuration = 300` en la ruta de publicación. La reserva de publicación y el cleanup de rutas staged trabajan con horizonte de 900 segundos; no retirar el límite sin rediseñar el período de gracia.
- Las rutas staged deben persistirse en `media_items.public_storage_path` antes del upload público; el inventario del bucket público consulta esa columna exacta. Las rutas son inmutables por UUID de intento y Storage upload usa `upsert:false`.
- Un objeto staged con referencia de DB no es huérfano. Si luego de un completion confirmado vuelve a aparecer bajo una ruta sin referencia, el inventario histórico debe detectarlo después de 24 h como candidato de revisión, nunca borrarlo.
- Workers que sobreviven al lease pueden repetir remove, pero solo el token vigente puede completar y limpiar metadata. Un worker con token viejo no puede reportar éxito ni borrar una referencia actual. No reutilizar paths entre intentos.
- Verificar contratos de orden reserve→stage→upload→publish, maxDuration, expiración de reserva, leases, completion falso/ambiguo y reconciliación por bucket. Solo CI estático/mocks.

- CI estático #50191092172: SUCCESS (142 pruebas), commit `bde806369e0f3320847c8dcfef3745c8d09178c9`. El push activó además automáticamente #50191092133 por el filtro preexistente de rutas API; ese workflow de app-checks no forma parte de la validación estática solicitada y no fue iniciado manualmente.

### Hito 036 — margen de recuperación posterior a reserva de publicación (2026-12-17)
- La migración versionada 033 fija public_storage_cleanup_next_attempt_at como mínimo en reservation.expires_at + 15 minutos.
- La RPC de claim excluye memoriales con reserva vigente y conserva SKIP LOCKED, límite 1–500, lease y token nuevos.
- Esto evita reclamar rutas mientras el POST mantiene reserva vigente y agrega margen después del vencimiento. Las rutas por UUID de intento siguen siendo inmutables.
- Límite: PostgreSQL no puede cancelar ni cercar una llamada Storage que sobreviva a la expiración y al margen adicional. El inventario histórico read-only es detección secundaria; no se afirma garantía absoluta ni prueba runtime.
- Migración 033 requiere 024 y 025; queda versionada, NO aplicada. Sin Docker, contenedores, build, E2E real, pgbench, Supabase remoto, Storage real ni Render. CI exclusivamente estático.
### Hito 036 — respuesta perdida en Storage remove y revocación concurrente (2026-12-18)
- Auditoría cruzada de 024/025/029/033: la revocación bloquea primero el memorial, elimina la reserva y luego oculta las filas de media; el staging y la reserva usan el orden memorial→reserva. El claim solo procesa rutas ocultas elegibles y excluye reservas aún vigentes.
- El worker público conserva metadata hasta completion confirmado por token. Si Storage elimina el objeto pero la respuesta se pierde, el worker libera el lease con backoff; el siguiente intento repite remove idempotentemente sobre la misma ruta inmutable. Si la respuesta de completion es ambigua, el worker no informa éxito.
- Se añaden contratos mock para el efecto remoto seguido de respuesta perdida, retry idempotente, metadata conservada y orden de revocación/staging/cleanup.
- Límite: los mocks prueban el contrato del cliente y la secuencia; no demuestran semántica real del proveedor Storage, cancelación de requests ni aislamiento transaccional PostgreSQL. Migraciones 023–033 permanecen sin aplicar.

**CI estático de este subtramo:** #50192634621 — SUCCESS, 147 pruebas (`unittest` de contratos/mocks). Validó el escenario Storage remove ejecutado con respuesta perdida, retry idempotente, respuesta ambigua de completion y coordinación de revocación. Sin Docker/containers, build, E2E real, pgbench, migraciones aplicadas, Supabase remoto, Storage real ni Render.


### Hito 036 — inventario histórico, timestamps y paginación (subtramo siguiente)
- Auditoría de `workers/storage_orphan_inventory.py`: el inventario histórico recibía `created_at` o `updated_at` con prioridad fija a `created_at`. Un objeto que reapareciera/reemplazara bajo la misma clave y tuviera `created_at` antiguo pero `updated_at` reciente podía clasificarse prematuramente como candidato. Se corrige usando el timestamp más reciente válido entre ambos; si alguno de los timestamps presentes es inválido, la edad queda desconocida y no genera candidato.
- Las respuestas de página con `data=None` se trataban como listas vacías por `or []`, ocultando una lectura incompleta. Ahora metadata DB y páginas Storage deben devolver una lista explícita; de lo contrario el inventario falla cerrado.
- Paginación: se conserva el recorrido paginado de 500 filas/objetos y carpetas anidadas. El reporte declara expresamente `snapshot_consistent=false`: las páginas offset de DB/Storage no constituyen una instantánea transaccional frente a altas/bajas concurrentes. El resultado sigue siendo revisión manual, no autoriza borrado ni cuarentena automática.
- Cotejo de referencias: cada bucket mantiene su propio mapa de columnas (uploads → `media_items.storage_path`; public → `media_items.public_storage_path`; preview → `preview_draft_photos.storage_path`). No se mezclan rutas entre buckets.
- Cotejo workers/migraciones 024/026/027: cleanup público, previews temporales y fotos pagas reclaman con tokens nuevos al recuperar leases vencidos; completion/release exige el token vigente. La eliminación de Storage con respuesta perdida conserva la referencia/cola y permite retry idempotente; completion ambiguo no se contabiliza como éxito. No se detectó otro defecto de producción demostrable en esos flujos durante este subtramo.
- Tests estáticos añadidos: objeto reaparecido con `updated_at` reciente, respuesta de página nula, declaración de consistencia no-snapshot y fencing de tokens antiguos en 024/026/027.
- Límites: no se ejecutaron operaciones contra Storage ni PostgreSQL; los tests usan dobles. No se demuestra consistencia de listado del proveedor ni comportamiento real bajo mutación concurrente. Inventario exclusivamente read-only.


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


### Hito 036 — límite de fencing ante respuestas tardías de Storage (2026-12-18)
- Los workers 024/026/027 solo ejecutan Storage.remove; una eliminación tardía no recrea un objeto. Los leases/token UUID cercan la finalización SQL y evitan que un worker antiguo confirme la reserva de otro, pero no cancelan operaciones Storage ya enviadas.
- Riesgo residual confirmado en operaciones de carga anteriores al barrido: la migración 027 convierte cargas pending en deleting tras 15 minutos y el worker puede eliminar el objeto y completar la cola. maxDuration=300 limita la ruta HTTP a 5 minutos, pero no constituye una garantía documentada de que Storage no materialice una petición aceptada más tarde. Una carga tardía podría dejar un objeto huérfano después de la eliminación de metadata.
- La publicación (024/025) y el claim de preview (026) usan namespaces UUID/paths únicos por intento o memorial. Por ello, una carga antigua no puede sobrescribir ni volver a asociarse a una fila posterior; el impacto residual es un objeto sin referencia (privado en galería/claim; potencialmente en bucket público para publicación), no la resurrección de un registro SQL visible.
- El inventario histórico por bucket es read-only y clasifica objetos no referenciados con timestamp fiable >=24 h para revisión manual. Es detección, no garantía de eliminación: no se borra automáticamente un objeto cuya carga podría seguir en vuelo.
- No existe una garantía de fencing del lado Storage ni un límite máximo contractual de finalización tardía en el código inspeccionado. No se debe declarar resuelta la carrera con un lease SQL, una espera finita o una respuesta HTTP perdida. Una solución más fuerte requiere conservar tombstones de intentos/rutas y una política de reconciliación posterior; cualquier borrado automático exige evidencia adicional y autorización.
- Sin cambios de rutas ni migraciones 023–035, sin aplicación remota, Storage real, Docker, build, E2E real ni Render. La corrección de aserción estática del CI #50199920139 quedó en commit 32706922e93536c6f108e4cffcbba0969a18a548; CI estático #50200278428: SUCCESS, 175 pruebas; ejecutó únicamente unittest del contrato runtime/seguridad, sin Docker ni contenedores.


### Hito 036 — protección durable de restauración IA (migración 035)
La restauración facial exige consentimiento explícito con versión estable `photo-restoration-v1`, registrado antes de enviar bytes al proveedor. La migración `035_photo_restoration_consent_quota.sql` crea auditoría de intentos (usuario, memorial, foto, modelo, consentimiento, timestamps, estado y código de fallo; nunca imagen, path ni IP), RLS cerrada y RPC service_role-only. La RPC de inicio valida titularidad del memorial/foto, estado ready y pago aprobado, serializa por usuario con advisory lock y limita a cinco intentos efectivos por usuario en ventana móvil de una hora. Los rechazos de cuota también se registran. La RPC de cierre permite únicamente processing → completed/failed con códigos allowlist. Sin registro durable o con cuota agotada, el proveedor no recibe la fotografía. La migración queda versionada y NO aplicada remotamente; ninguna migración se ejecuta automáticamente.


### Hito 036 — implementación funcional del journal durable de claim de previews (migración 036)
Se cierra la brecha que el roadmap mantenía abierta entre copia de fotos temporales y creación de referencias `media_items`. La ruta `POST /api/preview-drafts/[id]/claim` ahora reserva un claim con generación monotónica y crea `preview_claim_transfers` + `preview_claim_transfer_items` antes de enviar cualquier archivo al bucket permanente. Cada item conserva source path, destino derivado e inmutable, MIME, tamaño, orden y estado. La ruta ejecuta begin → mark uploading → Storage upload con `upsert:false` → ack; el RPC final verifica token, generación, lease vigente, snapshot íntegro y todos los items uploaded, y en una transacción crea memorial + media_items, consume el claim lease y marca el journal committed. Las confirmaciones antiguas fallan si la generación/token/lease ya no son vigentes. Los resultados ambiguos se conservan en cuarentena; no se borran destinos permanentes mediante compensación especulativa. La RPC legacy `claim_preview_draft` se revoca para que no exista una vía de claim que omita el journal. La migración 036 está versionada, requiere 009/026/031 y NO se aplicó remotamente. La recuperación/borrado de objetos ambiguos queda deliberadamente en revisión/cuarentena hasta disponer de evidencia fiable; este cambio no afirma atomicidad distribuida entre PostgreSQL y Storage.


**Verificación CI del journal de claim:** commit funcional `33b2bdcc199233ed1a073d226c56791df36a794a`; CI estático #50203874529 SUCCESS (172 pruebas unittest) y CI aplicación #50203874688 SUCCESS (97/97 pruebas, TypeScript estricto y ESLint). No se ejecutó Docker/containers, build de producción, migración remota, PostgreSQL/Storage real ni Render.


### Hito 036 — inventario read-only de cuarentena del claim de previews
- Antes de cualquier acción destructiva, el worker puede resumir journals `preview_claim_transfers.status='quarantined'` y sus items desde PostgreSQL.
- Este inventario es solo metadata SQL: no consulta Storage, no descarga ni elimina objetos, no muta estados ni leases y no expone identificadores de usuarios/memoriales ni paths en su reporte.
- Los items `uploading` o `ambiguous` se informan como ambiguos/en vuelo; un snapshot incompleto o lectura inválida se marca como fallo, nunca como ausencia de objetos.
- Ningún resultado habilita borrado automático. Sin prueba fiable de fin de request Storage y ausencia de referencias, los destinos permanecen en cuarentena/revisión manual.


### Hito 036 — reconciliación SQL read-only de destinos en cuarentena
- El inventario de claim consulta preview_claim_transfers, preview_claim_transfer_items y media_items.storage_path exclusivamente mediante SELECT.
- Para cada destino del journal, indica si existe una referencia persistente visible. Los referenciados se conservan; los no referenciados se etiquetan solo para revisión manual.
- Las consultas de referencias se agrupan en lotes acotados; destinos faltantes, duplicados, referencias inesperadas o lecturas incompletas hacen fallar la reconciliación.
- La comprobación no usa Storage ni es una instantánea transaccional: una ausencia de referencia no prueba que una operación Storage antigua haya terminado ni habilita borrado, liberación de lease o salida de cuarentena.


### Hito 036 — doble lectura para consistencia del inventario de cuarentena
- La reconciliación read-only ejecuta dos pasadas completas sobre transferencias, items y referencias SQL. Compara huellas SHA-256 internas y falla cerrado si las observaciones difieren.
- El reporte solo indica dos lecturas coincidentes; no presenta la huella ni rutas. Esto detecta cambios observados entre pasadas, pero no es una transacción, no bloquea escrituras y no garantiza estabilidad posterior ni ausencia de cambios revertidos.
- La doble lectura no autoriza borrado, liberación de lease ni cambio de estado de cuarentena.


### Hito 036 — identidad y completitud del snapshot
- El inventario valida draft_id/memorial_id, generación positiva y pertenencia de cada item al transfer.
- Valida photo_id y sort_order únicos, MIME/tamaño/rutas conforme a las restricciones de la migración 036.
- Detecta colisiones (draft_id,generation) entre las filas en cuarentena observadas.
- Cuando source_photo_count no coincide con items observados, marca snapshot incomplete y reference_check_complete=false; los conteos son parciales.
- La consulta parcial no prueba unicidad histórica global ni reemplaza constraints transaccionales. Solo SELECT; sin Storage ni mutaciones.


### Hito 036 — contraste histórico de generaciones
- Lee todas las transferencias de los drafts afectados, con lotes de 250 IDs, páginas de 500 y tope global de 100.000 filas; al superar el tope falla cerrado.
- Verifica identidad/estado/committed_at y unicidad de transfer ID, memorial ID y (draft_id,generation).
- Informa generaciones anteriores/posteriores, última generación, conteos por estado y cronologías incompatibles.
- Las alertas son review-only; no recomiendan ni ejecutan borrados, reintentos o cambios de estado. El historial participa en la doble lectura.


- La paginación histórica usa orden explícito draft_id/generation para estabilizar los lotes y páginas.


### Hito 036 — auditoría estática lease_generation / journal
- Mantener `claim_lease_generation` como bigint no negativo e incrementarlo únicamente al reservar un lease válido.
- El journal activo debe coincidir con token y generación del lease y su expiración; inicio, ack y finalización quedan cercados por ambas identidades.
- Al iniciar una generación nueva, los `preparing` anteriores se ponen en cuarentena y sus items `uploading` pasan a `ambiguous`. Una cuarentena antigua solo libera el lease si token y generación siguen coincidiendo.
- La finalización committed conserva idempotencia ligada al usuario, memorial, token y generación. No permitir el RPC heredado sin journal.
- Ejecutar contratos estáticos de migración/ruta en CI; no consultar leases remotos ni inferir estado runtime a partir del código.


### Hito 036 — recuperación de transferencias preparing vencidas
- El worker `preview_cleanup` solo elimina borradores expirados y sus fotos fuente mediante cleanup lease; no recupera estados del journal `preview_claim_transfers`.
- La migración 036 pone en cuarentena generaciones anteriores al iniciar un nuevo claim, y la ruta intenta cuarentena ante errores. No existe recuperación periódica de transferencias `preparing` abandonadas sin un nuevo intento.
- Usar `inventory_stale_preparing_preview_claim_transfers` como diagnóstico read-only de doble lectura: correlaciona generación, token y expiración del lease del borrador, sin exponer tokens, tocar Storage ni modificar filas.
- No inferir que una transferencia es segura para reintento o eliminación solo por antigüedad. Lease activo: esperar; lease vencido/superseded/liberado, lease inconsistente o borrador ausente: revisión manual.
- La recuperación automática requiere una operación fenced diseñada y autorizada por separado. La suite CI solo valida contratos estáticos y fixtures locales.


### Hito 036 — preservación de borradores con journal de claim
- No permitir cleanup de un borrador si existe cualquier fila en `preview_claim_transfers`, sin importar si está `preparing`, `quarantined` o `committed`. La presencia del journal implica evidencia de una transferencia o finalización que debe reconciliarse.
- La limpieza debe comprobar journal antes de leer o borrar fotos fuente; error o respuesta inválida del journal => fail-closed. Si hay fila, liberar el cleanup lease con su mismo token y aplazar.
- Migración versionada 037 agrega NOT EXISTS tanto al RPC de claim cleanup como al RPC de finalización/eliminación. No aplicar sin revisión/aprobación independiente.
- No borrar destinos permanentes ni reintentar una generación anterior por antigüedad, lease vencido o respuesta Storage perdida. Estado uploading/ambiguous requiere revisión; la ausencia de referencia SQL no prueba que el objeto no pueda materializarse tarde.
- Borrador ya eliminado: conservar journal e inventario para revisión; no reconstruir ni reutilizar destino sin una reconciliación fenced explícita.


### Hito 036 — disposición por destino de transferencias en cuarentena (read-only)
- El inventario debe incluir el estado actual del borrador (generación, lease y claimed_at) y cada item/destino por separado, sin devolver tokens ni paths.
- Referencia en `media_items.storage_path` => conservar (`preserve_referenced`), incluso si el borrador falta o hay otra inconsistencia.
- Destino no referenciado => nunca asumir ausencia en Storage ni autorizar borrado/cierre: clasificar para revisión manual. Distinguir snapshot incompleto, upload `uploading/ambiguous`, committed sin referencia, generación antigua, borrador ausente y falta de prueba de Storage.
- El estado committed sin referencia SQL es una inconsistencia que requiere revisión, no evidencia de objeto huérfano. Borrador eliminado no cancela ni invalida el journal y no prueba que el destino no exista.
- Incluir borradores actuales y metadata de items en la huella de doble lectura. La doble lectura detecta divergencias observadas, pero no es snapshot transaccional, no evita cambios posteriores y no cerca requests Storage en vuelo.
- Ninguna reconciliación read-only puede cerrar o borrar un destino. Para cierre futuro se exige prueba verificable de finalización de todas las requests de la generación (incluidas respuestas perdidas), fencing de generaciones antiguas y comprobación SQL transaccional de cero referencias/operaciones activas. Si esa prueba no existe, mantener revisión manual indefinida/retención.


### Hito 036 — reconciliación de destinos preparing vencidos
- No limitar la revisión de destinos ambiguos a transferencias ya quarantined: un proceso puede morir con journal todavía preparing y un item uploading.
- El inventario read-only de preparing vencidas debe contrastar cada item con media_items.storage_path, validar el snapshot y agregar items/referencias a la huella de doble lectura.
- Referencia positiva => conservar. uploading/ambiguous, uploaded no referenciado, snapshot incompleto, generación reemplazada o borrador ausente => revisión manual. Nunca inferir ausencia Storage por ausencia SQL.
- No convertir antigüedad/lease vencido en cierre. No reintentar generaciones antiguas ni borrar objetos; no modificar lease/journal ni consultar Storage durante el inventario.
- El inventario `preparing` debe leer y validar `claimed_at`; un borrador ya reclamado se clasifica `draft_claimed` y permanece en revisión manual, nunca como lease recuperable. `claimed_at` integra la huella de doble lectura.


### Hito 036 — historial generacional también en preparing vencidas
- El inventario read-only de transferencias `preparing` debe contrastar todas las generaciones del mismo borrador, no solo `claim_lease_generation` actual.
- Transferencias `preparing` históricas/superadas o cronologías incompatibles se clasifican para revisión manual; no se reactivan ni se cierran.
- El historial completo forma parte de la huella de doble lectura. Un borrador ausente no elimina la evidencia histórica del journal.


### Hito 036 — validación temporal del historial de transferencias
- Toda fila histórica debe tener `created_at` y `updated_at` con zona horaria válida y `updated_at >= created_at`.
- Para estado `committed`, `committed_at` debe existir y quedar entre creación y última actualización; para los demás estados debe ser NULL.
- Una cronología inválida detiene el inventario en fail-closed; no se infieren destinos borrables ni recuperables a partir de timestamps inconsistentes.


### Hito 036 — paginación determinista del inventario fenced
- Todas las lecturas paginadas de transferencias e historial incorporan claves de orden total con identificador único como desempate: (draft_id, generation, id) o id.
- Items ordenados por (sort_order, photo_id); referencias SQL por storage_path y borradores por id.
- La huella de doble lectura detecta cambios observables, pero no compensa una paginación offset sin orden estable. El reporte continúa siendo read-only y no constituye snapshot transaccional.


### Hito 036 — identidad de fencing en el historial
- La lectura completa de generaciones incluye `claim_token`, campo UUID NOT NULL del journal.
- Toda generación histórica debe contener token no vacío; la fila observada debe coincidir con el token de su registro histórico.
- El token forma parte del fingerprint de doble lectura. Falta o divergencia => fail-closed; nunca se expone el token en el reporte.


### Hito 036 — retención del journal tras eliminación de cuenta
- Hallazgo: `preview_claim_transfers.user_id` referenciaba `auth.users(id) ON DELETE CASCADE`; borrar una cuenta eliminaba el journal y sus items por cascada, aunque pudiera existir una carga Storage tardía.
- Migración versionada 038 elimina únicamente esa FK. `user_id` permanece como UUID opaco histórico; no se convierte en identidad autenticable ni concede permisos.
- El journal y sus items sobreviven a la eliminación de la cuenta para mantener evidencia de reconciliación. No se habilita recuperación ni borrado automático. Migración NO aplicada remotamente.


### Hito 036 — retención de items del journal ante cascadas
- Hallazgo: `preview_claim_transfer_items.transfer_id` tenía FK `ON DELETE CASCADE`. Borrar una transferencia podía borrar todos sus items, aunque son el snapshot durable de destinos potencialmente escritos en Storage.
- Migración versionada 039 cambia esa FK a `ON DELETE RESTRICT` y agrega triggers `BEFORE DELETE` sobre transferencias e items para bloquear borrado directo o cascado.
- `draft_id` y `photo_id` permanecen como identificadores históricos sin FK hacia `preview_drafts` ni `preview_draft_photos`; borrar un borrador/foto fuente no elimina la evidencia del journal.
- No se bloquean las transiciones de estado existentes. Migración NO aplicada remotamente; prueba estática solamente.


### Hito 036 — inmutabilidad del snapshot y estados terminales
- Hallazgo: aunque el journal documenta items como snapshot inmutable, no había triggers que impidieran reescribir identidad/rutas/metadatos o revertir estados terminales mediante UPDATE privilegiado.
- Migración versionada 040 agrega guards BEFORE UPDATE. Transferencias: identidad y conteo inmutables; solo preparing→committed/quarantined; committed y quarantined quedan terminales. Items: transfer_id, photo_id, rutas, MIME, tamaño, orden e identidad temporal inmutables; solo reserved→uploading y uploading→uploaded/ambiguous.
- Se conservan las transiciones que usan las RPC actuales. Migración NO aplicada remotamente; CI estático no prueba ejecución PostgreSQL real.



---

## Addendum operativo — continuidad de construcción (2026-12-18)

Este addendum complementa el blueprint original v6; no reemplaza ni reduce sus requisitos funcionales, comerciales o de producto.

### Fuente de verdad y continuidad
- Antes de iniciar cualquier sesión de construcción, leer el Prompt Maestro v6 y el Historial Maestro. Consultar la matriz de seguridad solo cuando el cambio toque rutas API, autorización, CSRF, caché, límites de cuerpo o controles transversales.
- El Historial Maestro registra cada hito real: objetivo, archivos/commits, decisiones, pruebas y límites de validación. El Prompt Maestro conserva requisitos rectores y agrega únicamente decisiones operativas duraderas que no contradigan el blueprint.
- No reiniciar auditorías ya cerradas ni repetir inventarios completos sin un hallazgo concreto o cambio que los invalide. Prioridad: construir la siguiente funcionalidad pendiente del roadmap y verificarla con pruebas acotadas al cambio.
- Al retomar, comprobar SHA de la rama y CI más reciente; continuar desde el último estado registrado, no desde un resumen antiguo. No declarar completado un hito sin evidencia verificable.

### Estado de infraestructura y límites de ejecución
- Repositorio activo: `mariotonygomez81-debug/InMemori`, rama de producción `main`; rama aislada de trabajo `chore/reproducible-npm-lock`.
- Servicio Render independiente InMemori: Auto-Deploy OFF y Health Check Path `/api/health`, confirmados visualmente por el usuario el 2026-12-18. No iniciar despliegues manuales ni automáticos sin autorización expresa.
- No ejecutar Docker build, contenedores, migraciones remotas, escrituras en Supabase ni llamadas a proveedores externos sin autorización expresa y específica. No pedir ni exponer secretos por chat.
- Las migraciones 036–040 están versionadas en Git y no aplicadas remotamente. Los contratos estáticos no equivalen a validación runtime de PostgreSQL/Storage.

### Reproducibilidad de dependencias Node/Docker
- El proyecto usa Node 20 y npm; `package-lock.json` debe estar versionado con `lockfileVersion: 3`.
- El Dockerfile del builder debe copiar `package.json` y `package-lock.json` antes de instalar y usar `npm ci`, nunca `npm install` sin lockfile. No fabricar ni editar manualmente el lockfile: generarlo con npm y validar su correspondencia con `package.json`.
- El lockfile se genera en CI aislado, sin ejecutar scripts de instalación durante la generación. La instalación normal del builder puede ejecutar scripts requeridos por dependencias.
- El runtime conserva el árbol de dependencias producido por el builder; no necesita copiar el lockfile para ejecutar la aplicación.
- La validación de este cambio es estática y de contrato npm; no autoriza ni implica construir la imagen Docker o desplegar Render.

### Estado conocido al 2026-12-18
- CI de generación de lockfile #50330695242: SUCCESS; validó lockfile v3 y publicó artefacto. El primer intento #50324782877 falló porque `setup-node` configuró caché npm antes de existir lockfile; se quitó ese prerrequisito.
- La rama de trabajo aislada conserva los cambios hasta su validación. No fusionar a `main` hasta revisar el contrato y confirmar que Render continúa con Auto-Deploy OFF.
- La matriz API Hito 036 permanece sin cambios en este trabajo porque no se modifican rutas API ni controles de seguridad.



### Estado de implementación del contrato npm/Docker (2026-12-18)
- Lockfile real versionado en la rama aislada: `package-lock.json`, npm `lockfileVersion: 3`, identidad `inmemori@0.1.0`. Generado por npm en GitHub Actions, no fabricado manualmente.
- Docker builder ya usa `COPY package.json package-lock.json ./` y `RUN npm ci --no-audit --no-fund`; se conserva el stage runtime existente.
- CI #50331266271 SUCCESS: regeneración, validación y persistencia del lockfile.
- CI #50331266198 SUCCESS: comprobación de lockfile v3, identidad y dependencias raíz contra package.json, contrato Dockerfile y `npm ci --dry-run --ignore-scripts`.
- Resultado validado solo en la rama `chore/reproducible-npm-lock`. No se ejecutó Docker build, `npm run build`, despliegue ni migración. No fusionar a `main` hasta revisión/autorización.



### Etapa 3 — mezcla instrumental opcional del video homenaje (2026-12-18)
- El renderizador admite una pista instrumental local opcional mediante `RENDER_MUSIC_PATH`; solo archivos absolutos locales, formatos mp3/m4a/aac/wav/ogg/flac, máximo 50 MiB. Se rechazan URLs y rutas inexistentes.
- Con voz y música: FFmpeg reproduce la pista en loop, limita la música al 18% y aplica sidechain compression para atenuarla durante la narración; mezcla ambas pistas y corta al final del slideshow.
- Solo música: la mezcla instrumental se mantiene al 18%. Sin pista configurada: conserva el comportamiento previo de voz sola o video sin audio.
- La pista debe ser propia o contar con licencia de uso; no se descarga ni incorpora música de terceros automáticamente. En Render se configura una ruta local disponible en la imagen o disco montado; no se subió audio ni se modificaron secretos.
- La función queda inactiva hasta que el propietario suministre y configure una pista autorizada. Pruebas unitarias mock verifican el grafo FFmpeg y validación de rutas; no se ejecutó render real ni FFmpeg sobre contenido de usuario.



### Verificación CI — mezcla instrumental de Etapa 3 (2026-12-18)
- CI focalizado #50332337184 SUCCESS: 16 pruebas de `workers.tests.test_queue_worker`, incluyendo validación de pista local, rechazo de URL/ruta ausente/formato inválido, mezcla con sidechain ducking, música sin narración y compatibilidad de voz sola.
- CI npm/Docker contract #50332336961 SUCCESS; CI de generación/persistencia lockfile #50332336885 SUCCESS.
- La función de música permanece opcional hasta que el titular incorpore una pista propia/licenciada y configure `RENDER_MUSIC_PATH`. La prueba mock verifica argumentos/grafo FFmpeg, no decodificación ni render real.
- Sin Docker build, FFmpeg real sobre un video, configuración de secretos, Supabase, migraciones ni deploy.


### Etapa 3 — configuración de audio por trabajo (2026-12-18)
- El wizard permite elegir voz argentina Elena o Tomás, activar/desactivar narración y activar/desactivar la pista instrumental predeterminada propia/licenciada.
- API Zod valida el contrato estricto; el cliente nunca envía rutas ni URLs. La opción instrumental se rechaza si no está configurada localmente.
- La RPC versionada enqueue_memorial_render_with_audio valida whitelist/tipos y persiste voice_id, include_narration y music_track en render_jobs.options dentro de la transacción de enqueue. No cambia jobs ya reclamados.
- El worker revalida las opciones; trabajos históricos reciben defaults compatibles y los reintentos conservan su snapshot. Migración 041 solo versionada, no aplicada remotamente.


### Verificación CI — opciones de audio por trabajo (2026-12-18)
- CI #50334688540 SUCCESS: TypeScript strict check y pruebas focalizadas de esquema Zod y contrato SQL.
- CI #50334688540 job render-audio-mix SUCCESS: suite workers.tests.test_queue_worker, incluida whitelist de opciones persistidas y compatibilidad de jobs históricos.
- CI #50334688587 SUCCESS: contrato npm/lockfile/Dockerfile; CI #50334688451 SUCCESS: generación y validación de lockfile.
- Un primer intento #50334557851 detectó un error de sintaxis en el fixture Python antes de ejecutar la suite. Se corrigió y el CI #50334688540 confirmó el resultado verde; no era un fallo del worker.
- Migración 041 sigue versionada/no aplicada. No se ejecutó PostgreSQL real, FFmpeg, Docker build, deploy ni proveedor externo. La prueba SQL es estática.
- Rama aislada chore/reproducible-npm-lock; commit funcional validado 1aaac96480f7f0f408cc668c2dab75c8b7ec99fd; main permanece en 87d1da1f2020076445e424382187ba60b87caac8.


### Etapa 3 — diseño de pistas instrumentales privadas por homenaje (2026-12-18)
- Diseño durable: `docs/PRIVATE_MEMORIAL_AUDIO_STORAGE_DESIGN.md`. Define bucket separado `memorial-audio` privado, escrituras exclusivamente backend, autorización titular/pago/plan Homenaje o Legado, límite 50 MiB, allowlist MIME + firma binaria + SHA-256, ruta UUID inmutable, reserva durable, tombstones y limpieza por leases/reconciliación.
- El cliente nunca envía ni recibe rutas de Storage; los jobs guardarán `music_track_id` UUID y opciones, no paths. El worker resolverá el ID y volverá a validar titular, memorial, estado, tamaño y hash.
- Los uploads ambiguos conservan tombstone y ruta opaca. No se considera definitiva una eliminación Storage única: se requiere reconciliación periódica ante respuestas tardías. No purgar tombstones automáticamente hasta definir retención segura.
- Reemplazo crea un nuevo objeto/ruta; no sobrescribe. Una pista referenciada por jobs pending/processing no se elimina. Los jobs históricos conservan compatibilidad.
- Estado de esta sesión: solo diseño versionado. No se habilitó upload, no se creó bucket, no se aplicó migración 042 ni 041, no se modificó Storage remoto, no se subió audio ni se contactó proveedor. Próximo paso de construcción: migración 042 y pruebas estáticas de sus RPC/constraints/policies; después API, UI y worker en incrementos.


### Etapa 3 — migración 042 de catálogo privado de audio (2026-12-18)
- Se versionó `supabase/migrations/042_private_memorial_audio_tracks.sql` y pruebas focalizadas `tests/private-memorial-audio-migration.test.ts`.
- Catálogo `memorial_audio_tracks`: identidad/ruta/attempt UUID inmutables, tamaño 1–50 MiB, MIME allowlist, SHA-256, estados pending/ready/deleting, máximo una reserva pending y una selección ready por homenaje. El propietario queda como UUID opaco sin FK a Auth para conservar tombstones.
- `memorial_audio_storage_cleanup` es journal permanente: leases 15 min con SKIP LOCKED/token; DELETE confirmado vuelve a programarse cada 15 min para reconciliar cargas Storage tardías. Tombstones y rutas no se eliminan. No se reclama limpieza mientras jobs pending/processing referencien la pista.
- RPC de reserva/finalización/retiro/claim/completion/release y enqueue quedan service_role-only. Reserva verifica memorial privado del propietario, orden pagada y aprobada, plan Homenaje/Legado con video, MIME/tamaño/hash; la ruta se genera en SQL con UUID, nunca la aporta el navegador.
- Se agregó FK restrictiva `render_jobs.music_track_id`; se amplió el contrato enqueue para `memorial_track` manteniendo compatibilidad de opciones históricas none/default_instrumental y snapshot por UUID, no ruta.
- Bucket `memorial-audio` queda declarado privado con límite 50 MiB y MIME allowlist; política Storage restrictiva deniega acceso anon/authenticated. Solo se crea al aplicar la migración manualmente.
- Límite: CI estático verifica texto/contrato, no ejecuta PostgreSQL ni Storage. La migración requiere revisión y autorización antes de aplicarse. No se habilitó API/UI/upload/worker ni se creó bucket remoto. No modificar matriz Hito 036 salvo que una ruta nueva cambie controles; no hay rutas nuevas en este paso.


### Etapa 3 — paso A completado: migración 042 de audio privado (2026-12-18)
- Migración candidata versionada: `supabase/migrations/042_private_memorial_audio_tracks.sql`. Catálogo de pistas, identidad y path inmutables, UUID de intento/path coincidentes, allowlist MIME, tamaño 1–50 MiB, SHA-256, estado pending/ready/deleting y selección única por homenaje.
- RPC service_role-only: reserva con verificación de titular, memorial privado, pago aprobado y plan Homenaje/Legado con video; finalización, retiro, claim SKIP LOCKED con lease token, completion y release. La ruta opaca se deriva en SQL; el navegador no aporta ni recibe paths. El bucket `memorial-audio` se declara privado, 50 MiB y MIME allowlist; RLS restrictiva bloquea clientes.
- Journal de limpieza conserva tombstones y paths de forma permanente. Los deletes confirmados se vuelven a reconciliar cada 15 minutos; no se eliminan filas de catálogo/journal, para cubrir Storage writes tardíos. No se reclama una pista referenciada por jobs pending/processing.
- FK restrictiva `render_jobs.music_track_id` y trigger garantizan que el track sea ready/seleccionado y corresponda al mismo memorial/titular. El enqueue admite `memorial_track` con UUID, sin romper opciones históricas none/default_instrumental.
- Prueba focalizada: 5 contratos estáticos SQL/Storage; CI #50338514105 SUCCESS. Contrato npm/Docker #50338514120 SUCCESS y bootstrap lockfile #50338514144 SUCCESS, todos sobre commit `16bfd7b338b8d98e22692440fdcc65cf44fd0993`. El CI previo #50338295829 falló por una aserción obsoleta del test que esperaba la expresión UUID anterior; se corrigió el fixture para verificar que attempt_uuid sea la misma clave usada en el path, y la ejecución final quedó verde.
- Estas pruebas no ejecutan PostgreSQL/Storage real. Migración 042 solo versionada; bucket no creado remotamente. Migración 041 tampoco aplicada. No API, UI, upload ni worker de pistas todavía. No Docker build, FFmpeg, secretos, escrituras Supabase ni deploy. `main` sigue en `87d1da1f2020076445e424382187ba60b87caac8`; Render Auto-Deploy OFF. Matriz Hito 036 sin cambios porque no se añadieron rutas.
- Paso C implementado y verificado por CI en la rama aislada. Próximo paso D (UI) permanece pendiente de autorización separada; no habilitar la experiencia de usuario ni workers.


## Etapa 3 — validación pura de pistas privadas de audio (paso B, 2026-12-18)

- Helpers Node puros en `src/lib/memorial-audio-validation.ts`; no crean endpoints ni dependen de Supabase/Storage.
- Allowlist alineada con migración 042: `audio/mpeg → .mp3`, `audio/mp4 → .m4a`, `audio/aac → .aac`, `audio/wav → .wav`, `audio/ogg → .ogg`, `audio/flac → .flac`. Se rechazan aliases MIME, formatos no permitidos y extensiones discrepantes.
- Se comprueba la firma binaria real: MP3 MPEG frame/ID3 seguido de frame; M4A caja inicial `ftyp` con marca M4A/B/P; AAC ADTS; WAV RIFF/WAVE con chunks `fmt ` y `data`; OGG con paquete OpusHead/Vorbis; FLAC con STREAMINFO y sync de frame.
- Límites sobre bytes reales: 1 MiB mínimo y 50 MiB máximo, inclusivos. Si se informa tamaño declarado, debe coincidir con `Uint8Array.byteLength`.
- SHA-256 se calcula con `node:crypto` sobre los bytes exactos; digest hexadecimal lowercase de 64 caracteres. No se muta el buffer.
- Pruebas: `tests/memorial-audio-validation.test.ts`; comando `npm run test:memorial-audio`; workflow `.github/workflows/private-memorial-audio-validation.yml`. Se verifican formatos permitidos, MP3 con/sin ID3, límites, vacío, tamaño declarado discrepante, MIME/extensión discrepantes, firmas manipuladas, formatos rechazados y hash.
- CI #50340481992 SUCCESS: instalación locked sin lifecycle scripts, TypeScript estricto PASS y suite focalizada 6/6 PASS. CI #50340481994 SUCCESS: contrato npm/lockfile. Ambos commits verificados; el segundo no ejecuta Docker build.
- Los fixtures son binarios sintéticos: validan cabeceras/contenedores, no decodificación completa ni integridad semántica del audio. El worker deberá volver a verificar tamaño/hash y decodificar antes de procesar.
- No API, UI, multipart, upload, selección, Storage, bucket remoto, worker de pistas, migración 042 remota, secretos, FFmpeg real, Docker build ni deploy. La migración 042 continúa versionada/no aplicada. No se agregaron rutas; matriz Hito 036 sin cambios. Mantener Render Auto-Deploy OFF y `main` intacta.
- Próximo paso: C (API privada) solo con autorización separada, conservando reserva durable antes de Storage, errores genéricos y tombstones reconciliables.

## Etapa 3 — API privada de pistas de audio (paso C, 2026-12-18)

- Ruta nueva src/app/api/memorials/[id]/audio/route.ts: solo GET/POST/DELETE, runtime Node. La sesión se obtiene con Supabase SSR; el servidor deriva owner_id desde auth.getUser(). Memorial privado/editable, orden propia con pago aprobado, estado de pago, importe, catálogo del plan, máximo de fotos y elegibilidad de video se verifican en servidor. La RPC vuelve a validar titular/pago/plan de forma transaccional.
- GET lista únicamente metadatos de pistas ready del mismo memorial/titular. No selecciona storage_path, hash, URL permanente, bucket ni token.
- POST acepta multipart con exactamente un campo file; el cuerpo completo se limita a 50 MiB + 256 KiB de overhead, incluyendo streaming sin Content-Length. Middleware eleva el límite declarado solo para POST exacto /api/memorials/:id/audio; el resto de APIs conserva 10 MiB. Se valida MIME/extensión/firma/tamaño real/SHA-256 mediante Paso B.
- Orden estricto: reserve_memorial_audio_track → upload al bucket privado memorial-audio con ruta generada por SQL y upsert:false → finalize_memorial_audio_track → relectura autoritativa del track. Nunca se deriva la ruta desde el navegador.
- Ante error/timeout ambiguo de Storage o finalización, no se hace DELETE ni se libera la reserva desde el endpoint. El registro pending queda durable para que claim_memorial_audio_storage_cleanup lo convierta en tombstone luego de la gracia SQL de 15 minutos. No se ejecuta limpieza desde el handler.
- DELETE exige trackId UUID único en query y delega al RPC request_delete_memorial_audio_track; no devuelve queue ID/path y no borra Storage. El SQL rechaza retiro mientras un render job está pending/processing.
- POST/DELETE aplican defensa CSRF same-origin en ruta además del middleware transversal. Todas las respuestas del handler son private/no-store y los errores externos se convierten en mensajes genéricos.
- Middleware, helper de request body, route handler, workflow y tests contractuales quedan versionados. No se añadieron UI ni workers ni modificación de render enqueue.
- Pruebas focalizadas: tests/memorial-audio-api-contract.test.ts, 8 contratos estáticos. Workflow private-memorial-audio-validation.yml ejecuta npm ci con scripts deshabilitados, TypeScript estricto, 6 pruebas de helpers y 8 contratos API.
- Commit funcional inicial ccaa6db1b944db7fe6d832c6fa8efeecbed41dc6; corrección TypeScript/test 9ee0c8bcc4132eda7bb5ffcfbbbb7a8bb4a543f9. CI #50346593848 SUCCESS: TypeScript PASS, helpers 6/6, contratos API 8/8. CI #50346593797 SUCCESS: contrato npm/lockfile. CI #50346593819 SUCCESS: bootstrap lockfile sin cambios en la rama. Los fallos iniciales de typecheck (iterador FormData no soportado por target y regex de test mal escapada) se corrigieron antes de cerrar el paso.
- PR #1 quedó en borrador para ejecutar CI/revisión; base main SHA 87d1da1f2020076445e424382187ba60b87caac8, contiene el commit funcional 9ee0c8bcc4132eda7bb5ffcfbbbb7a8bb4a543f9. No está fusionado.
- No migración 042 remota ni SQL remoto; bucket remoto no creado; sin cargas reales ni pruebas PostgreSQL/Storage. Sin UI, workers, Docker build, FFmpeg real, deploy, secretos ni cambios de Render. La ruta solo existe en la rama/PR no fusionado. main intacta; Auto-Deploy OFF.
- La matriz API se amplía con un addendum de esta ruta; el inventario histórico de 36 rutas en main se conserva como fotografía de main.
- Paso D implementado y versionado: UI de gestión privada dentro del panel de video, integrada con opciones de audio por trabajo y protegida por un release latch de código permanentemente cerrado en esta etapa y dos banderas runtime. No habilita operaciones aunque las variables se configuren: el latch solo podrá abrirse en una autorización posterior tras verificar migración 042 y bucket.
- Próximo paso: worker de render y worker de limpieza/reconciliación (diseño pasos F/G), sujeto a autorización separada y a que la migración 042 y bucket privado estén autorizados y disponibles.

## Etapa 3 — Paso D: UI de pistas privadas y opciones por trabajo (2026-12-18)

- Se incorporó el panel de música al wizard de video: lista metadatos de pistas ready, carga de un archivo único, retiro con confirmación, estado de pista seleccionada y actualización manual. No muestra nombre original, ruta, hash, URL de Storage ni tokens.
- La carga nueva queda seleccionada por la RPC de finalización existente; el reemplazo crea otro objeto y la pista anterior pasa a retiro/tombstone. La UI bloquea carga/retiro mientras hay un render activo para evitar carreras; SQL sigue siendo la autoridad final.
- Integración por trabajo: el esquema Zod admite none, default_instrumental o memorial_track + music_track_id UUID. El cliente envía solo ese UUID junto con voice_id/include_narration. El endpoint existente /api/memorials/[id]/render valida el esquema y bloquea custom track cuando el feature gate está cerrado. La RPC de migración 042 valida que el UUID sea pista ready/selected del mismo memorial/owner y persiste render_jobs.music_track_id en la misma transacción.
- Protección operativa fail-closed: la bandera de UI/API solo es true cuando INMEMORI_MEMORIAL_AUDIO_ENABLED=true e INMEMORI_MEMORIAL_AUDIO_STORAGE_READY=true. Sin ambas, la página no consulta catálogo ni expone controles activos; GET/POST/DELETE de audio responden 503 y el endpoint de render rechaza memorial_track. Las banderas no se configuraron en Render.
- Se corrigió compatibilidad con el editor anterior: RenderMemorialPanel mantiene audioFeatureEnabled=false por defecto; el wizard de creación pasa el valor calculado en servidor.
- Pruebas nuevas: tests/memorial-audio-ui-contract.test.ts (4), ampliación de tests/render-audio-options.test.ts y tests/memorial-audio-api-contract.test.ts (9 contratos). Workflow ejecuta typecheck, helpers, API y UI.
- CI #50348050497 SUCCESS sobre HEAD 68622282952ce63d77716238b3334362e1ca42d1: TypeScript PASS, audio validation 6/6, API 9/9, UI/options 4/4. CI #50348050507 SUCCESS (npm/lockfile), #50348050506 SUCCESS (bootstrap lockfile). CI #50348005442 SUCCESS (mezcla de audio y opciones de aplicación) y #50348005362 SUCCESS (suite audio focalizada) sobre commit 0b24e504e36d3708b80220247208b7aa4dc533e4.
- Primera ejecución de typecheck del paso D falló porque EditMemorialForm utilizaba RenderMemorialPanel sin la nueva prop; se corrigió haciendo la prop opcional con default false. El CI posterior en la rama verificó el código corregido.
- No se aplicó 042 ni SQL remoto; bucket no creado; sin cargas reales, worker, Docker build, FFmpeg real, deploy, secretos ni cambios Render. Las banderas operativas siguen sin configurar; UI/API permanecen bloqueadas. main intacta.
- No se agregaron rutas. La matriz Hito 036 mantiene su inventario histórico y recibe addendum sobre la evolución del body del endpoint render y las banderas de la UI.
- Estado: Paso D implementado a nivel de código y CI; no validado contra PostgreSQL/Storage real. Próximo trabajo: workers/reconciliación según autorización independiente.

### Endurecimiento de no activación operativa — Etapa 3 Paso D
- El helper src/lib/memorial-audio-feature.ts mantiene MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED = false. La UI y GET/POST/DELETE de audio permanecen bloqueados aunque INMEMORI_MEMORIAL_AUDIO_ENABLED e INMEMORI_MEMORIAL_AUDIO_STORAGE_READY estuvieran en true.
- El endpoint existente de render rechaza music_track=memorial_track mientras el release latch siga cerrado. No se configuraron variables en Render ni se intentó comprobar infraestructura remota.
- Para habilitar en el futuro se requerirá una autorización nueva, verificar/aplicar migración 042, crear/verificar bucket privado, preparar worker de reconciliación y luego modificar el latch en un commit explícitamente autorizado. No alcanza con configurar variables.
- CI #50348443832 SUCCESS sobre commit 20ba78d4469a48ea7593f63128c28c407723a350: TypeScript PASS, audio 6/6, API 9/9, UI 4/4. CI #50348444061 y #50348443759 SUCCESS para npm/lockfile.


### Etapa 3 — pasos F/G: integración del render y limpieza de audio privado (2026-12-18)

- Paso F implementado en el worker existente: el trabajo usa exclusivamente el campo render_jobs.music_track_id; el worker resuelve la pista por ID, titular, memorial, estado ready y selección vigente. Verifica ruta opaca generada por SQL, MIME/extensión, tamaño real (1–50 MiB), firma binaria y SHA-256 antes de guardarla en el directorio temporal del trabajo con permisos 0600. El archivo se consume mediante el mezclador existente y se elimina al cerrar el directorio temporal.
- Paso G implementado como scheduler independiente dentro del proceso del worker de render, con cliente Supabase propio y reconexión ante fallos. Reclama lotes acotados mediante claim_memorial_audio_storage_cleanup, elimina únicamente rutas UUID con forma permitida y confirma usando track_id, ruta y lease_token. Los fallos liberan el lease con código controlado y backoff; si se pierde la respuesta de completion, el lease o el journal permiten recuperar. Los tombstones nunca se purgan y un DELETE confirmado se vuelve a reconciliar cada 15 minutos.
- La limpieza de reservas pending vencidas a los 15 minutos crea el tombstone y lo deja inmediatamente reclamable; los retiros explícitos conservan la gracia inicial de 15 minutos antes del primer DELETE.
- Migración 042 corregida: delimitadores PL/pgSQL válidos; enqueue de audio adquiere locks en orden memorial → pista → trabajo, compatible con reserva/finalización/retiro; validación JSON rechaza tipos nulos/no válidos; el conflicto del claim usa la constraint nombrada para evitar ambigüedad con el parámetro de salida track_id.
- Se incorporó un release latch independiente en el worker: MEMORIAL_AUDIO_WORKER_RELEASED = false. El latch de aplicación MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED también permanece false. La integración está versionada y probada, no habilitada operativamente.
- Validación CI: PostgreSQL 16 desechable aplicó las dependencias reales 001–016 y 041–042 y ejecutó 6 pruebas SQL; 12 pruebas de validación/limpieza privada y 19 pruebas del worker de render. CI #50351952862 SUCCESS. Contrato SQL #50351952877 SUCCESS; contrato npm/Dockerfile #50351952907 SUCCESS; generación lockfile #50351952874 SUCCESS. Suites de mezcla de audio #50351736598 y helpers privados #50351747073 SUCCESS.
- El workflow PostgreSQL queda limitado deliberadamente a migraciones necesarias para audio (001–016, 041 y 042). La primera prueba de cadena completa 001–042 se detuvo en la migración 024, ajena a este alcance; no se modificó esa migración ni se reabrió Hito 036.
- No se aplicaron migraciones remotas, no se creó el bucket remoto, no hubo cargas reales, no se ejecutaron workers operativos, Docker build, FFmpeg real, deploy ni cambios de secretos. No se modificó la matriz Hito 036 porque no se agregaron rutas API.
- Rama aislada chore/reproducible-npm-lock; commit de cierre de código/CI ef918dcc30a54268404e5da225e5b96e1ed5d9e4. main permanece en 87d1da1f2020076445e424382187ba60b87caac8; PR #1 sigue draft y sin merge; Render AutoDeploy OFF.
- Límite heredado no resuelto por este alcance: la cola general de render conserva su recuperación de trabajos processing por antigüedad de updated_at (20 minutos), sin token de fencing por ejecución. Este cambio no altera ese contrato de cola general.
- Siguiente paso permitido: preparar una verificación operativa separada de migraciones 041/042 y configuración privada del bucket, sin abrir ninguno de los dos release latches hasta autorización específica.


## ETAPA 3 — fencing durable de la cola general de render (2026-12-18)

La cola general debe cercar cada ejecución, no solo cada trabajo. La recuperación por `updated_at` a los 20 minutos se conserva como detector de abandono, pero deja de ser una autorización de escritura.

Reglas obligatorias:
1. Cada claim exitoso genera un `render_claim_token` UUID nuevo dentro de la misma transacción `FOR UPDATE SKIP LOCKED`; recuperar un trabajo reemplaza el token anterior.
2. Toda mutación de ejecución —progreso, completion y fallo/reintento— exige `job_id + render_claim_token` vigente y estado `processing`. Un token ausente, viejo o reemplazado falla con `RENDER_CLAIM_STALE` y no cambia ninguna fila.
3. El token se conserva como último token de fencing también después de completion/failure; la propiedad activa se determina por `status='processing'` más el token. El siguiente claim rota el token. No limpiarlo en estados terminales permite que el trigger siga rechazando escrituras directas de una ejecución vieja incluso si el trabajo ya pasó a `pending`, `failed` o `completed`. El backoff y el techo de intentos se calculan en SQL.
4. Cada intento renderiza a un path privado distinto derivado de `memorial_id/job_id/claim_token.mp4`; Storage upload usa `upsert:false`. No se reutiliza ni sobrescribe la ruta de una ejecución anterior.
5. El worker solo puede marcar el MP4 como disponible mediante la RPC fenced de completion. Si un intento viejo termina después de que otro worker recuperó el job, su progreso/fallo/completion se rechazan. Un objeto Storage tardío en su path único no se asocia al job ni sobrescribe el archivo vigente. El inventario read-only existente no incluye memorial-videos: el objeto puede quedar huérfano y no se borra automáticamente; una futura reconciliación específica del bucket debe localizarlo sin borrar por inferencia.
6. Los jobs históricos conservan opciones, progreso monotónico, política de backoff y compatibilidad de YouTube. El claim token no es una credencial de usuario; solo el worker service_role lo maneja.
7. CI debe cubrir PostgreSQL desechable: claim nuevo tras recuperación, tokens distintos, rechazo de progreso/fallo/completion del token antiguo, aceptación del token vigente, paths únicos y permisos service_role-only. Tests unitarios verifican el contrato del worker. Ninguna suite mock se presenta como prueba del proveedor Storage.
8. Un trigger SQL bloquea también las escrituras REST directas heredadas sobre campos de ejecución mientras el job está processing; solo acepta los marcadores transaccionales emitidos por las RPC fenced. Para rollout futuro, detener/drenar todos los workers antiguos antes de aplicar 043 y arrancar únicamente la versión nueva. La migración 043 queda versionada y no aplicada remotamente. No desplegar, no activar workers, no cambiar secretos ni abrir los release latches de audio. Render AutoDeploy OFF; main intacta; PR #1 sin merge.

Criterios de aceptación:
- Un worker antiguo no puede mutar progreso, estado, ruta de video ni reintentos después de un nuevo claim.
- Una ejecución vigente puede completar o reintentar exactamente una vez bajo su token.
- Las rutas Storage son únicas por intento y no se sobrescriben.
- Un token viejo nunca puede confirmar el path de otro intento.
- La recuperación y el máximo de intentos siguen siendo atómicos y acotados.


### Estado de aceptación — fencing durable (2026-12-18)

Los criterios de aceptación del fencing durable de la cola general de render quedaron validados por CI #50359604622 (PostgreSQL 16: 61 pruebas full-schema/RLS/enqueue, 10 pruebas de cola y concurrencia, 85 pruebas de worker/QR). CI auxiliar #50359604762, #50359592084 y #50359592074 también SUCCESS. Esto valida código y PostgreSQL desechable; no autoriza aplicar 043 remotamente ni desplegar workers. Mantener main intacta, PR #1 sin merge y Render AutoDeploy OFF.


## Inventario read-only de MP4 privados (2026-12-18)

- El bucket privado `memorial-videos` se puede inspeccionar únicamente mediante listado paginado de Storage y lectura paginada de `render_jobs`; no descargar contenido, generar URL firmada, cargar, actualizar, eliminar ni invocar RPC.
- Comparar dos recorridos completos de SQL y Storage. Si cualquiera cambia entre recorridos, el inventario queda incompleto y no presenta candidatos.
- Respetar límites explícitos de páginas, filas, entradas y profundidad; ante error, esquema ausente, paginación incompleta o límite excedido, fallar cerrado.
- Una ruta referenciada por `render_jobs.generated_video_storage_path` siempre se conserva. Un objeto que coincide con el token del intento actualmente `processing` se clasifica como intento activo, nunca como huérfano.
- Objetos no referenciados, intentos anteriores, jobs desconocidos o rutas malformadas se presentan únicamente como revisión manual. Storage no permite probar que una petición de carga ya enviada haya terminado; por eso ningún inventario, por estable que sea, autoriza borrado ni cuarentena automática.
- La función de inventario es manual y no se integra a un scheduler/worker operativo. No se habilita acceso remoto, no se aplica migración 043 ni se ejecuta Storage real sin autorización separada.


## PRIORIDAD P0 TRANSVERSAL — BOTÓN INTERACTIVO OBLIGATORIO AL FINAL DE CADA AVANCE

Esta regla es una prioridad P0 transversal, de cumplimiento obligatorio y no negociable en todas las sesiones y respuestas de continuidad de INMEMORI. Tiene que respetarse incluso cuando el avance sea exclusivamente documental, una auditoría, una validación fallida o un bloqueo. Ninguna respuesta de cierre de un avance se considera completa si no termina con el botón interactivo real:

1. Al terminar cada avance, tarea, auditoría, corrección, validación o bloqueo, incluir siempre al final de la respuesta un botón interactivo visible para continuar. No alcanza con ofrecer continuar en texto ni con preguntar si el usuario quiere seguir.
2. El botón debe ejecutar una acción real de continuación mediante el control interactivo de ChatGPT (por ejemplo, enviar el siguiente mensaje con la instrucción completa usando una acción interactiva real como issueNewTurn). No mostrar botones decorativos o sin acción; no reemplazarlo por un enlace, una pregunta textual ni una promesa de continuar.
3. Si existe un siguiente paso que ya está dentro de las autorizaciones vigentes, el botón debe decir claramente “Continuar con el siguiente paso” y enviar una instrucción concreta que conserve el último HEAD, rama, restricciones, documentos rectores y pendientes ya completados.
4. Si el siguiente paso exige una autorización nueva (por ejemplo, migraciones remotas, Storage real, secretos, Docker build, deploy, apertura de release latches o merge), el botón debe identificar explícitamente la acción que requiere autorización y enviar una solicitud clara de autorización. Nunca interpretar el clic como autorización más amplia que la expresamente descrita.
5. Si el paso bloqueado no está autorizado, no detener la continuidad innecesariamente: cuando exista trabajo útil dentro del alcance actual, ofrecer el botón para continuar con ese trabajo permitido. Si no existe, ofrecer el botón de autorización del bloqueo real.
6. Mantener un único botón principal al cierre, salvo que haya dos caminos genuinamente distintos y útiles. El texto del botón debe describir el siguiente paso real, no una promesa genérica.
7. El botón va después del resumen, resultados, enlaces y advertencias, como último elemento de la respuesta. No omitirlo por haber actualizado solo documentación, por una ejecución fallida, por un bloqueo o por no haber cambios de código.
8. No repetir la pregunta “¿querés continuar?” si el botón ya permite hacerlo. No pedir al usuario que vuelva a copiar la instrucción de continuidad.

Esta regla es permanente y debe respetarse en todas las conversaciones futuras de INMEMORI, junto con la obligación de releer Prompt Maestro v6 e Historial Maestro antes de retomar trabajo.

---

## PROTOCOLO RECTOR DE CONSTRUCCIÓN Y PUESTA EN MARCHA — V6.1 (2026-12-18)

Este protocolo complementa y ordena la ejecución del Blueprint V6. No elimina funciones, requisitos de producto ni controles de seguridad del documento original. Ante contradicción, prevalece la decisión específica más reciente registrada en este protocolo y en el Historial Maestro; el historial documenta hechos, pero nunca convierte una tarea pendiente en completada.

### 1. Fuentes de verdad y arranque de cada continuación
1. Leer íntegramente este Prompt Maestro y el Historial Maestro antes de intervenir. No basta con leer sus últimas entradas.
2. Verificar el HEAD real de la rama de trabajo, la rama base, el PR y el estado de CI. No asumir que un SHA de una conversación anterior sigue siendo el HEAD.
3. El estado implementado se determina por el código del HEAD verificado; el estado validado, por los resultados de pruebas/CI correspondientes a ese mismo SHA; el estado operativo, por comprobaciones explícitas del entorno. El historial es la bitácora cronológica y no sustituye esas comprobaciones.
4. Después de leer, construir una matriz breve de requisitos del Blueprint: completado y probado, implementado sin validación suficiente, pendiente de código, bloqueado por dependencia externa o desplegado/operativo. Cada requisito conserva su evidencia y referencia; no volver a auditar un punto cerrado salvo que cambie el código, falle CI o aparezca evidencia nueva.
5. No repetir tareas ya completadas ni crear pruebas equivalentes con otros nombres. Antes de modificar, localizar la implementación y las pruebas existentes.

### 2. Prioridad absoluta: construir producto funcional, no acumular auditorías
1. Trabajar en cortes verticales pequeños que entreguen una capacidad utilizable de punta a punta: interfaz → API → autorización → persistencia → procesamiento → resultado visible → prueba.
2. Orden de prioridad: (a) bloqueos reales del flujo comercial y de creación de homenajes; (b) pago y atribución B2B; (c) generación, almacenamiento y disponibilidad segura del video; (d) perfil memorial, galería, audio, PWA offline y QR/STL; (e) operación administrativa y soporte; (f) mejoras visuales no bloqueantes.
3. Elegir el siguiente requisito explícito aún incompleto del Blueprint que pueda implementarse con las autorizaciones y recursos disponibles. Si un subtramo depende de un entorno externo no disponible, registrar únicamente ese bloqueo concreto y avanzar inmediatamente con otro requisito independiente. No detener todo el proyecto por una dependencia aislada.
4. No realizar auditorías generales repetidas, refactorizaciones cosméticas, nuevas capas de abstracción ni documentación extensa sin un resultado funcional o un bloqueo que lo justifique.
5. Para cada corte: definir el comportamiento observable esperado, revisar lo existente, implementar el mínimo alcance completo, agregar pruebas de regresión, ejecutar CI focalizado y actualizar el Historial Maestro. Agrupar cambios relacionados en commits coherentes.

### 3. Definición verificable de terminado
Un requisito solo puede marcarse:
- **Implementado:** existe código conectado al flujo real; no basta un componente aislado, comentario, mock o migración sin consumidor.
- **Validado:** pasan las pruebas relevantes sobre el mismo HEAD; identificar expresamente si son unitarias, mocks, PostgreSQL desechable, integración de proveedor o E2E.
- **Operativo:** se comprobó en el entorno destino autorizado, con resultado observable. CI estático o una prueba simulada nunca demuestra operación real.
- **Bloqueado:** falta un prerequisito externo concreto; indicar cuál, por qué es necesario y cuál es el paso exacto para resolverlo.

No usar “completo”, “listo para producción” o “puesto en marcha” para código que solo pasó pruebas locales/CI. Mantener una lista corta de pendientes reales, no listas históricas de tareas ya cerradas.

### 4. Ejecución autónoma dentro del alcance permitido
1. Se considera autorizado avanzar con lectura, análisis, cambios de código en la rama de trabajo, pruebas aisladas y CI no productivo que no requieran recursos externos, secretos, despliegues ni mutaciones remotas.
2. No detenerse a pedir aprobación para cada edición de código o prueba aislada incluida en el alcance. Ejecutar directamente y registrar el resultado.
3. Una autorización general para “concretar el proyecto” no abre por sí sola release latches ni autoriza acciones irreversibles sobre producción. Aplicar migraciones remotas, crear/modificar buckets u objetos, configurar secretos, ejecutar workers contra servicios reales, construir/ejecutar Docker, desplegar, activar AutoDeploy, fusionar PR o abrir release latches requiere autorización específica para esa operación y su destino.
4. Mantener la rama de trabajo y PR existentes; no modificar `main`, no fusionar y no cambiar el estado de AutoDeploy sin autorización explícita. El `render.yaml` es configuración declarativa versionada: no es permiso para activar despliegues automáticos.
5. No pedir ni imprimir secretos. Usar únicamente secretos ya configurados en un entorno autorizado; nunca usar claves anon/service_role como sustituto de Management API ni como autorización implícita.

### 5. Reglas de producto que no deben degradarse para acelerar
1. YouTube: subir solo al canal expresamente autorizado, con OAuth 2.0 y privacidad `private`; no cambiar a público/no listado como fallback. Un video privado no es visible para visitantes generales. La interfaz debe explicarlo y no prometer reproducción pública. Guardar ID/URL/estado/errores de forma coherente; los reintentos deben ser idempotentes y reconciliar cargas cuyo resultado se perdió, sin crear videos duplicados. Si no hay autorización o falla YouTube, conservar el MP4 en Storage privado y ofrecer reintento administrativo.
2. Storage: preservar los contratos de reserva, leases, fencing, rutas únicas, no-overwrite, reconciliación y limpieza segura ya documentados. No introducir borrados inline ni fallbacks inseguros para “destrabar” una etapa.
3. Audio privado: mantener cerrados `MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED` y `MEMORIAL_AUDIO_WORKER_RELEASED` hasta completar los prerequisitos y la autorización de activación correspondiente.
4. Pagos y comisiones: verificar el pago con el proveedor; no inferir aprobación desde el navegador. El ledger B2B registra liquidaciones externas y no ejecuta transferencias.
5. Privacidad: respetar RLS, ownership, consentimiento, permisos administrativos y minimización de datos. No exponer contenido memorial privado, rutas internas, tokens ni errores sensibles.
6. IA: respetar el proveedor/modelo y las variables definidos por la configuración vigente del proyecto; no agregar proveedores alternativos ni credenciales no solicitados.

### 6. Camino crítico de puesta en marcha
Cerrar en este orden, manteniendo cada gate explícito:
1. **Producto y datos:** flujos comerciales, wizard, persistencia, pagos/webhooks, perfiles, galerías, QR/STL y administración funcionales.
2. **Procesamiento:** render asíncrono, almacenamiento privado, estado de video, integración YouTube idempotente y recuperación de errores.
3. **Experiencia pública:** privacidad del memorial, reproducción compatible con privacidad elegida, PWA offline, GPS, condolencias y cápsulas.
4. **Calidad:** typecheck, lint, pruebas unitarias, PostgreSQL desechable, pruebas de proveedor en staging y E2E del recorrido comercial completo. Informar qué nivel de prueba se ejecutó.
5. **Preparación operativa:** staging aislado identificado, Environment protegido con aprobación, secretos configurados fuera del chat, migraciones revisadas y procedimiento de rollback/observabilidad.
6. **Producción:** aplicar únicamente migraciones autorizadas, configurar servicios/buckets/secrets autorizados, habilitar workers y latches por separado, ejecutar smoke tests, comprobar métricas/errores y recién entonces autorizar despliegue y apertura al público.
7. No declarar el proyecto puesto en marcha hasta que el recorrido real cliente → borrador → pago → homenaje → render → entrega/visualización haya sido verificado en el destino autorizado.

### 7. Continuidad y comunicación
1. Cada entrega debe informar: requisito del Blueprint cerrado, cambios concretos, pruebas y CI con enlaces, HEAD resultante, estado de main/PR, y bloqueos operativos reales.
2. El Historial Maestro se actualiza después de cada corte de trabajo; no reescribir entradas anteriores. Registrar decisiones nuevas y corregir explícitamente estados que hayan quedado obsoletos.
3. Al finalizar, dejar un único siguiente paso concreto y un botón funcional que envíe la instrucción completa, conservando HEAD, rama, documentos rectores, restricciones y requisitos ya completados.
4. Si el siguiente paso está permitido, el botón continúa la construcción; si requiere una autorización externa, el botón debe pedir solo esa autorización concreta. Nunca detener el avance independiente por un bloqueo parcial.

### Aclaración funcional V6.1 — reproducción privada alternativa para el titular (2026-12-18)

Cuando un homenaje tenga un MP4 generado en `memorial-videos` y YouTube esté privado, pendiente o no disponible:
1. La página pública nunca debe reproducir el video para visitantes ni revelar el ID, URL, ruta de Storage o enlace firmado.
2. El titular autenticado puede solicitar una URL firmada de vida corta (60 segundos) mediante una API server-side. Revalidar sesión, ownership actual, publicación, orden y pago aprobado, plan con video, job completado y ruta exacta ligada a memorial/job.
3. La API no devuelve rutas internas; responde `private, no-store` y `Vary: Cookie`. No insertar URLs firmadas en SSR, HTML, metadatos sociales, caché PWA, localStorage ni Service Worker.
4. El cliente solo solicita el enlace al pulsar reproducir, mantiene el enlace en memoria y permite renovarlo al vencer. No descargar ni guardar el MP4 offline.
5. Este fallback no cambia la privacidad de YouTube, no convierte el video en público/no listado y no concede acceso a terceros. La reproducción requiere sesión del titular; una URL temporal compartida puede funcionar hasta su expiración y por eso su TTL debe permanecer mínimo.

## CONDICIÓN FUNDAMENTAL DE COSTO CERO — PRIORIDAD ABSOLUTA (2026-12-18)

Esta condición es obligatoria y prevalece sobre cualquier etapa, hito, requisito técnico, conveniencia operativa o propuesta de aceleración del proyecto:

1. **GitHub, Supabase y Render deben mantenerse exclusivamente en sus planes gratuitos vigentes.** No contratar, activar ni migrar a planes pagos; no habilitar add-ons, compute adicional, recursos premium, servicios facturables ni pruebas gratuitas que puedan convertirse automáticamente en suscripciones pagas.
2. No crear ni mantener recursos cuyo uso genere cargos fuera de la cuota gratuita, incluidos —sin limitarse a ellos— ramas/entornos Supabase con compute facturable, instancias, bases de datos, almacenamiento, transferencia, backups, workers, servicios Render, minutos/artefactos de CI o funciones premium de GitHub.
3. Antes de crear, activar, escalar o ejecutar cualquier recurso, comprobar que la operación permanece dentro del plan gratuito y sus límites actuales. No asumir que un recurso es gratuito por estar disponible en el panel, por ser temporal o por tener una cuota inicial.
4. **Prohibido generar cargos, incluso pequeños, por iniciativa propia.** Si una capacidad necesaria no está disponible en el plan gratuito, detener únicamente ese subtramo, conservar los servicios existentes sin cambios y explicar qué función queda bloqueada. No buscar atajos que impliquen facturación.
5. No solicitar ni aceptar autorización de pago implícita. Cualquier cambio futuro de esta condición requerirá una modificación expresa del usuario al Prompt Maestro; una autorización técnica anterior para crear recursos, staging, ramas, workers, Storage, CI o deploy no anula esta regla.
6. Priorizar alternativas gratuitas, locales, efímeras y de bajo consumo que no ocasionen cargos en los tres proveedores. Los recursos de CI efímeros solo se utilizarán si se confirma que caben en las cuotas gratuitas; limitar ejecuciones repetidas y evitar workflows redundantes.
7. Antes de recomendar una arquitectura o un siguiente paso, incluir una comprobación de costo/plan. Si el precio o la clasificación gratuita no pueden verificarse con certeza, tratar el recurso como potencialmente facturable y no crearlo ni activarlo hasta aclararlo con el usuario.
8. Esta condición no autoriza a degradar seguridad, privacidad, integridad, backups requeridos ni controles de acceso. Si no es posible cumplir simultáneamente costo cero y seguridad, mantener el sistema en estado seguro/no activado y explicar el bloqueo.

**Regla de decisión:** ante cualquier duda entre avanzar con una función y preservar el costo cero, prevalece costo cero. No se incurre en cargos ni se activa un plan pago para completar InMemori sin una nueva instrucción expresa del usuario que reemplace esta condición fundamental.


## REGLA P0 DE INFRAESTRUCTURA REAL Y REPOSITORIOS PRINCIPALES — 2026-12-18

1. Todo el desarrollo, historial, pruebas y evolución de InMemori se realiza exclusivamente sobre los repositorios, proyectos y servicios reales y principales ya existentes: el repositorio GitHub oficial InMemori, el proyecto Supabase InMemori y el servicio Render InMemori.
2. Queda prohibido crear repositorios alternativos, forks, repositorios de prueba, proyectos Supabase adicionales, servicios/proyectos Render paralelos o infraestructura sustituta. No duplicar ni trasladar el proyecto a otro destino.
3. No reemplazar las integraciones reales por simulaciones, entornos ficticios o pruebas que se presenten como validación real. Las pruebas unitarias, mocks y PostgreSQL efímero de CI pueden utilizarse únicamente como pruebas automatizadas de código/contratos y deben identificarse claramente como tales; nunca equivalen a una validación del proveedor real.
4. La falta de staging no autoriza a crear un proyecto, repositorio o servicio nuevo. Continuar todo trabajo de código, revisión focalizada y CI gratuito que sea seguro dentro del repositorio principal y la rama de trabajo existente. Mantener bloqueada únicamente la operación real que requiera aislamiento y autorización específica.
5. No crear entornos paralelos dentro de los proveedores si ello implica recursos nuevos o potencialmente facturables. Cualquier uso de recursos ya existentes debe preservar separación de producción, seguridad, costo cero y autorizaciones vigentes. Si no se puede demostrar que una operación es segura y gratuita dentro de la infraestructura actual, no ejecutarla.
6. Esta regla prevalece sobre propuestas anteriores de staging aislado, repositorios auxiliares o simulaciones. No modifica la obligación de mantener main intacta, PR sin merge, Render AutoDeploy OFF y release latches cerrados.

## PRIORIDAD RECTORA P0 — CONSTRUCCIÓN DE UNA VERSIÓN FUNCIONAL Y COMPLETA DE INMEMORI (2026-12-18)

**Objetivo principal e invariable:** priorizar la construcción y entrega de una versión integral, funcional, estable y demostrable de InMemori que el usuario pueda abrir y probar sobre el repositorio, proyecto Supabase y servicio Render principales existentes. El trabajo debe producir capacidades reales conectadas entre sí y resultados utilizables; no debe quedar atrapado en auditorías, revisiones de parches, refactorizaciones o documentación que no acerquen la plataforma a ese objetivo.

### Orden obligatorio de ejecución

1. **Recorrido principal del usuario y producto:** cerrar el camino Inicio → Crear homenaje → Vista previa privada → registro/autenticación cuando corresponda → contratación/pago → edición y gestión del homenaje → publicación/consulta conforme a privacidad. Priorizar primero el recorrido gratuito de demostración que no exige registro ni pago.
2. **Persistencia real:** completar la creación, carga, almacenamiento, recuperación y actualización de borradores, fotos, datos del homenaje y estados asociados. Verificar que la experiencia sobreviva a la recarga y a una nueva sesión cuando el contrato lo requiera.
3. **Autenticación, autorización y privacidad:** conectar los flujos de identidad, ownership, permisos, RLS y acceso privado necesarios para los recorridos. No debilitar controles para acelerar.
4. **Funciones de negocio integradas:** completar pagos/webhooks, planes, pedidos, generación y disponibilidad de video, YouTube privado, administración, QR/STL y demás módulos del Blueprint según dependencias y valor del recorrido.
5. **Estabilidad y operación:** resolver arranque web/worker, configuración, health checks, errores recuperables, observabilidad y compatibilidad con el servicio principal. Mantener Render AutoDeploy OFF y no desplegar sin autorización específica.
6. **Validación proporcional:** ejecutar pruebas focalizadas y CI gratuito para el corte funcional; después, verificar integraciones reales únicamente dentro de los servicios principales existentes, con seguridad, costo cero y autorizaciones vigentes. Diferenciar siempre pruebas automatizadas de operación real.
7. **Pulido visual y documentación:** atender mejoras visuales y documentación después de asegurar el comportamiento funcional, salvo que una deficiencia visual impida completar el recorrido.

### Reglas anti-dispersión y anti-repetición

- Antes de comenzar un nuevo trabajo, consultar el estado vigente del código y el Historial Maestro para identificar qué ya está implementado, probado, operativo o bloqueado. No volver a auditar desde cero ni repetir comprobaciones ya registradas si no existe un cambio de HEAD, una evidencia nueva o una razón técnica concreta.
- Elegir el siguiente corte vertical que más acerque a una experiencia demostrable de extremo a extremo. Cada corte debe integrar interfaz, API, persistencia y permisos necesarios; no acumular componentes aislados.
- Un bloqueo externo afecta únicamente al subtramo que realmente depende de él. Continuar inmediatamente con tareas independientes que puedan realizarse de forma segura y gratuita en la rama y servicios principales existentes.
- No convertir cada hallazgo secundario en una nueva etapa P0. Resolver primero defectos que impidan usar, guardar, recuperar, autenticar, pagar, generar o visualizar los homenajes. Registrar los riesgos secundarios sin permitir que desplacen el camino crítico.
- No crear parches descargables como sustituto habitual de la implementación. Si existe autorización para modificar código en la rama de trabajo, implementar el cambio en el repositorio principal y validarlo dentro del alcance permitido. Los parches solo se usarán cuando el usuario los solicite o exista una limitación concreta de escritura que deba explicarse.
- No cerrar un avance con una lista de auditorías futuras si ya existe una tarea de construcción autorizada y ejecutable. La continuación debe proponer y ejecutar el siguiente cambio funcional concreto.
- Mantener el Historial Maestro append-only: agregar resultados reales, corregir explícitamente conclusiones erróneas y evitar reabrir asuntos ya resueltos sin evidencia nueva.

### Criterio de entrega

La meta no es declarar que el código está completo, sino entregar una plataforma que pueda abrirse y probarse. Para cada recorrido, informar de manera breve:
- qué puede hacer el usuario de punta a punta;
- qué datos y archivos persisten realmente;
- qué roles y controles protegen el acceso;
- qué pruebas pasaron y en qué entorno;
- qué partes están operativas en los servicios principales;
- qué bloqueo concreto permanece y qué función afecta.

No declarar una función operativa por tener solamente código, mocks, pruebas unitarias o CI. No declarar la plataforma completa mientras falte un recorrido esencial del Blueprint. La condición de costo cero, el uso exclusivo de repositorios/servicios principales, la privacidad, la seguridad, las autorizaciones específicas, main protegida, PR sin merge y Render AutoDeploy OFF permanecen vigentes y no se relajan por esta prioridad.

**Regla de decisión:** ante tareas concurrentes, elegir primero la que más contribuya a una versión funcional y demostrable de InMemori, siempre que pueda ejecutarse dentro de las restricciones vigentes.


## REGLA PERMANENTE DE CONTINUACIÓN MEDIANTE BOTÓN — 2026-12-18

1. Cuando el usuario escriba exactamente **“Botón”** o solicite el botón de continuación, la respuesta debe incluir un **botón interactivo real** al final, no solo una instrucción textual, una URL ni una promesa de que se agregará después.
2. El botón debe usar la acción de continuación disponible en la interfaz de ChatGPT y enviar una instrucción completa para reanudar InMemori desde el último HEAD verificado de la rama de trabajo, conservando la rama, el estado del PR, los documentos rectores, el último corte cerrado, los pendientes concretos y todas las restricciones vigentes.
3. El texto del botón será **“CONTINUAR INMEMORI”**. Su acción debe pedir que se consulte el Prompt Maestro v6 y el Historial Maestro, se verifique el HEAD vigente y se avance con el siguiente corte funcional autorizado, sin repetir auditorías ni tareas ya cerradas.
4. Si existe una autorización pendiente indispensable, el botón debe solicitar únicamente esa autorización concreta. Si el siguiente paso ya está autorizado, debe continuar directamente con la construcción y validación proporcional.
5. No presentar como realizado un cambio en GitHub hasta que el commit y el nuevo HEAD hayan sido confirmados. Esta regla es obligatoria en todas las conversaciones y prevalece sobre cualquier hábito de cerrar respuestas sin un control interactivo de continuidad.



---

# AMPLIACIÓN ESTRATÉGICA DEL PRODUCTO — INMEMORI: VIDA, VÍNCULOS Y MEMORIA

**Incorporación aprobada por el usuario — 2026-12-20.** Esta ampliación forma parte de la visión rectora del producto y evita que InMemori quede limitado a personas fallecidas o a contextos funerarios. No elimina ni debilita ninguna capacidad del Blueprint V6: amplía el universo de historias, usuarios, momentos y objetos conectados.

## A. Visión, propósito y posicionamiento

InMemori es un espacio digital para **celebrar la vida, cuidar los vínculos, preservar historias y acompañar los recuerdos a través del tiempo**. Es un punto de encuentro entre la vida, las personas, los animales que forman parte de nuestras familias, los recuerdos y la memoria de quienes ya no están.

Concepto rector: **“Un punto de encuentro entre la vida, los recuerdos y la eternidad.”**

La plataforma debe permitir crear y compartir espacios de memoria para:
- Personas vivas: autobiografías, historias personales, proyectos, hitos, aniversarios, mensajes, álbumes y legados que se construyen en vida.
- Personas fallecidas: homenajes, biografías, fotografías, videos, audios, genealogía, condolencias y memoria familiar.
- Mascotas vivas: perfiles, álbumes, historias, saludos, aventuras, hitos y recuerdos compartidos por sus responsables.
- Mascotas fallecidas: homenajes respetuosos, álbumes, relatos, audios, videos y recuerdos de su vínculo con la familia.
- Familias, parejas, amistades y comunidades: espacios compartidos, historias colectivas, encuentros, celebraciones y memoria intergeneracional.
- Organizaciones, instituciones y comunidades culturales: archivos de historias y memoria colectiva, siempre con administración y permisos claros.

No presentar la muerte como requisito de entrada. La experiencia debe invitar también a crear, celebrar, agradecer, compartir y preservar mientras las personas y mascotas están vivas.

## B. Modelo de historias y ciclo de vida

Evolucionar el modelo de contenido para separar el tipo de sujeto, el propósito del espacio y su estado, sin asumir que un perfil vivo debe convertirse automáticamente en homenaje póstumo:
- **Sujeto:** persona, mascota, familia/grupo, comunidad u otra categoría futura aprobada.
- **Estado vital opcional y sensible:** vivo, fallecido, desconocido/no informado; para mascotas, vivo, fallecido o no informado. Nunca inferir ni modificar este estado mediante IA.
- **Propósito:** historia personal, perfil de mascota, álbum familiar, celebración, legado, homenaje, memoria comunitaria u otro tipo aprobado.
- **Visibilidad:** privado, compartido por invitación, accesible mediante enlace/QR con controles, o público solo por decisión explícita del titular autorizado.
- **Titularidad y colaboración:** propietario/titular, administradores delegados, colaboradores y visitantes, con permisos granulares y revocables.

El cambio de estado o propósito debe ser explícito, trazable y reversible cuando corresponda. La plataforma nunca debe convertir automáticamente un perfil de persona o mascota viva en memorial, publicar contenido ni anunciar fallecimientos.

## C. Red social de recuerdos y punto de encuentro

Diseñar una capa comunitaria propia, no una copia genérica de redes sociales. Priorizar historias significativas y vínculos de confianza:
1. Perfiles personales y de mascotas controlados por sus titulares o responsables autorizados.
2. Círculos privados de familia, amistades y comunidad con invitaciones, roles y permisos revocables.
3. Publicaciones de momentos, historias, fotografías, videos, audios, hitos y celebraciones.
4. Línea de tiempo cronológica y álbumes/colecciones compartidas.
5. Reacciones cuidadosas, comentarios moderables, mensajes de apoyo y libros de recuerdos.
6. Invitaciones para colaborar en una historia, proponer contenido o aportar recuerdos; el titular decide qué se incorpora.
7. Descubrimiento opcional de historias públicas y comunidades temáticas, con controles de privacidad, bloqueo, denuncia, moderación y prevención de abuso.
8. Recordatorios opt-in de cumpleaños, adopciones, aniversarios, logros y fechas elegidas; evitar notificaciones invasivas.
9. Espacios conmemorativos que puedan seguir recibiendo aportes autorizados sin convertir el dolor en una mecánica de engagement.

No diseñar un feed adictivo ni optimizar por tiempo de pantalla. No vender datos, inferir estados emocionales o vitales, ni utilizar contenido íntimo para publicidad. La experiencia debe promover vínculos auténticos, bienestar, respeto y control del usuario.

## D. QR como puente entre el mundo físico y el digital

El QR debe ser una capacidad transversal para conectar objetos, lugares e historias; no quedar limitado a lápidas:
- Placas QR para lápidas, memoriales y espacios de recuerdo, conservando el flujo existente.
- Placas y medallas para mascotas, identificadores de pertenencia o acceso a un perfil autorizado, con información de contacto opcional y protección frente a exposición de datos sensibles.
- Portarretratos físicos con QR integrado, impreso o incorporado en una pieza 3D; al escanearlo se abre una historia, álbum, video o presentación elegida por el titular.
- Marcos de fotos familiares, regalos personalizados, álbumes, urnas, cajas de recuerdos y objetos conmemorativos.
- QR para celebraciones, aniversarios, bodas, nacimientos, adopciones, homenajes en vida y eventos familiares.
- QR para espacios institucionales, culturales o comunitarios con contenido histórico autorizado.

Cada QR debe apuntar a una URL estable y redirigible, no contener datos personales en claro. Debe poder revocarse, reasignarse de manera segura y conservar compatibilidad con códigos ya impresos. Incluir controles anti-clonación/abuso proporcionales, vista previa del destino y opción de reportar un QR comprometido.

## E. Portarretratos y productos físicos imprimibles en 3D

Ampliar el generador 3D para crear una familia de productos configurables, además de la placa de lápida ya definida:
- Portarretratos de escritorio y pared con soporte, encastre o alojamiento para QR.
- Marcos con QR visible e integrado en el diseño, legible por cámara desde distancias y ángulos razonables.
- Bases, soportes, medallones, placas para mascotas, llaveros y piezas de recuerdo.
- Diseños modulares con variantes de tamaño, orientación, borde, material y montaje.
- Exportación STL y, cuando resulte viable, 3MF/SVG/formatos de vista previa; el STL no conserva color ni parámetros de impresión.
- Variantes de una o varias piezas, tolerancias de encastre, espesores mínimos, soportes y orientación de impresión documentados.
- Plantillas con zonas reservadas para foto, nombre o texto, evitando que texto o decoración invadan la zona silenciosa del QR.

**Requisitos de fabricación y calidad:** mallas cerradas/watertight cuando corresponda, escala/unidades explícitas en milímetros, geometría no autointersectante, tolerancias verificables, QR con corrección de errores adecuada, módulos suficientemente grandes, contraste físico real, zona silenciosa, pruebas de lectura en piezas de muestra y validación antes de fabricar. No prometer legibilidad o resistencia sin pruebas físicas. ASA/PETG y otros materiales se seleccionarán según uso interior/exterior, UV, temperatura, humedad, contacto y seguridad; no asumir que un material es universalmente apto.

El configurador debe permitir personalización sin exigir conocimientos de CAD. Mostrar una previsualización 2D/3D y advertir si el QR o el texto quedan por debajo de las dimensiones mínimas recomendadas. La generación y descarga de archivos debe estar protegida por titularidad, permisos, límites y trazabilidad.

## F. Experiencias y módulos de producto propuestos

- **Mi historia:** perfil vivo donde una persona escribe, organiza y comparte su propia historia, proyectos, recuerdos y mensajes.
- **Huellitas InMemori:** perfiles y espacios para mascotas, con vida cotidiana, adopción, cumpleaños, aventuras, álbumes y homenajes.
- **Álbum vivo:** colecciones compartidas que familiares y amistades pueden enriquecer con autorización.
- **Momentos:** publicaciones temporales o permanentes elegidas por el titular, con archivo y exportación.
- **Círculos:** grupos privados de confianza para familias, amistades, equipos o comunidades.
- **Legado en vida:** mensajes, cartas, audios, videos y cápsulas que el titular prepara para fechas o destinatarios definidos, con mecanismos seguros de acceso y sin automatizar decisiones legales o sucesorias.
- **Memorial y homenaje:** evolución del recorrido póstumo existente, respetuoso, accesible y con privacidad configurable.
- **Objetos con memoria:** catálogo/configurador de QR y productos físicos, con producción propia o aliados.
- **Mapa de recuerdos:** ubicaciones de historias y lugares significativos, siempre con ubicación voluntaria y precisión controlada; nunca revelar domicilio o ubicación sensible por defecto.
- **Encuentros:** eventos familiares o comunitarios vinculados a historias, álbumes o perfiles, con invitaciones y permisos.

Estos nombres son propuestas de experiencia/producto; no implican que los módulos ya estén implementados ni que todos deban lanzarse simultáneamente.

## G. Privacidad, seguridad, confianza y protección

1. Privado por defecto para contenido de personas vivas, mascotas y grupos; la publicación pública requiere acción informada del titular autorizado.
2. En perfiles de menores, la creación y gestión debe estar bajo responsabilidad adulta autorizada, con minimización de datos, controles reforzados y sin perfiles públicos por defecto.
3. En perfiles de mascotas, solo el responsable autorizado puede administrar identidad, ubicación, contacto y contenido; nunca exponer domicilio, rutinas o geolocalización precisa por defecto.
4. Fotos, videos, voz, mensajes, ubicación y datos biográficos requieren consentimiento y permisos claros; la restauración/generación IA debe ser transparente, revisable y opcional.
5. Prohibido inferir fallecimiento, parentesco, propiedad, identidad o consentimiento a partir de IA o señales indirectas.
6. Separar titularidad de contenido, administración, contribución y acceso; admitir transferencia segura, sucesión documentada, revocación y auditoría.
7. Moderación y denuncia para contenido público/comunitario, prevención de suplantación, acoso, fraude, spam y uso no autorizado de imagen/voz.
8. Exportación y eliminación con reglas comprensibles, retención definida y protección contra borrado accidental.
9. Los QR no deben saltarse permisos: escanear un código no equivale a consentimiento ni concede acceso a contenido privado.
10. No convertir un perfil vivo en memorial por automatización, inactividad, reporte de terceros o inferencia algorítmica.

## H. Estrategia de evolución sin frenar InMemori 1.0

La ampliación de visión no autoriza a abandonar ni postergar los recorridos ya comprometidos en V6. Mantener el recorrido memorial y su vista previa gratuita funcionando. Diseñar el dominio de forma extensible para personas, mascotas y experiencias de vida, y construir los nuevos recorridos en cortes verticales verificables.

Orden estratégico sugerido:
1. Asegurar que el modelo actual de persona/mascota y QR no cierre la puerta a historias de personas vivas, mascotas vivas y grupos.
2. Completar y validar el recorrido comercial y memorial comprometido en V6.
3. Incorporar perfil vivo y perfil de mascota con privacidad y titularidad.
4. Ampliar QR y generador 3D desde la placa a portarretratos y objetos de recuerdo.
5. Incorporar círculos privados, álbum colaborativo y línea de tiempo.
6. Evolucionar a la red de historias y encuentros con moderación, exportación y controles de confianza.

La planificación concreta debe priorizar valor real, reutilización de la arquitectura, seguridad, accesibilidad, costo sostenible y capacidad operativa. No crear servicios, proveedores o infraestructura de pago sin aprobación. Toda función debe tener criterios de aceptación y pruebas; diferenciar propuesta, implementada, validada y operativa.

**Nueva definición de InMemori:** una plataforma de historias y vínculos que acompaña la vida, celebra a quienes amamos, incluye a nuestras mascotas, preserva lo que importa y mantiene accesibles los recuerdos con objetos físicos y experiencias digitales conectadas.

## HITO 049 — ACCESO DE USUARIOS Y CENTRO DE ADMINISTRACIÓN DE PLATAFORMA

### Objetivo obligatorio
InMemori debe ofrecer una experiencia completa de acceso para usuarios y un centro de administración real para operar la plataforma. El acceso y la administración son superficies principales del producto, con diseño mobile-first y controles de autorización aplicados en servidor y base de datos.

### A. Portal de acceso y cuenta de usuario
1. Mantener rutas claras para iniciar sesión (/login) y crear cuenta (/register), con identidad visual InMemori, formularios accesibles, mensajes en español rioplatense, estados de carga y errores comprensibles.
2. Incorporar recuperación de contraseña:
   - /forgot-password: solicitar enlace mediante Supabase Auth resetPasswordForEmail.
   - El mensaje de respuesta no debe revelar si el correo está registrado.
   - El enlace vuelve por /auth/callback y solo admite /reset-password como continuación segura.
   - /reset-password: actualizar contraseña con auth.updateUser, validar mínimo de 8 caracteres y confirmación coincidente.
   - No guardar ni registrar contraseñas, tokens ni enlaces de recuperación en logs.
3. Preservar la vinculación de la vista previa gratuita al titular después de registro o login, incluyendo el mecanismo de reintento si la reclamación falla.
4. Toda redirección next debe usar allowlist de rutas internas; nunca aceptar URLs externas, //, barras invertidas ni rutas arbitrarias.
5. Tras autenticación, enviar al usuario a su espacio (/dashboard) o al destino interno validado. Los privilegios administrativos no se infieren desde metadata editable del usuario, correo, query string ni estado de navegador.
6. El perfil de cuenta debe mostrar sus propios datos y recursos, sin exponer información de otros titulares. Mantener logout, sesión y protección de rutas con Supabase Auth.

### B. Centro de Administración de InMemori
1. La ruta /admin es exclusiva para usuarios autenticados con concesión vigente en base de datos. La UI nunca sustituye la verificación del middleware, getAdminContext() y RPCs protegidas.
2. Diferenciar claramente:
   - Administrador de plataforma (operations): operaciones habilitadas y acotadas por APIs: indicadores, órdenes y logística, directorio de homenajes en modo lectura, liquidaciones B2B y consulta/gestión de videos autorizados.
   - Superadministrador (global): además, directorio global de usuarios, concesión/revocación de accesos administrativos, auditoría y herramientas globales que se incorporen con controles explícitos.
   - No convertir por conveniencia al administrador operativo en superadministrador. Los permisos son mínimos y verificables.
3. El centro debe ofrecer navegación compacta y responsive con: resumen e indicadores; órdenes, pagos verificados y logística; homenajes y placas QR; comisiones y aliados B2B; videos y procesamiento; directorio global de usuarios; permisos y revocaciones; auditoría; y Centro de herramientas con accesos a módulos existentes y sus límites.
4. Herramientas futuras de plataforma (planes/precios, configuración, integraciones, moderación, soporte, almacenamiento, trabajos, estado de servicios, seguridad, backups, despliegues y feature flags) deben incorporarse como módulos reales con API, autorización, validación, auditoría, rollback cuando corresponda y pruebas. No mostrar controles decorativos ni acciones simuladas.
5. Seguridad y límites innegociables:
   - Los pagos se reflejan únicamente después de verificación del proveedor; el panel no puede marcarlos manualmente.
   - El directorio de homenajes no permite leer ni editar biografías privadas, fotos privadas, PIN, GPS sensible, condolencias privadas, cápsulas ni consentimientos.
   - No suplantar usuarios ni cambiar contraseñas de terceros desde el panel.
   - Concesiones/revocaciones de privilegios requieren superadmin, motivo y evento de auditoría.
   - No exponer secretos, tokens OAuth, claves, datos de pago sensibles ni trazas internas.
   - Toda mutación administrativa debe tener autorización server-side, esquema validado, protección CSRF y auditoría append-only.
6. El panel debe explicar qué operaciones están disponibles y cuáles requieren un módulo/permiso futuro, sin presentar como implementadas capacidades que aún no existen.

### C. Criterios de aceptación
- Un usuario puede registrarse, iniciar sesión, pedir recuperación, completar el cambio de contraseña y volver a entrar.
- La recuperación no revela existencia de cuentas y las redirecciones no permiten open redirect.
- La vista previa gratuita conserva su continuidad con la cuenta.
- Un usuario común no puede entrar a /admin ni llamar sus APIs.
- Un administrador operativo ve solo herramientas operativas; un superadministrador ve además usuarios, permisos y auditoría.
- La interfaz de herramientas enlaza únicamente módulos realmente existentes; cualquier capacidad pendiente queda explícitamente identificada como futura.
- Pruebas cubren los flujos de Auth, allowlist de redirecciones, autorización por rol y límites de privacidad del centro administrativo.

### Estado de implementación al incorporar este hito
- Implementado en esta etapa: enlace de recuperación en login, solicitud de enlace Supabase, pantalla de actualización de contraseña, allowlist del callback y directorio de usuarios + Centro de herramientas en el panel existente.
- Ya existente y conservado: login/registro, claim de vista previa, protección de /admin, indicadores, órdenes/logística, directorio de homenajes, comisiones B2B, videos, permisos y auditoría.
- No declarar implementados todavía: administración de planes/precios, secretos/integraciones, despliegues, backups, feature flags, soporte ni controles de infraestructura. Deben construirse como módulos protegidos antes de exponerse.


## DIRECTIVA PRIORITARIA — CONSTRUCCIÓN DE INTERFAZ GRÁFICA Y FUNCIONALIDAD (2026-12-21)

### Prioridad de ejecución
A partir de esta directiva, priorizar la **construcción de la interfaz gráfica del entorno web de InMemori y la funcionalidad real de esa interfaz**, tomando como fuente obligatoria las especificaciones de diseño, identidad visual, navegación, pantallas, módulos y experiencias ya detalladas en este Prompt Maestro y sus hitos. No volver a postergar la construcción visible del producto por ciclos prolongados de auditorías o validaciones preventivas.

1. **Construir primero la experiencia web:** avanzar de manera continua sobre las pantallas, layouts, navegación, componentes, formularios, paneles, estados, vistas responsive y recorridos principales ya especificados. Respetar la identidad InMemori, paleta, tipografías, tono, accesibilidad y enfoque mobile-first establecidos en este documento.
2. **La interfaz debe funcionar, no ser decorativa:** cada botón, enlace, formulario, selector, modal, filtro, indicador y acción visible debe tener comportamiento implementado y conectado al flujo correspondiente. No presentar controles simulados como funciones terminadas. Cuando una capacidad backend todavía no exista, dejar un estado claro y una integración preparada sin inventar resultados.
3. **Priorizar cortes verticales utilizables:** completar pantallas y recorridos de extremo a extremo, reutilizando componentes y servicios existentes. Elegir el siguiente trabajo por valor visible y funcional para el usuario, no por la cantidad de controles estáticos o documentos de auditoría producidos.
4. **Validaciones proporcionales durante la construcción:** limitar auditorías exhaustivas, matrices duplicadas, inspecciones repetitivas y pruebas preventivas que no sean necesarias para implementar el trabajo inmediato. Antes de integrar cada cambio, realizar solo comprobaciones breves y pertinentes para detectar errores evidentes, incompatibilidades o riesgos críticos.
5. **Corregir iterativamente mediante pruebas:** una vez construida la interfaz y sus recorridos funcionales, ampliar las pruebas de forma progresiva. Corregir los defectos concretos que las pruebas demuestren, priorizando primero los bloqueos funcionales, errores de autorización, pérdida de datos y exposición de información privada. No exigir una auditoría integral como condición previa para avanzar con cada pantalla.
6. **No rebajar los límites críticos:** esta prioridad no autoriza a desplegar, fusionar, aplicar migraciones remotas, escribir en Supabase remoto, tocar Render/AutoDeploy, consumir servicios pagos ni ejecutar acciones externas que requieran autorización. Mantener controles mínimos de seguridad, privacidad, permisos y protección de datos en cada función construida.
7. **Registro breve y útil:** actualizar el Historial Maestro append-only con el avance real, pantallas/recorridos implementados, pruebas ejecutadas y defectos pendientes. Evitar convertir el historial o las matrices de validación en un sustituto de la construcción del producto.

**Regla de desempate:** si hay que elegir entre seguir ampliando auditorías no bloqueantes o construir una pantalla/funcionalidad ya especificada, se debe priorizar la construcción de la interfaz gráfica y su comportamiento funcional. Las pruebas posteriores guiarán el endurecimiento y las correcciones, sin omitir los controles críticos indicados arriba.


## Regla de navegación por etapas — continuidad visible

En los recorridos de creación y edición de homenajes, cada etapa visible debe terminar con un botón **Continuar** que lleve a la siguiente etapa del recorrido. El avance debe respetar el estado real: las operaciones que requieren guardar deben conservar su acción explícita, los controles no deben afirmar que un contenido se guardó si el servidor no lo confirmó, y continuar nunca debe publicar el homenaje, cambiar su privacidad, iniciar un render ni consentir el envío de datos a terceros. Las etapas opcionales (por ejemplo, video o cápsulas según el plan) deben omitirse del recorrido y el botón debe apuntar a la siguiente etapa realmente disponible. El último paso debe ofrecer una salida clara hacia el espacio del usuario. Los botones de continuidad son navegación, no sustituyen los botones de guardar, generar, cargar, publicar o autorizar.


## Corrección de modelo de cuentas — directiva vigente del usuario (2026-12-21)

El modelo de cuentas de InMemori tiene únicamente dos tipos: **Usuario** y **Administrador de la plataforma**. No existe un rol Superadministrador ni un rol Partner/Aliado. Las marmolerías, funerarias y demás aliados B2B se conservan como entidades o relaciones comerciales asociadas a cuentas de usuario, nunca como tercer tipo de cuenta. Las menciones anteriores a superadministrador, niveles admin/superadmin o role=partner quedan como antecedentes históricos del documento y no constituyen el modelo de producto vigente. Las próximas construcciones deben respetar esta corrección y no añadir controles de interfaz para roles inexistentes.

## Hito 077 — continuidad en las secciones de la experiencia pública

La experiencia pública principal (ModernLandingShell) presenta cinco secciones: Inicio, Crear homenaje, Cómo funciona, Planes y Aliados. Cada sección debe finalizar con un botón visible **Continuar** que navegue a la siguiente sección del recorrido; la sección Aliados cierra con **Comenzar mi homenaje** y vuelve al inicio del flujo de creación. La navegación no debe activar pagos, crear cuentas, publicar contenido ni ejecutar operaciones de backend. En móviles y escritorio el botón debe conservar accesibilidad de teclado y estado visible.


## Aclaración de continuidad conversacional — botón Continuar (2026-12-21)

El botón **Continuar** mencionado en el protocolo P0 se presenta únicamente al final de cada etapa de construcción comunicada en ChatGPT, para que el usuario autorice el siguiente hito. No es un requisito para cada sección, pantalla o etapa de navegación del producto web. No añadir botones de navegación «Continuar» a InMemori por esta regla; incorporar navegación dentro del producto solo cuando el flujo funcional lo requiera y esté especificado de forma independiente. Esta aclaración prevalece sobre interpretaciones previas, incluido el registro Hito 077 que describió continuidad al final de secciones de la landing.

## Hito 078 — experiencia unificada de acceso, registro y recuperación

Las rutas `/login`, `/register`, `/forgot-password` y `/reset-password` comparten una experiencia visual mobile-first con identidad oficial InMemori, composición editorial en escritorio, formulario legible en móvil, estados accesibles y enlaces claros de regreso. La autenticación usa Supabase Auth; el registro público crea cuentas de Usuario y nunca permite elegir o autoasignarse el tipo Administrador de la plataforma. Los privilegios administrativos se asignan únicamente mediante autorización interna protegida. Debe conservarse la vinculación de vistas previas, la allowlist de redirecciones y el mensaje de recuperación que no revela si existe una cuenta. Los controles de mostrar/ocultar contraseña son accesibles y no almacenan ni transmiten datos adicionales.


## Hito 079 — modelo único de cuentas y relaciones comerciales B2B

El modelo de cuentas de InMemori tiene exactamente dos tipos: **Usuario** y **Administrador de la plataforma**. La columna profiles.role solo admite user o admin. No existe un tipo de cuenta Superadministrador ni Partner.

Las facultades administrativas se representan como concesiones verificables en admin_access_grants, cuyo access_level es únicamente admin. El campo scope conserva el alcance funcional operations o global; no constituye un tercer tipo de cuenta. Las cuentas administrativas que históricamente tenían alcance global conservan todas sus facultades al convertirse en admin/global. Solo un administrador con alcance global puede conceder o revocar concesiones, y todas esas operaciones permanecen auditadas. Las funciones, rutas, middleware, panel y políticas RLS deben validar el nuevo contrato y fallar de forma cerrada.

Los aliados B2B son relaciones comerciales, no cuentas ni roles separados. La relación se registra en partner_accounts vinculada a una cuenta Usuario, con código de referido, tasa de comisión y estado de habilitación. Portal B2B, captura de referidos, checkout, pedidos de mostrador y liquidaciones deben consultar esa relación activa. Las órdenes conservan el vínculo comercial y sus snapshots financieros; el usuario aliado mantiene su propia cuenta normal.

La migración aditiva 054_unified_account_types_and_partner_relationships.sql versiona la conversión y debe revisarse en CI/base desechable. No se aplica en Supabase remoto sin autorización expresa. No editar ni reescribir migraciones históricas ya publicadas; la migración nueva transforma el estado final.


### Hito 079 — protección del tipo de cuenta y validación integral

El cambio de profiles.role debe estar protegido en la base de datos: una persona no puede elevar su cuenta editando su propio perfil ni manipulando una variable de sesión. Los cambios de tipo solo pueden realizarse desde funciones de servidor autorizadas cuyo propietario sea el propietario de la tabla; los grants activos determinan el tipo Administrador y su alcance. La concesión y revocación deben mantener sincronizados perfil, permisos y auditoría.

La relación B2B canónica es partner_accounts. Los atributos comerciales duplicados no deben permanecer en profiles. El portal, referidos, checkout, pedidos, comisiones y RPC deben consultar la relación activa. La migración 054 debe probarse sobre una base PostgreSQL desechable aplicando la cadena completa, junto con pruebas RLS, autorización y flujos de aliados. No se declara completada la validación hasta que CI aporte evidencia.


### Alcance exacto de la validación PostgreSQL del Hito 079

El workflow PR-scoped de render/cola debe aplicar explícitamente las migraciones 001–022 y 043–054, en orden, sobre PostgreSQL desechable. Debe mantener excluidas las migraciones 023–027 y no utilizar un glob indiscriminado de todas las migraciones. Las pruebas de esquema completo y cola deben preparar exactamente ese mismo conjunto cuando se ejecutan fuera del workflow. Esta regla de CI no autoriza despliegues ni migraciones remotas.


### Dependencias de CI: exclusión de migración 049

La validación PR-scoped del Hito 079 aplica 001–022, 043–048 y 050–054. La migración 049 no se aplica en este conjunto porque depende de preview_claim_transfers, que proviene de una migración excluida del workflow de render/cola. No incluir 049 ni ampliar el conjunto para incorporar migraciones excluidas solo para satisfacerla: INMEMORI 1.0 debe conservar las exclusiones vigentes. La migración 054 no depende de 049.


### Criterios de salida de CI del Hito 079

El contrato TypeScript de la consulta de comisiones debe tratar la relación profiles devuelta por PostgREST como colección y seleccionar el primer perfil asociado de forma tipada. Las pruebas PostgreSQL deben distinguir entre fallos de la migración 054 y pruebas pertenecientes a migraciones excluidas; solo estas últimas se omiten condicionalmente cuando su función base no está instalada.


### Contratos de pruebas relacionados con cambios de modelo

Cuando una consulta comercial se traslada de profiles a partner_accounts, actualizar las pruebas para verificar user_id, active y el identificador de la relación, no el rol heredado Partner. Los tests de interfaz deben comprobar el markup real y el comportamiento de la función, no una forma JSX obsoleta.


### Hito 079 — validación CI aprobada

El modelo unificado de cuentas y la migración 054 quedaron implementados y validados en CI. El conjunto PostgreSQL aprobado aplicó 054 en una base desechable y pasó las pruebas de RLS, autorización, relación B2B, esquema y cola. Las pruebas de aplicación, TypeScript, contratos, audio, portal aliado, video y Docker también pasaron. Esta validación no equivale a aplicar la migración en Supabase remoto ni a desplegar.


## Hito 080 — compartir el homenaje público desde móvil y escritorio (21/12/2026)

- Se retoma desde HEAD 08e88720523474d296fcd69fc3fa7ec75ea0253c en `chore/reproducible-npm-lock`. Antes de construir se leyeron íntegramente Prompt Maestro V6, Historial Maestro principal y continuación Hito 062. El Prompt de Mejoras Futuras se consultó únicamente para confirmar su bloqueo: no se ejecutó ni se modificó.
- Se identificó un faltante funcional en la página pública `/m/[slug]`: el homenaje podía consultarse, pero no ofrecía una acción directa para compartir el enlace desde la propia experiencia.
- Se incorpora `MemorialShareActions` debajo de la identidad del homenaje. En dispositivos compatibles utiliza Web Share API; si no está disponible, intenta copiar el enlace con Clipboard API. Si el navegador bloquea ambas opciones, muestra el enlace en un campo seleccionable para copia manual.
- Se mantienen dos acciones explícitas: **Compartir homenaje** y **Copiar enlace**. El estado se comunica mediante una región accesible `role=status`/ `aria-live`; el control informa cancelación, éxito y fallback sin afirmar una copia no confirmada.
- La funcionalidad opera sobre la URL pública actual y el título del homenaje. No añade endpoints, no modifica el estado de publicación, no cambia consentimientos, no expone datos adicionales y no altera las reglas de visibilidad.
- Se añade `src/lib/memorial-share.ts` con lógica aislada para compartir, copiar, cancelación de la hoja nativa y fallback manual; se incorpora `tests/public-memorial-share.test.ts` a `test:preview` para validar esos resultados y la integración en la página pública. Son pruebas de contrato y lógica; la ejecución real del menú nativo depende del navegador/dispositivo.
- No se ejecutaron pruebas locales ni workflows manuales. El push puede activar CI automática; sus resultados deben consultarse antes de declarar el hito validado. Sin despliegue, merge, migraciones ni escrituras remotas Supabase/Storage, Render/AutoDeploy o servicios pagos.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 080 — cierre de CI automática — 21/12/2026

- Commit de código validado: `8641cf8c364b40f8fd4257aedce0d8c4466a6040`. La rama `chore/reproducible-npm-lock` recibió el commit mediante avance fast-forward con SHA esperado.
- Los 11 workflows automáticos asociados al commit finalizaron `completed/success`; se consultaron sus jobs y pasos:
  - `50904878715` — Anonymous preview, commercial landing and partner portal checks: TypeScript strict, pruebas de aplicación y ESLint.
  - `50904878648` — Docker runtime contract checks (no container execution).
  - `50904878689` — Render queue, supervisor and PostgreSQL integration tests.
  - `50904878750` — Migraciones 001–042 y 044–049, seguridad/B2B/media/cápsulas (043 excluida en ese workflow).
  - `50904878633` — Private memorial audio validation helpers.
  - `50904878731` — Read-only memorial video inventory tests.
  - `50904873883` — Reproducible npm and Dockerfile contract.
  - `50904873911` — Prepare reproducible npm lockfile.
  - `50904873900` — Private memorial audio SQL contract.
  - `50904873902` — Private memorial audio validation helpers (push).
  - `50904874033` — Render audio mix tests y app audio options.
- La suite principal ejecutó 254 pruebas: 254 aprobadas, 0 fallidas y 0 omitidas. Las cinco pruebas nuevas del Hito 080 pasaron (hoja nativa, copia por portapapeles, cancelación, fallback manual e integración sin alterar privacidad/publicación).
- TypeScript estricto pasó. ESLint finalizó sin errores; registró tres advertencias preexistentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm. No corresponden al componente nuevo de compartir.
- Las pruebas PostgreSQL/cola y migraciones se ejecutaron en bases/contenedores desechables de CI. No representan escrituras en Supabase remoto ni un despliegue.
- No se ejecutaron pruebas locales ni workflows manuales. Sin deploy, merge, migraciones/escrituras remotas Supabase/Storage, cambios Render/AutoDeploy ni servicios pagos. PR #1 continúa abierto, Draft y sin merge.


## Hito 081 — seguimiento verificable del pago y continuidad al asistente de homenaje (21/12/2026)

- Se retoma desde HEAD `5c12b7c28466038fe3aff7d84c7fb7a72338a504` en `chore/reproducible-npm-lock`. Se leyeron íntegramente Prompt Maestro V6 y ambos Historiales Maestros antes de intervenir. El Prompt Maestro de Mejoras Futuras no se ejecutó ni modificó.
- Se identificó un hueco concreto del recorrido P0 Inicio → plan → checkout → pago → creación: la página de retorno consultaba únicamente `orders.status`, sin contrastar `paid_at`, `mp_payment_id` y `mp_provider_status='approved'` como ya exige el dashboard. Además, mostraba el estado solo una vez, sin actualización automática/manual ni enlace directo al asistente pago.
- Se centraliza el criterio de confirmación en `src/lib/payments/order-status.ts`: una orden solo se considera pagada cuando su estado de cumplimiento es válido y existen fecha, ID de pago y aprobación explícita del proveedor. Un estado textual aislado no habilita el asistente.
- Se añade `GET /api/orders/[orderId]/status`, autenticado y acotado al propietario mediante `user_id`; devuelve solo el snapshot mínimo de su propia orden, el indicador calculado en servidor y cabeceras `private, no-store`/ `Vary: Cookie`. No consulta ni altera directamente Mercado Pago ni cambia el estado de la orden; la fuente de confirmación sigue siendo el webhook verificado existente.
- La página `/checkout/return` ahora monta `CheckoutReturnStatus`: refleja el estado inicial leído server-side, consulta automáticamente el endpoint durante un minuto como máximo, evita solicitudes simultáneas, permite actualizar manualmente y comunica fallos de consulta sin convertirlos en rechazo o aprobación. No invita a pagar otra vez mientras la notificación se procesa.
- Solo cuando el snapshot devuelve aprobación verificable aparece **Continuar con mi homenaje**, enlazado a `/dashboard/create/[orderId]`. El endpoint y el wizard siguen validando sesión, titularidad y pago; el CTA no reemplaza controles server-side. Se conserva acceso al dashboard.
- Se agrega `tests/checkout-return-status.test.ts` a `test:preview`: cubre la evidencia completa de pago, estados no confirmados, protección de endpoint, polling, actualización manual y CTA de continuidad. Son pruebas de lógica y contratos de fuente; no simulan Mercado Pago real ni una sesión de navegador.
- No se modifica el webhook ni la lógica de checkout, no se crean migraciones y no hay escrituras remotas. Sin build/test local ni workflows manuales; la CI automática debe validar el commit. Sin deploy, merge, Supabase/Storage remoto, Render/AutoDeploy o recursos pagos.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 081 — cierre de validación automática — 21/12/2026

- Commit funcional final validado por CI: `d10907a81beec341706b80ce96942f1cb0e17e92`. El primer contrato Docker detectó que la matriz canónica con guion bajo (`docs/API_SECURITY_MATRIX_HITO_036.md`) no incluía la ruta nueva; la corrección inicial había actualizado el archivo homónimo sin guion bajo. Se corrigió la matriz canónica y quedó en 45/45 rutas. La prueba de ownership del inventario también incorpora explícitamente el endpoint nuevo.
- Los ocho workflows automáticos del commit final finalizaron `completed/success`; se consultaron jobs y pasos:
  - `50906242459` — Anonymous preview, commercial landing and partner portal checks: TypeScript strict, 258 pruebas de aplicación (258 pass, 0 fail) y ESLint.
  - `50906242448` — Docker runtime contract checks (no container execution): 243 pruebas estáticas; success.
  - `50906242545` — Render queue, supervisor and PostgreSQL integration tests: PostgreSQL desechable, RLS/Storage/perfil público/cola/concurrencia y suites worker/QR; success. La suite de esquema registró 61 pruebas con 4 skips condicionales ya previstos por funciones fuera del conjunto; otras suites ejecutaron 31 y 114 pruebas.
  - `50906242467` — Migraciones 001–042 y 044–049, con 043 excluida; pruebas PostgreSQL desechables y contratos B2B/YouTube; success.
  - `50906242582` — Private memorial audio validation helpers: TypeScript strict, validación, API, handlers inyectados y contratos UI; success.
  - `50906242496` — Read-only memorial video inventory tests; success.
  - `50906233654` — Prepare reproducible npm lockfile; success.
  - `50906233524` — Reproducible npm and Dockerfile contract; success.
- Las cuatro pruebas específicas del Hito 081 quedaron incluidas en la suite de aplicación, que pasó 258/258. El chequeo TypeScript estricto pasó. ESLint terminó sin errores y mantuvo tres advertencias de `<img>` en componentes existentes; no son errores nuevos del Hito 081.
- Las pruebas PostgreSQL y de migraciones se ejecutaron únicamente en bases/contenedores desechables de CI. No se hicieron escrituras en Supabase remoto ni Storage remoto; no se consultó ni modificó Mercado Pago real. Los contratos estáticos no se presentan como pruebas E2E de navegador.
- Se corrigieron dos ejecuciones automáticas Docker fallidas anteriores (runs `50905772688` y `50906082349`) causadas por la ruta de matriz equivocada/duplicada; no se reintentaron manualmente. El run final `50906242448` pasó con la matriz canónica 45/45.
- No se ejecutaron pruebas locales ni workflows manuales. Sin deploy, merge, migraciones/escrituras remotas Supabase/Storage, cambios Render/AutoDeploy ni recursos pagos. PR #1 permanece abierto, Draft y sin merge.


## Hito 082 — captura voluntaria de coordenadas GPS en el asistente y editor (21/12/2026)

- Se retoma desde HEAD `faee493be070a3e665dcd3d3afef9263bde09cb2` en `chore/reproducible-npm-lock`. Se consultaron Prompt Maestro V6 e Historiales Maestros antes de elegir el siguiente recorrido. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- El flujo de creación y edición ya permitía ingresar latitud y longitud manualmente, pero no ofrecía capturar la posición del dispositivo, aunque el blueprint contempla geolocalización GPS de la sepultura.
- Se agrega `GraveLocationCapture`, un control reutilizable mobile-first que solicita permiso explícito mediante la API de geolocalización del navegador, solicita alta precisión con timeout acotado y completa ambas coordenadas con seis decimales. El usuario puede seguir corrigiéndolas manualmente.
- Se integra tanto en el asistente de una orden pagada como en el editor del homenaje privado. Los errores de permiso denegado, posición no disponible, timeout y ausencia de soporte se comunican sin bloquear la edición manual.
- La lectura GPS no realiza ninguna escritura ni transmisión por sí sola. Las coordenadas quedan en el estado local del formulario y solo se envían cuando el titular confirma el guardado existente; se mantienen la validación de pares, rangos y ownership server-side. No se altera la privacidad ni se publica el homenaje.
- Se incorpora una prueba de contrato a `tests/memorial-wizard.test.ts`, ya incluido en `test:preview`, para comprobar captura, permisos/errores, integración en ambos formularios y persistencia únicamente mediante los mecanismos de guardado existentes.
- No se añade migración, endpoint ni dependencia. No se ejecutan pruebas locales ni workflows manuales; la CI automática del push debe validar TypeScript y la suite. Sin deploy, merge, escrituras remotas Supabase/Storage ni cambios Render/AutoDeploy.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y no ejecutado.


## Hito 083 — revisión privada de ubicación antes de publicar (21/12/2026)

- Se retoma desde HEAD `17ac6316a2bdb8bfcb0ea7d858478407b53c8045` en `chore/reproducible-npm-lock`. Se verificaron HEAD, main, PR #1 y CI existente; se consultaron Prompt Maestro V6 e Historiales Maestros antes de intervenir. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Se completa el recorrido iniciado en Hito 082: el titular ya podía capturar y guardar GPS en el asistente/editor y la página pública ya mostraba cómo llegar, pero la vista previa privada anterior a la publicación no incluía el cementerio, las coordenadas ni las indicaciones de sector. El titular no podía revisar esos datos en el contexto donde confirma visualmente su homenaje.
- `src/app/dashboard/memorials/[id]/preview/page.tsx` amplía su lectura existente, todavía filtrada por `user_id`, `is_preview_draft=true` e `is_public=false`, para recuperar `cemetery_name`, `grave_lat`, `grave_lng` y `grave_sector_notes`.
- La vista previa presenta un apartado responsive «Ubicación de la sepultura», con cementerio, coordenadas a seis decimales e indicaciones. Cuando ambas coordenadas están presentes, ofrece abrir una ruta peatonal en Google Maps. Si no hay datos, explica que el apartado es opcional y puede completarse en el editor.
- La revisión sigue siendo exclusivamente privada: no cambia publicación, consentimiento, visibilidad, ni datos; no añade endpoints, migraciones ni dependencias. El enlace externo solo se muestra cuando hay un par de coordenadas completo y se abre con `noopener noreferrer`.
- Se agrega una prueba a `tests/memorial-wizard.test.ts`, ya integrada en `test:preview`, para comprobar los campos consultados, ownership del borrador, presentación de ubicación, ruta peatonal, contexto privado y ausencia de mutaciones/publicación.
- Commit funcional: `4b61e3ad4e4e426282794e816db289d6b0e5ef8e`. La validación automática de CI se consulta después del push; no se ejecutan pruebas ni workflows manualmente.
- No se despliega, no se mergea PR #1, no se aplican migraciones ni se realizan escrituras remotas Supabase/Storage; no se modifica Render/AutoDeploy. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 083 — cierre de validación CI automática — 21/12/2026

- HEAD funcional y documental validado: `41457e69fc1589906c7bb94cdec76882d145f055` en `chore/reproducible-npm-lock`.
- Los ocho workflows automáticos asociados a este HEAD finalizaron `completed/success`; se consultaron jobs y pasos:
  - `50909200751` — Anonymous preview, commercial landing and partner portal checks: TypeScript estricto, suite de aplicación y ESLint.
  - `50909200706` — Docker runtime contract checks (sin ejecución de contenedores).
  - `50909200464` — Render queue, supervisor y PostgreSQL integration tests sobre infraestructura desechable de CI.
  - `50909200486` — Migraciones 001–042 + 044–049, seguridad/B2B/media/cápsulas (043 excluida), en PostgreSQL desechable.
  - `50909200655` — Private memorial audio validation helpers.
  - `50909200434` — Read-only memorial video inventory tests.
  - `50909192845` — Reproducible npm and Dockerfile contract.
  - `50909192856` — Prepare reproducible npm lockfile.
- La suite principal ejecutó 260 pruebas: 260 aprobadas, 0 fallidas y 0 omitidas. Incluye la nueva prueba de la vista previa privada y ubicación de sepultura. TypeScript estricto pasó.
- ESLint finalizó sin errores; conservó tres advertencias existentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm. No se agregaron advertencias nuevas.
- Los workflows PostgreSQL y migraciones usaron entornos desechables. No hubo migraciones ni escrituras en Supabase remoto/Storage, pagos reales, build o despliegue de producción. El contrato Docker no ejecutó contenedores.
- PR #1 sigue abierto, Draft y sin merge; `main` permanece intacta. No se iniciaron ni reintentaron workflows manualmente.


## Hito 084 — acceso directo al homenaje publicado desde Mi espacio (21/12/2026)

- Se retoma desde HEAD documental `80c8d151f867209c4e3c17021628f8200a257ecb` en `chore/reproducible-npm-lock`. Se leyeron íntegramente Prompt Maestro V6 y ambos Historiales Maestros antes de intervenir. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Se detectó un corte simple pero importante en el recorrido del titular: en «Mis homenajes» los borradores tenían acciones para editar y revisar, pero los homenajes ya publicados solo mostraban su slug. El titular no tenía una acción directa para abrir el perfil público desde su espacio personal.
- Se agrega en cada tarjeta publicada el CTA «Abrir homenaje público», que navega a `/m/[slug]`. El control solo se presenta cuando `is_public=true` y `is_preview_draft=false`; no aparece en borradores ni en homenajes privados. Se reutiliza el slug ya consultado y la navegación pública existente.
- El enlace es responsive, tiene altura táctil mínima y foco visible accesible. No añade consultas, endpoints, permisos, dependencias ni cambios de datos; la ruta pública mantiene sus controles de publicación actuales. La acción no altera el estado ni expone un borrador.
- Se amplía `tests/dashboard-workspace.test.ts` con una regresión que exige la ruta pública y la condición de publicación, además de conservar la sección de acciones de borrador. La prueba se incluye en el script `test:preview` existente.
- Commits funcionales: `c5baa27b1f4bb780c6f8f88714efb9ee2817f30a` (UI) y `161d7fcd5eaeb0a4ae50eacd86d42c0b8f93aee5` (regresión). CI automática pendiente de consulta; no se ejecutaron pruebas ni workflows manuales.
- No se despliega, no se mergea PR #1, no se aplican migraciones ni se realizan escrituras remotas Supabase/Storage; no se modifica Render/AutoDeploy. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 084 — cierre de CI automática — 21/12/2026

- Commit funcional validado: `161d7fcd5eaeb0a4ae50eacd86d42c0b8f93aee5`. Los ocho workflows automáticos asociados finalizaron `completed/success`: push `50910567782` (Prepare reproducible npm lockfile), `50910567675` (Reproducible npm and Dockerfile contract); pull request `50910577885` (Private memorial audio validation helpers), `50910577799` (migrations 001–042 + 044–049, 043 excluded), `50910577669` (Anonymous preview, commercial landing and partner portal checks), `50910577614` (Render queue, supervisor and PostgreSQL integration tests), `50910577657` (Docker runtime contract checks, no container execution) y `50910577627` (Read-only memorial video inventory tests).
- En el workflow de aplicación pasaron TypeScript estricto, la suite de aplicación que incluye `tests/dashboard-workspace.test.ts` y ESLint. Los demás workflows completaron sus pasos de contrato, PostgreSQL desechable, migraciones de prueba, worker/QR y validación de audio sin fallos. No se ejecutaron pruebas locales ni workflows manuales.
- Los tres documentos maestros se actualizaron append-only en el commit documental `834c6960a7cefc1abe41e0b96a544e5484795f67`. Sus ocho workflows automáticos asociados también finalizaron `completed/success`: push `50910671291` y `50910671202`; pull request `50910683826`, `50910683589`, `50910683648`, `50910683690`, `50910683628` y `50910683689`. Se consultaron jobs y pasos, sin reintentos.
- HEAD final de rama y PR #1: `834c6960a7cefc1abe41e0b96a544e5484795f67`. `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 sigue abierto, Draft, sin merge. Compare: 819 commits ahead y 2 behind; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- No se desplegó, no se mergeó, no se aplicaron migraciones ni se realizaron escrituras remotas Supabase/Storage. Render y AutoDeploy no se modificaron. Los tests PostgreSQL/migraciones se ejecutaron solo en infraestructura desechable de CI; el contrato Docker no ejecutó contenedores. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


## Hito 085 — acceso directo a la administración de homenajes privados desde Mi espacio (21/12/2026)

- Se retoma desde HEAD `bf56bd76924fa1727eb7019831d50a52d99074c2` en `chore/reproducible-npm-lock`. Se verifica el repositorio, la rama, `main`, PR #1 y la CI automática existente. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- Se detecta un hueco en «Mis homenajes»: los borradores tenían sus acciones de edición/continuidad y los publicados podían abrir el perfil público, pero un homenaje pago ya creado y todavía privado no tenía una acción directa en su tarjeta. Tampoco había una entrada de administración junto al enlace público.
- El dashboard deriva `verifiedPaidOrderIds` exclusivamente de las órdenes del usuario cuya evidencia de pago ya supera el criterio existente (`status`, `paid_at`, `mp_payment_id` y `mp_provider_status=approved`). En cada tarjeta no borrador vinculada a una de esas órdenes aparece «Administrar homenaje», con destino al asistente existente `/dashboard/create/[orderId]`.
- El destino reutiliza el recorrido de administración ya implementado, que vuelve a comprobar sesión, titularidad de la orden y pago en servidor. No se crea una ruta alternativa ni se confía en el enlace como autorización. Los homenajes publicados conservan «Abrir homenaje público» y agregan el acceso de administración; los privados no publicados recuperan acceso a edición/gestión. Los borradores mantienen sus acciones actuales.
- Se amplía `tests/dashboard-workspace.test.ts` para cubrir el origen en órdenes con pago verificado, el destino y el texto del CTA. La prueba ya forma parte de `test:preview`. Es un contrato de fuente; la autorización efectiva continúa en el servidor y no se presenta como una prueba E2E de navegador.
- Commit funcional: `ea01db2c4d5c688369764167a0dfc4b88597e936`. La consulta de CI automática queda pendiente de cierre. No se ejecutan pruebas locales ni workflows manuales.
- No se añaden endpoints, consultas remotas, migraciones ni dependencias; no se modifican datos, publicación, consentimiento o visibilidad. Sin deploy, merge, escrituras remotas Supabase/Storage ni cambios Render/AutoDeploy. PR #1 permanece abierto, Draft y sin merge. El Prompt Maestro de Mejoras Futuras continúa intacto.


### Hito 085 — cierre de validación CI automática — 21/12/2026

- La revisión del estado real de GitHub confirmó que Hito 085 ya estaba implementado en el commit funcional `ea01db2c4d5c688369764167a0dfc4b88597e936`; el HEAD documental previo era `dc770a9e7bbe342e2351a351896d832e32e34e65`. No se duplicó ni se reescribió la funcionalidad.
- Se verificó en `src/app/dashboard/page.tsx` que «Administrar homenaje» solo aparece para homenajes no borrador vinculados a una orden del titular con pago verificado por estado, fecha, ID de pago y aprobación del proveedor. El destino reutiliza `/dashboard/create/[orderId]`, cuyo recorrido vuelve a validar sesión, titularidad y pago en servidor. La prueba `tests/dashboard-workspace.test.ts` comprueba origen, condición y destino; es un contrato de fuente, no una prueba E2E de navegador.
- Los ocho workflows automáticos del commit funcional `ea01db2c4d5c688369764167a0dfc4b88597e936` finalizaron `completed/success`: push `50913789566`, `50913789593`; pull request `50913802742`, `50913802718`, `50913802828`, `50913802756`, `50913802764`, `50913802746`. Se consultaron jobs y pasos; no hubo reintentos manuales.
- Los ocho workflows automáticos del commit documental previo `dc770a9e7bbe342e2351a351896d832e32e34e65` también finalizaron `completed/success`: push `50913878943`, `50913879032`; pull request `50913885394`, `50913885222`, `50913885194`, `50913885215`, `50913885216`, `50913885211`. Se consultaron jobs y pasos.
- En la suite principal de aplicación pasaron 262 pruebas: 262 aprobadas, 0 fallidas, 0 omitidas. TypeScript estricto pasó. ESLint terminó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm.
- Los workflows de migraciones y PostgreSQL ejecutaron pruebas únicamente sobre infraestructura desechable de CI; el workflow Docker verificó contratos estáticos y no ejecutó contenedores. Esto no equivale a migrar Supabase remoto ni a desplegar el producto.
- No se desplegó, no se mergeó PR #1, no se aplicaron migraciones ni se realizaron escrituras remotas Supabase/Storage. Render y AutoDeploy no se modificaron. PR #1 permanece abierto, Draft y sin merge; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El Prompt Maestro de Mejoras Futuras sigue intacto y fuera de ejecución.


## Hito 086 — acceso del titular a los archivos de fabricación de su placa QR 3D (21/12/2026)

- Se retoma desde HEAD documental `5edbeddc741c1b7b443695f4fb256ecda0dd84d9` en `chore/reproducible-npm-lock`. Se consultan los documentos maestros, HEAD, main, PR #1 y CI automática; el Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Se identifica una discontinuidad en el recorrido de compra/producción: la placa QR STL/SVG ya podía generarse y descargarse desde el panel administrativo, pero el titular no tenía una acción en «Mi espacio» para obtener sus propios archivos. La experiencia dependía de una intervención administrativa.
- Se agrega `GET/POST /api/memorials/[memorialId]/qr-plate`, con sesión Supabase obligatoria. El servidor deriva el usuario desde Auth y filtra el memorial y la orden por ese titular; vuelve a verificar evidencia de pago (estado permitido, paid_at, mp_payment_id y mp_provider_status approved) y plan/importe/cantidad de placas mediante `qrPlateEligibility`. No confía en IDs de usuario, orden ni elegibilidad del cliente.
- El endpoint reutiliza el generador QR 3D existente, valida límites, geometría watertight/manifold, dimensiones 80×80×3,2 mm, pausa 2,2 mm y corrección QR H. Conserva artefactos privados en `memorial-plates` y metadatos en `memorial_qr_plates`; las descargas se emiten como signed URLs de 60 segundos, con `private, no-store`. Antes de firmar compara bucket y paths con las rutas deterministas derivadas de order_id + memorial_id; no devuelve rutas ni metadatos internos de Storage.
- Se incorpora `OwnerQrPlatePanel` en las tarjetas de «Mis homenajes» para registros no borrador vinculados a órdenes con pago verificado. Ofrece consultar una placa existente, generarla si falta, descargar STL/SVG y renovar enlaces vencidos. Los links se limpian automáticamente a los 60 segundos. Interfaz mobile-first con controles táctiles y estados de carga/error.
- Se incorpora `tests/owner-qr-plate.test.ts` al script `test:preview`; cubre autenticación/ownership, pago y elegibilidad, signed URLs privadas, no-store, paths cercados, ubicación del componente y vencimiento de links. Se actualiza el inventario de rutas y ambas matrices de seguridad para incluir el nuevo handler. La suite principal no constituye E2E de navegador ni prueba Storage remoto.
- En una primera validación automática, CI detectó que la matriz canónica con guion bajo no había recibido la nueva ruta y que una aserción del test esperaba un marcador de helper que no aparece literalmente en el handler. Se corrigieron ambos contratos; no se reintentaron workflows manualmente. Los runs anteriores de CI permanecen como historial de esas iteraciones, y el commit final quedó verde.
- Commit funcional final validado: `2c80f6f1aa629fd32a2fca6a8ade3eabbdb211d7`. Ocho workflows automáticos del PR/push finalizaron `completed/success`: `50917229389` (Prepare reproducible npm lockfile), `50917229510` (Reproducible npm and Dockerfile contract), `50917236679` (Anonymous preview, commercial landing and partner portal checks), `50917236755` (Render queue, supervisor and PostgreSQL integration tests), `50917236741` (migration-chain), `50917236779` (Private memorial audio validation helpers), `50917236799` (Read-only memorial video inventory tests) y `50917236795` (Docker runtime contract checks, no container execution). Se consultaron jobs y pasos.
- La suite principal ejecutó 266 pruebas: 266 aprobadas, 0 fallidas. TypeScript estricto pasó; ESLint terminó con 0 errores y 3 advertencias preexistentes de elementos `<img>`. La suite de PostgreSQL/cola y la cadena de migraciones usaron infraestructura desechable de CI; el contrato Docker no ejecutó contenedores. No se aplicó ninguna migración remota ni se accedió a Storage remoto.
- Estado de rama en el cierre funcional: `2c80f6f1aa629fd32a2fca6a8ade3eabbdb211d7`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin merge y mergeable; compare 842 ahead / 2 behind. No se desplegó, no se mergeó, no se aplicaron migraciones ni escrituras remotas Supabase/Storage; Render y AutoDeploy no se modificaron. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


## Hito 087 — biblioteca local de homenajes para acceso sin conexión (21/12/2026)

- Se retoma desde HEAD documental `5ad7bbedff8f6b0a4d68b46a8a96e93267e59e23` en `chore/reproducible-npm-lock`. Se verifican HEAD, `main`, PR #1 y los ocho workflows automáticos pendientes del cierre anterior; estos runs y sus jobs/pasos terminaron `completed/success`. Se consultan Prompt Maestro V6 e Historiales Maestros antes de construir. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- Se identifica una discontinuidad de uso en el PWA existente: el titular/visitante podía guardar un homenaje público y gestionar copias desde la página de ese homenaje, pero no disponía de una biblioteca central para encontrar sus copias cuando abría InMemori sin señal.
- Se agrega la ruta `/offline` y el componente `OfflineLibrary`, con listado de copias locales, nombre público, slug, cantidad de fotos, fecha de vencimiento, apertura del homenaje y eliminación local con confirmación. La UI es mobile-first y solo intercambia mensajes con el Service Worker; no consulta ni persiste datos remotos.
- Se amplía `public/sw.js` para responder a `/offline`: en línea sirve la página normal; si no hay conexión, genera un HTML autónomo y responsive desde los metadatos locales de Cache Storage. La biblioteca presenta únicamente nombre público, slug, cantidad de fotos y vencimiento; no almacena biografía, ubicación, PIN, datos privados ni credenciales. Los slugs se validan antes de generar enlaces y los nombres se escapan antes de insertarlos en HTML.
- Las copias guardan ahora el nombre de presentación derivado del título público. Se mantiene el TTL de siete días, la verificación de publicación y revisiones de contenido/cápsulas/condolencias/fotos/árbol familiar, el guardado por generaciones y la exclusión de rutas privadas, API, dashboard, vídeos y buckets privados.
- La eliminación desde la biblioteca sin conexión requiere una segunda confirmación y solo borra entradas de Cache Storage del dispositivo. No elimina ni modifica el homenaje original. Se agrega acceso «Ver biblioteca sin conexión» desde el panel de guardado del homenaje.
- Se amplían las pruebas PWA para verificar el fallback `/offline`, listado, escaping, apertura y eliminación confirmada; se agrega `tests/offline-library.test.ts` a `test:preview`. Estas son pruebas de contrato/código; no equivalen a una prueba física de navegador en modo avión ni a una validación en dispositivos reales.
- No se añade migración, endpoint de escritura, dependencia, servicio externo ni almacenamiento remoto. No se modifica la política de publicación, consentimiento, propiedad ni acceso de los homenajes.
- Restricciones respetadas: sin deploy, merge, migraciones ni escrituras remotas Supabase/Storage; Render y AutoDeploy sin cambios; no se ejecutan workflows manuales ni reintentos. La CI automática posterior al push queda pendiente de consulta.


### Hito 087 — ajuste de entrada de la PWA instalada (21/12/2026)

- Se completa el acceso desde el ícono instalado: `start_url` del manifiesto pasa a `/offline`, de modo que InMemori abre la biblioteca local al iniciar la PWA, incluso cuando el dispositivo no tiene conexión.
- Se amplía el contrato del manifiesto para comprobar que la entrada instalada apunta a la biblioteca sin conexión. El inicio web normal de la landing page no cambia.
- Este ajuste no cambia el alcance de datos, la política de caché ni el vencimiento de copias; no requiere migración ni servicios externos.


### Hito 087 — corrección detectada por ESLint (21/12/2026)

- La primera CI del Hito 087 ejecutó 270 pruebas de aplicación aprobadas y TypeScript estricto sin errores; ESLint detectó una expresión regular con escapes duplicados en la extracción del título público del homenaje desde el Service Worker.
- Se corrige el patrón para reconocer correctamente espacios y el cierre de `</title>`. La corrección no modifica los datos almacenados ni el alcance de la biblioteca.
- Los workflows automáticos posteriores al commit correctivo quedan pendientes de consulta; no se reintenta ningún workflow manualmente.


### Hito 087 — cierre de validación CI automática (21/12/2026)

- Commit funcional y correctivo validado: `7703d2732a7ed665a6f9ad4a7e231e31cef20cfa`. Los ocho workflows automáticos asociados finalizaron `completed/success`, con jobs completados correctamente:
  - `50926200072` — Prepare reproducible npm lockfile.
  - `50926200105` — Reproducible npm and Dockerfile contract.
  - `50926208385` — Anonymous preview, commercial landing and partner portal checks.
  - `50926208433` — Docker runtime contract checks (no container execution).
  - `50926208462` — Migration-chain (PostgreSQL desechable; migración 043 excluida según contrato).
  - `50926208260` — Render queue, supervisor and PostgreSQL integration tests (infraestructura desechable).
  - `50926208273` — Private memorial audio validation helpers.
  - `50926208491` — Read-only memorial video inventory tests.
- En el workflow de aplicación pasaron TypeScript estricto y 270 pruebas: 270 aprobadas, 0 fallidas y 0 omitidas. ESLint terminó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al Hito 087.
- La primera ejecución de CI para el cambio intermedio detectó el patrón de expresión regular inválido; se corrigió en el commit funcional/correctivo citado. No se iniciaron ni reintentaron workflows manualmente. La validación verde corresponde al commit correctivo, no al commit intermedio.
- Los workflows de PostgreSQL/migraciones utilizaron únicamente infraestructura desechable de CI; el workflow Docker verificó contratos estáticos sin ejecutar contenedores. No se aplicaron migraciones ni escrituras remotas Supabase/Storage, no se desplegó y no se modificó Render/AutoDeploy.
- La verificación final de la rama antes de este cierre documental mostró `chore/reproducible-npm-lock` en `7703d2732a7ed665a6f9ad4a7e231e31cef20cfa`, `main` intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`, y PR #1 abierto, Draft, sin merge y mergeable. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


## Hito 088 — edición segura de los datos básicos de homenajes publicados (21/12/2026)

- Se retoma desde HEAD documental `7272cd2b29e1121cadbe2fc124481371f034bc83` en `chore/reproducible-npm-lock`. Se leen Prompt Maestro V6 y ambos Historiales Maestros completos y se verifican HEAD, `main`, PR #1 y CI. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- Se detecta que el formulario de identidad/ubicación del asistente seguía enviando PATCH al endpoint de borradores aun después de publicar. El endpoint rechazaba correctamente los registros publicados, pero el titular quedaba sin un recorrido para corregir nombre, fechas, epígrafe, cementerio y coordenadas después de la publicación.
- Se agrega `PATCH /api/memorials/[id]/details`. El handler exige sesión SSR, deriva el titular de Auth, valida UUID y JSON acotado, exige memorial propio publicado (no borrador y con published_at), orden propia, evidencia de pago aprobada y coincidencia de catálogo/importe. Solo actualiza los campos básicos permitidos. No acepta ni modifica slug QR, categoría, user_id, order_id, visibilidad ni consentimientos.
- Se incorpora `publishedMemorialDetailsSchema`, con límites de texto, fechas cronológicamente coherentes y coordenadas GPS completas dentro de rango. El formulario reutilizado detecta el estado publicado, conserva el slug QR como solo lectura, impide cambiar la categoría y dirige el guardado al nuevo endpoint. El borrador mantiene su ruta y contrato anteriores.
- El formulario informa que los cambios se reflejan según los permisos de publicación existentes. No amplía el consentimiento ni expone campos ocultos: los flags actuales de publicación siguen gobernando la vista pública. La revisión de estado del PWA ya calcula fingerprint del contenido; por eso una copia local se invalidará al reconectar si el titular cambió datos visibles.
- Se agrega `tests/published-memorial-edit.test.ts` a `test:preview`, cubriendo schema, validación cronológica/GPS, contrato de sesión/titularidad/pago/publicación, campos no modificables e integración de UI. Se actualizan las matrices de seguridad con la ruta nueva. Son contratos automatizados; no equivalen a E2E de navegador ni a validación de Supabase remoto.
- No se añade migración ni dependencia. No se ejecutan escrituras remotas Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy ni se inician/reintentan workflows manuales.


### Hito 088 — ajuste de contrato de prueba

- Se afinó la prueba de campos inmutables para inspeccionar el esquema estricto de edición y verificar que no acepta `slug` ni `category`; el handler también debe persistir exclusivamente el payload validado. La respuesta SELECT del handler incluye el slug para devolver identidad al cliente, por lo que la aserción anterior no debía confundir la proyección de lectura con los campos de escritura.
- La primera CI automática del commit funcional sigue su curso; la corrección se publica como commit adicional y se validará con sus propios workflows automáticos, sin reintentos manuales.


### Hito 088 — actualización de regresión del asistente

- La CI del commit inicial confirmó que TypeScript estricto pasó y que los tests nuevos de edición publicada pasaron; una regresión histórica de `tests/memorial-wizard.test.ts` aún esperaba el SELECT anterior del asistente. El SELECT ahora incluye `is_preview_draft` para distinguir de forma segura el estado publicado, por lo que se actualizó la expectativa del test sin cambiar el comportamiento de los borradores.
- Se deja que la CI automática del commit siguiente valide el conjunto completo; no se ejecutan workflows manuales ni reintentos.


### Hito 088 — cierre de compatibilidad del test de estado publicado

- La segunda CI automática señaló una segunda expectativa histórica en `tests/memorial-wizard.test.ts`: el test debía comprobar también `!is_preview_draft` al derivar el estado publicado. Se actualizó la expectativa para exigir explícitamente la condición más estricta. Los nuevos tests del Hito 088 habían pasado en esa ejecución; la suite completa se volverá a validar en la CI automática del commit siguiente.


### Hito 088 — cierre de CI automática (21/12/2026)

- Commit funcional/correctivo validado: `1c66667cd2326abb5c47792ced2290e3b9b33e8d`. Los ocho workflows automáticos asociados finalizaron `completed/success`, con jobs completos y sin pasos fallidos:
  - `50928659966` — Prepare reproducible npm lockfile.
  - `50928660005` — Reproducible npm and Dockerfile contract.
  - `50928670172` — Anonymous preview, commercial landing and partner portal checks.
  - `50928670147` — Render queue, supervisor and PostgreSQL integration tests.
  - `50928670151` — Migration-chain (migraciones 001–042 y 044–049; 043 excluida según contrato).
  - `50928670099` — Private memorial audio validation helpers.
  - `50928670045` — Read-only memorial video inventory tests.
  - `50928670136` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó 274 pruebas: 274 aprobadas, 0 fallidas y 0 omitidas. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al Hito 088.
- El workflow PostgreSQL/cola ejecutó pruebas sobre infraestructura desechable de CI. La cadena de migraciones también se verificó en PostgreSQL desechable; no se aplicaron migraciones remotas. El contrato Docker fue estático y no ejecutó contenedores.
- Las primeras CI intermedias señalaron expectativas estáticas históricas que debían reflejar el nuevo SELECT del estado publicado; se actualizaron las pruebas y la suite final quedó verde. No se iniciaron ni reintentaron workflows manualmente.
- Estado final verificado: rama `chore/reproducible-npm-lock` en `1c66667cd2326abb5c47792ced2290e3b9b33e8d`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin merge y mergeable. Compare: 853 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin deploy, merge, migraciones remotas ni escrituras remotas Supabase/Storage. Render y AutoDeploy sin cambios. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.



## Hito 089 — edición de biografía en homenajes publicados (21/12/2026)

- **Discontinuidad corregida:** el asistente de una orden paga seguía mostrando el editor IA de biografía para homenajes ya publicados, pero el endpoint `/api/memorials/[id]/biography-ai` acepta exclusivamente borradores privados. El titular podía corregir los datos básicos desde Hito 088, pero no guardar una actualización de la historia desde el mismo espacio.
- **Contrato de datos:** `publishedMemorialDetailsSchema` incorpora `biography` nullable, con máximo de 6.000 caracteres y mínimo de 30 cuando no está vacía. La ruta existente `PATCH /api/memorials/[id]/details` vuelve a verificar sesión, titularidad, estado publicado no-borrador, pago aprobado y coincidencia del plan/importe. Obtiene los campos de biografía actuales y utiliza `buildMemorialBiographyUpdate` para actualizar la versión mejorada si existe o el texto fuente en caso contrario; al vaciarla, limpia ambas variantes para que el perfil público no recupere el texto anterior por fallback.
- **Integridad y privacidad:** no se agrega una ruta nueva ni una migración. El endpoint mantiene la allowlist de datos editables y no acepta cambios de slug/QR, categoría, titular, orden, estado de publicación ni consentimientos. No se generan textos con IA durante la edición publicada ni se envían datos a proveedores externos.
- **Interfaz:** `MemorialWizardForm` muestra una sección mobile-first «Actualizar la biografía» únicamente cuando el memorial ya está publicado. Precarga la versión visible (`biography_ai_enhanced` o `biography_raw`) y envía la biografía junto con los datos básicos al PATCH existente. En el recorrido publicado se oculta el generador IA; los borradores conservan intacto el editor IA y su consentimiento explícito. El enlace QR continúa de solo lectura.
- **Pruebas:** se amplía `tests/published-memorial-edit.test.ts` para cubrir validación de biografía, rechazo de texto no vacío demasiado corto, limpieza nullable, autorización existente, actualización mediante el helper y la integración de la interfaz. El test ya forma parte de `npm run test:preview`.
- **CI automática del commit funcional `8559e6793939a644406dd618920aeb7693436b38`:** los ocho workflows terminaron `completed/success`, con todos sus jobs sin pasos fallidos:
  - `50930703885` — Prepare reproducible npm lockfile (push).
  - `50930703941` — Reproducible npm and Dockerfile contract (push).
  - `50930715977` — Anonymous preview, commercial landing and partner portal checks.
  - `50930715930` — Render queue, supervisor and PostgreSQL integration tests.
  - `50930716166` — Migration-chain 001–042 + 044–049 (043 excluida).
  - `50930716168` — Private memorial audio validation helpers.
  - `50930715970` — Read-only memorial video inventory tests.
  - `50930716187` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó **274 pruebas: 274 aprobadas, 0 fallidas y 0 omitidas**. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al hito. Las pruebas PostgreSQL y de migraciones usaron bases desechables de CI; el contrato Docker fue estático y no ejecutó contenedores. Esto no equivale a E2E de navegador ni a validar Supabase/Storage remoto.
- No se añadieron dependencias ni migraciones. No se hicieron escrituras ni migraciones remotas Supabase/Storage, no se desplegó, no se mergeó PR #1, no se modificó Render/AutoDeploy ni se iniciaron/reintentaron workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- Estado de Git tras el commit funcional: rama `chore/reproducible-npm-lock` en `8559e6793939a644406dd618920aeb7693436b38`; `main` en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft, sin merge y mergeable. Compare: 855 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.




## Hito 090 — consulta segura de la galería del titular después de publicar (21/12/2026)

- Se retoma desde HEAD documental `87d81b5aef29e01b998dfbf6196a001a62f7af8e` en `chore/reproducible-npm-lock`. Se consultan Prompt Maestro V6 e Historiales Maestros, se verifican HEAD, `main`, PR #1 y CI existente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- **Discontinuidad corregida:** el asistente del titular conserva la sección de galería después de publicar, pero `GET /api/memorials/[id]/photos` reutilizaba un guard que solo acepta borradores privados. La galería aparecía en pantalla y respondía 404 aunque el titular autenticado y propietario del homenaje intentara consultar sus fotos.
- El contexto de titularidad ahora distingue expresamente borrador privado y homenaje publicado. El GET permite ambas situaciones únicamente para el titular autenticado, con orden propia, pago aprobado y plan/importe coincidentes. Devuelve metadatos mínimos y signed URLs de 15 minutos de los originales del bucket privado, con `private, no-store` y `Vary: Cookie`. No devuelve rutas de Storage.
- POST, PATCH y DELETE conservan el guard por defecto de borrador privado: no se habilitan cargas, reemplazos, ordenamientos ni retiros mientras el perfil esté publicado. No se altera la copia pública, el consentimiento ni el estado de publicación.
- `PaidMemorialPhotoGallery` recibe el estado publicado desde el servidor y también lo confirma con la respuesta GET. En modo publicado muestra las fotos y permite descargar los originales privados; oculta restauración IA, agregar, reemplazar, ordenar y eliminar. Informa que para cambiar la selección el titular debe retirar la publicación, editar la galería y confirmar nuevamente los consentimientos/fotos en el paso Publicación.
- Se agrega una regresión a `tests/paid-photo-validation.test.ts`, ya incluido en `test:preview`, para verificar GET de lectura publicada, rechazo de mutaciones fuera de borrador, signed URLs privadas, modo de solo lectura y paso del estado publicado desde la página del asistente.
- No se añade migración, dependencia, endpoint nuevo ni cambio de Storage. No se ejecutan escrituras ni migraciones remotas Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy ni se inician/reintentan workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- La validación de CI automática del commit funcional/documental queda sujeta a los workflows que se disparen por el push; no se anticipa un resultado hasta consultarlos.


### Hito 090 — cierre de CI automática (21/12/2026)

- Commit funcional/documental validado: `22b4103163208f3fd596e067d7a0188d4bd64fb9`. Los ocho workflows automáticos asociados finalizaron `completed/success`; se consultaron sus jobs y pasos:
  - `50933342746` — Prepare reproducible npm lockfile (push).
  - `50933342748` — Reproducible npm and Dockerfile contract (push).
  - `50933351300` — Anonymous preview, commercial landing and partner portal checks.
  - `50933351333` — Render queue, supervisor and PostgreSQL integration tests.
  - `50933351298` — Migration-chain 001–042 + 044–049 (043 excluida).
  - `50933351306` — Private memorial audio validation helpers.
  - `50933351296` — Read-only memorial video inventory tests.
  - `50933351321` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó **275 pruebas: 275 aprobadas, 0 fallidas y 0 omitidas**. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al cambio.
- El workflow de PostgreSQL/cola ejecutó integración sobre infraestructura desechable; la cadena de migraciones se aplicó y verificó en PostgreSQL desechable, no en Supabase remoto. El contrato Docker fue estático y no ejecutó contenedores. Los tests de fuente/UI no equivalen a E2E de navegador ni a una prueba de signed URLs contra Storage remoto.
- Estado final: rama `chore/reproducible-npm-lock` en `22b4103163208f3fd596e067d7a0188d4bd64fb9`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft, sin merge y mergeable. Compare: 857 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin deploy, merge, migraciones remotas ni escrituras remotas Supabase/Storage. Render y AutoDeploy sin cambios. No se iniciaron ni reintentaron workflows manualmente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.

## Hito 091 — administración de video publicado desde el espacio del titular

- Se cierra la discontinuidad del panel de video en el asistente de una orden paga: después de publicar, el panel seguía ofreciendo controles de configuración/carga de pistas y generación que las APIs de render/audio rechazan para un homenaje publicado. El estado del video se podía consultar, pero no se ofrecía la reproducción privada desde el espacio del titular.
- El panel ahora recibe el estado de publicación y el slug verificado del homenaje. En publicaciones oculta las opciones de voz/música, la gestión de pistas privadas y el botón de generar/reintentar render; también evita consultas de pistas de audio y protege las funciones de carga/retiro ante llamadas accidentales.
- El estado de la cola y la reconciliación Realtime se mantienen visibles. Cuando el trabajo está completado, el titular dispone del reproductor MP4 privado ya existente, que solicita una URL firmada temporal al endpoint por slug. Se conserva la comprobación de sesión, titularidad, pago y plan; la URL continúa fuera de SSR, caché PWA y almacenamiento persistente. El reintento de la subida privada a YouTube se mantiene como acción de recuperación de entrega, no como edición del contenido.
- Se agrega una prueba de contrato para el modo publicado, el paso de identidad/estado desde la página del dashboard, el ocultamiento de mutaciones de audio/render y la reproducción privada.
- Alcance sin migraciones ni dependencias nuevas. No se aplican cambios remotos Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy y no se inicia ni reintenta CI manualmente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- La validación CI automática de este commit queda pendiente de consulta; no se anticipan resultados.

### Hito 091 — corrección de compatibilidad del editor de borradores

- La primera CI automática del Hito 091 señaló que RenderMemorialPanel también se monta desde EditMemorialForm, además de la página de la orden paga. Al incorporar el slug como dato necesario para el reproductor privado, esa llamada secundaria quedó sin la propiedad y TypeScript estricto la rechazó.
- Se corrige la llamada del editor privado para pasar memorial.slug; se amplía la prueba de contrato para cubrir ambos puntos de montaje (editor de borrador y asistente de orden). No cambia el acceso: los borradores mantienen published=false por defecto y el endpoint de reproducción sigue exigiendo homenaje publicado y titular autenticado.
- Los workflows automáticos iniciales 50939561646 (Render audio mix tests) y 50939561661 (Private memorial audio validation helpers) fallaron únicamente en el paso TypeScript por esta propiedad faltante; sus pruebas posteriores quedaron omitidas por el fallo temprano. Se deja que el nuevo commit active la validación automática completa, sin iniciar ni reintentar workflows manuales.

### Hito 091 — alineación de privacidad y cierre de CI (21/12/2026)

- Se alinea el enlace firmado del MP4 privado con el Blueprint V6.1: TTL de **60 segundos**, en lugar de 15 minutos. La URL solo se solicita por acción del titular, permanece en memoria del componente, se renueva a demanda y se entrega con `private, no-store` y `Vary: Cookie`; no se persiste en SSR, caché PWA, localStorage ni Service Worker.
- Se reemplaza la prueba que exigía un enlace más largo que el render (incompatible con el TTL de seguridad especificado) por una regresión que exige 60 segundos y renovación manual. Se conserva la verificación de titularidad, pago, plan, publicación y path exacto del job.
- Se actualiza el contrato de UI de audio para reflejar el comportamiento implementado: sin catálogo si el latch está cerrado o el homenaje está publicado; sin upload ni retiro en modo publicado. El editor secundario recibe el slug y el panel permanece de solo lectura después de publicar.
- La CI automática del commit previo había fallado únicamente en `Private memorial audio validation helpers`, en la aserción de UI obsoleta; TypeScript, contratos de audio API/handler, pruebas de validación y los otros workflows asociados habían pasado. Se actualizan ambos contratos y se espera la nueva CI automática.
- No se agregan dependencias ni migraciones. No se aplican migraciones ni se realizan escrituras remotas Supabase/Storage, no se crean buckets ni se cargan archivos, no se activan release latches, no se despliega ni se mergea PR #1. Render AutoDeploy permanece OFF. El Prompt Maestro de Mejoras Futuras no se lee, ejecuta ni modifica.
- Validación pendiente de la CI automática del nuevo commit; no se declara verde antes de consultar workflows, jobs y pasos.

### Hito 091 — corrección final de contrato de TTL (21/12/2026)

- La revisión de la nueva suite detectó que una segunda aserción histórica todavía exigía `15 * 60`, aunque el helper y la prueba de renovación ya se habían alineado a 60 segundos. Se actualiza esa expectativa restante a 60 segundos para que todas las regresiones coincidan con Blueprint V6.1.
- No cambia código de acceso ni se amplía la duración del enlace. La corrección es exclusivamente de contrato automatizado y documentación append-only; CI automática pendiente.

### Hito 091 — cierre de CI automática (21/12/2026)

- Commit funcional y contractual validado: `ae8677352a6527333f45e6e49bfee7bbfb607544`. Los ocho workflows automáticos asociados finalizaron `completed/success` y se consultaron jobs/pasos:
  - `50940504026` — Prepare reproducible npm lockfile (push).
  - `50940504080` — Reproducible npm and Dockerfile contract (push).
  - `50940511557` — InMemori migrations 001–042 + 044–049, excluyendo 043 (PostgreSQL desechable).
  - `50940511621` — Render queue, supervisor and PostgreSQL integration tests.
  - `50940511669` — Private memorial audio validation helpers; TypeScript, validación, API, handler inyectado y contratos UI todos SUCCESS.
  - `50940511709` — Read-only memorial video inventory tests.
  - `50940511563` — Docker runtime contract checks, sin ejecución de contenedores.
  - `50940512350` — Anonymous preview, commercial landing and partner portal checks; TypeScript, suite de aplicación y ESLint SUCCESS.
- La CI confirmó el TTL de 60 segundos y las aserciones corregidas para el catálogo de audio. Las pruebas PostgreSQL se ejecutaron en contenedores/base desechables; no equivalen a migraciones ni Storage remoto. No hubo E2E con proveedor Storage real.
- Estado Git: `chore/reproducible-npm-lock` en `ae8677352a6527333f45e6e49bfee7bbfb607544`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 sigue abierto, Draft y sin merge.
- Hallazgo de configuración: la API de ramas reporta `main.protected=false` y la colección de rulesets del repositorio está vacía. No se modificó `main`; la integración GitHub disponible no permite administrar branch protection. Requiere corrección desde Settings de GitHub antes de considerar cumplida la protección exigida.
- Sin despliegues, merge, migraciones ni escrituras remotas Supabase/Storage, creación de buckets, cargas de archivos, activación de release latches ni cambios Render. Render AutoDeploy permanece OFF. El Prompt Maestro de Mejoras Futuras no fue ejecutado ni modificado.


## Hito 092 — administración global de planes y precios (22/12/2026)

- Se incorpora al Centro de Administración una sección real «Planes y precios», disponible únicamente para cuentas Administrador con alcance global concedido por la base de datos. No se introduce un tercer tipo de cuenta ni se concede acceso por metadatos del cliente.
- La sección consulta el catálogo vigente y permite modificar el precio entero en ARS de cada plan. La interfaz informa y confirma que el cambio se aplica a nuevas órdenes; no recalcula importes ni comisiones de órdenes existentes.
- La API valida el cuerpo con Zod, limita el tamaño de la solicitud y vuelve a comprobar el alcance global en cada operación. La mutación se delega a la RPC transaccional `admin_update_plan_price`, que verifica de nuevo el permiso activo, bloquea la fila del plan, valida el importe y registra en `admin_audit_events` el identificador/slug, precio anterior, precio nuevo y alcance futuro del cambio. La RPC no se ejecuta por anon ni authenticated.
- Se añade la migración versionada `055_admin_plan_price_management.sql`; queda pendiente de revisión y nunca se aplica a Supabase remoto en este hito. Se agrega una regresión contractual al conjunto `test:preview`.
- No se habilita edición de características, cantidades, planes ni integración de pagos. No se agregan dependencias. No hay escrituras ni migraciones remotas Supabase/Storage, despliegues, merge, cambios Render ni activación de AutoDeploy. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 092 — cierre de CI automática (22/12/2026)

- Commit final validado: `bbb2e6f8188a5e0b70e5dfce5c000166ed6fca9f`. Los ocho workflows distintos finalizaron `completed/success`:
  - `50942691654` — Prepare reproducible npm lockfile.
  - `50942691702` — Reproducible npm and Dockerfile contract.
  - `50942708678` — InMemori migrations 001–042 + 044 + 055; la migración 055 se aplicó en PostgreSQL desechable y se verificaron existencia y permisos server-only de la RPC.
  - `50942708765` — Render queue, supervisor and PostgreSQL integration tests.
  - `50942708692` — Private memorial audio validation helpers.
  - `50942708801` — Anonymous preview, commercial landing and partner portal checks: **278 pruebas aprobadas, 0 fallidas**, TypeScript estricto y ESLint SUCCESS.
  - `50942708796` — Docker runtime contract checks, sin construir ni ejecutar contenedores.
  - `50942708685` — Read-only memorial video inventory tests.
- El workflow de migraciones se disparó también como ejecución duplicada por los eventos de la rama/PR: `50942691697` terminó igualmente `completed/success`; no se reintentó manualmente.
- La primera ejecución del contrato Docker había señalado que la nueva API faltaba en la matriz de seguridad (47 filas frente a 48 handlers). Se incorporó la ruta `/api/admin/plans` y se extendió la prueba de autorización; el contrato Docker posterior terminó SUCCESS.
- La primera ejecución de la comprobación SQL de 055 falló por el delimitador dollar-quoted truncado en el bloque de shell. Se corrigió a delimitador explícito `$plancheck$`; la nueva ejecución aplicó la migración y validó permisos correctamente.
- Estado Git final de este hito: `chore/reproducible-npm-lock` en `bbb2e6f8188a5e0b70e5dfce5c000166ed6fca9f`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- No se desplegó, no se fusionó PR, no se ejecutaron migraciones ni escrituras remotas Supabase/Storage, no se crearon buckets ni se cargaron archivos. Render/AutoDeploy permanecen sin cambios. El Prompt Maestro de Mejoras Futuras no fue leído, ejecutado ni modificado.


## Hito 093 — galería pública ampliable con visor accesible (22/12/2026)

- **Requisito Blueprint retomado:** la experiencia pública del memorial contempla galería fotográfica con Lightbox. La página pública ya mostraba la selección de fotos autorizadas en una grilla, pero no permitía ampliarlas ni recorrerlas sin salir del perfil.
- Se incorpora `PublicMemorialGallery`, conectada a `/m/[slug]`, que conserva la grilla de fotografías autorizadas y abre un visor modal sobre la misma página. Incluye navegación anterior/siguiente circular, contador visible, cierre por botón, clic en el fondo y tecla Escape, además de flechas izquierda/derecha.
- **Accesibilidad y responsive:** el visor expone `role=dialog`, `aria-modal`, nombres accesibles para sus controles, estado anunciado con `aria-live`, foco inicial en cerrar y controles táctiles de al menos 44 px. La imagen se adapta al alto disponible en móvil y escritorio.
- El componente recibe exclusivamente las URLs públicas ya derivadas de los paths presentes en la vista autorizada del memorial; no agrega consultas, endpoints, permisos, copias de Storage ni cambios de privacidad. La galería permanece vacía si el perfil no tiene fotografías autorizadas.
- Se agrega `tests/public-memorial-gallery.test.ts` a `test:preview`, verificando el montaje desde la página pública, el diálogo accesible, controles, teclado, contador y navegación.
- **CI pendiente** al registrar esta entrada; no se declara validado hasta comprobar los workflows del commit.
- Sin dependencias ni migraciones nuevas, sin escrituras/migraciones remotas Supabase/Storage, sin despliegue, merge, cambios Render/AutoDeploy ni ejecución/modificación del Prompt Maestro de Mejoras Futuras.


### Hito 093 — cierre de CI automática (22/12/2026)

- Commit funcional validado: `a5a5d045d7a7506536eeaebca369378b884ddfb9`. **11 ejecuciones automáticas** asociadas finalizaron `completed/success`:
  - `50944309833` — Prepare reproducible npm lockfile.
  - `50944309733` — Reproducible npm and Dockerfile contract.
  - `50944315539` — Anonymous preview, commercial landing and partner portal checks.
  - `50944315502` — Render queue, supervisor and PostgreSQL integration tests.
  - `50944315451` — Migrations 001–042 + 044 + 055, con 043 excluida.
  - `50944315430` y `50944309908` — Private memorial audio validation helpers (ejecuciones asociadas a eventos distintos).
  - `50944315459` — Docker runtime contract checks, sin ejecución de contenedores.
  - `50944315750` — Read-only memorial video inventory tests.
  - `50944309834` — Render audio mix tests.
  - `50944309721` — Private memorial audio SQL contract.
- El workflow principal de aplicación ejecutó **279 pruebas: 279 aprobadas, 0 fallidas**; TypeScript estricto y ESLint terminaron SUCCESS.
- PostgreSQL desechable aplicó las migraciones incluidas en la cadena y ejecutó **25 pruebas** de integración B2B, YouTube retry, condolencias públicas idempotentes, mutaciones atómicas de cápsulas y leases de recuperación de borradores. No se ejecutaron migraciones remotas.
- La CI del commit documental `c89e592b463cce8d7039d8867fbfc35922d61516` también terminó con sus ocho workflows `completed/success`: `50944378322`, `50944378204`, `50944378247`, `50944378361`, `50944378245`, `50944378184`, `50944371627` y `50944372429`.
- La suite de aplicación del commit funcional confirmó el nuevo test de galería dentro de las 279 pruebas. No se ejecutó E2E de navegador ni se verificó una sesión real de visitante; la validación es automatizada de aplicación/contrato.
- Estado final Git al registrar este cierre: rama `chore/reproducible-npm-lock` en `c89e592b463cce8d7039d8867fbfc35922d61516`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- Sin despliegue, merge, cambios en `main`, escrituras/migraciones remotas Supabase/Storage, cambios Render/AutoDeploy ni activación de release latches. El Prompt Maestro de Mejoras Futuras no fue leído, ejecutado ni modificado.


## Hito 094 — propósito explícito y estado vital en nuevos borradores (21/12/2026)

- Se inicia el corte vertical de la ampliación aprobada del Blueprint: InMemori debe admitir historias de personas y mascotas vivas, celebraciones, álbumes y legados, además de homenajes. La creación ya no presenta la muerte como requisito implícito.
- El formulario de creación incorpora selección explícita de propósito (homenaje, historia personal, perfil de mascota, álbum familiar, celebración o legado) y estado vital (vivo/a, fallecido/a o no especificado). La API valida ambos campos y los persiste al crear el borrador. No se infiere el estado desde las fechas ni se modifica mediante IA.
- La migración aditiva 056_story_purpose_and_life_status.sql agrega columnas con valores predeterminados compatibles con los registros existentes, restricciones CHECK e índice por titular/propósito/estado. Los nuevos borradores continúan privados (is_public=false, is_preview_draft=true); crear una historia no publica ni cambia permisos.
- La consulta del espacio del titular incorpora los dos atributos y se agrega una regresión de contrato para creación explícita y conservación del borrador privado.
- Alcance de este corte: la clasificación queda persistida al crear el borrador. La edición posterior de esos dos atributos y la adaptación de la vista pública /m/[slug] para presentar cada propósito con semántica adecuada quedan como continuación funcional; no se afirma completado el ciclo público de historias vivas.
- La migración 056 queda versionada, no aplicada a Supabase remoto. Sin escrituras remotas, Storage, despliegues, cambios Render/AutoDeploy ni merge. main permanece intacta; PR #1 sigue Draft. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- CI automática del commit funcional pendiente de cierre; no se anticipan resultados.


### Hito 094 — cierre de CI automática (21/12/2026)

- Commit funcional `8faa1033c1fe259cf8fc92144c62c4bbcb1fa717`: suite de aplicación **280/280 aprobadas, 0 fallidas**, TypeScript estricto y ESLint SUCCESS (3 advertencias preexistentes de imágenes, sin errores).
- La migración 056 se aplicó en PostgreSQL desechable en ambas ejecuciones del workflow de migraciones (`50945475197` y `50945482603`) y la comprobación verificó columnas `story_purpose` / `life_status` y sus restricciones CHECK. No se aplicó en Supabase remoto.
- Las nueve ejecuciones automáticas del commit final `e25ccd8c3770d55dafef900156a24ecc88574ee2` finalizaron `completed/success`: `50945475197`, `50945475263`, `50945475196`, `50945482633`, `50945482620`, `50945482618`, `50945482603`, `50945482587` y `50945482575`. Se incluyen eventos push y pull_request; las dos ejecuciones de migraciones son duplicadas por eventos y ambas pasaron.
- El workflow de migraciones incorpora desde este hito la aplicación y aserción de 056 en PostgreSQL desechable; migration 043 continúa excluida. El workflow Docker sigue siendo contractual/estático y no ejecuta contenedores.
- La validación cubre la persistencia del propósito/estado en el borrador privado. No cubre todavía edición de esos campos, proyección pública por propósito ni experiencia pública completa de perfiles vivos; quedan expresamente como continuación del recorrido.
- Estado Git al cierre documental: rama `chore/reproducible-npm-lock` en `e25ccd8c3770d55dafef900156a24ecc88574ee2`; `main` sin cambios en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge. Sin deploy ni escrituras remotas. El Prompt Maestro de Mejoras Futuras no se ejecutó ni modificó.


## Hito 095 — edición de historias y proyección pública por propósito (22/12/2026)

- Se completa el tramo de edición para borradores gratuitos privados: el editor carga y permite modificar story_purpose y life_status; la API valida ambos valores y actualiza exclusivamente registros del titular que continúan con is_preview_draft=true e is_public=false. El selector conserva los seis propósitos y tres estados vitales.
- La identidad de reintento idempotente de creación incorpora también propósito y estado vital. Un mismo slug con clasificación diferente ya no se confunde con una repetición idéntica; no se sobrescribe un borrador previo.
- La migración 057_public_story_purpose_projection.sql agrega el propósito explícito a las vistas pública interna y SECURITY INVOKER, solo para perfiles ya publicados y no revocados. La página /m/[slug] adapta etiqueta, metadata y apartados según el propósito; los datos del lugar de descanso y el libro de condolencias se reservan para homenajes, y las cápsulas se presentan en historias de legado.
- Privacidad por diseño: life_status no se incorpora a la proyección pública ni al HTML público. Permanece en la consulta autenticada del titular. La comprobación PostgreSQL falla si aparece en public.public_memorial_profiles. No se habilita publicación automática ni se cambian consentimientos o visibilidad.
- Se amplían las regresiones de edición e idempotencia y se agrega comprobación de migración 057 en el workflow PostgreSQL desechable. El flujo de publicación sigue usando los controles y consentimientos existentes; esta entrega solo añade el propósito público explícitamente seleccionado.
- No se aplicó ninguna migración a Supabase remoto, ni se hicieron escrituras remotas, cambios Storage, despliegues o cambios Render/AutoDeploy. main no se modifica; PR #1 permanece Draft y sin merge. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Commit funcional de cierre: 0351efd8b358e547c5ce2c1dbc95c3c42663345a. La primera ejecución encontró dos fixtures de edición que aún no incluían los nuevos campos; se corrigieron y el comparador de idempotencia quedó reforzado antes del cierre CI.

### Hito 095 — cierre de CI automática

- Las ocho ejecuciones del commit funcional 0351efd8b358e547c5ce2c1dbc95c3c42663345a terminaron completed/success: 50949358805 (aplicación), 50949358822 (Render/PostgreSQL), 50949358836 (inventario de video), 50949358847 (contrato Docker), 50949358878 (cadena PostgreSQL y migraciones), 50949358881 (audio), 50949347631 (lockfile) y 50949347629 (npm/Docker contract).
- Suite de aplicación: 282 pruebas aprobadas, 0 fallidas. TypeScript estricto y ESLint terminaron SUCCESS.
- La migración 057 se aplicó en PostgreSQL desechable; se verificó que la vista pública expone story_purpose y no expone life_status. No se conectó ni escribió en Supabase remoto.
- Estado Git al registrar el cierre funcional: rama chore/reproducible-npm-lock en 0351efd8b358e547c5ce2c1dbc95c3c42663345a; main permanece en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 abierto, Draft y sin merge.


## Hito 096 — consentimiento independiente y revocable del estado vital (22/12/2026)

- Se incorpora una autorización separada del consentimiento general de publicación para exponer `life_status` (`alive` / `deceased`). El valor `not_specified` no se publica.
- La migración aditiva 058 agrega a `memorial_publications` un indicador desactivado por defecto, versión y fecha de consentimiento. La vista pública solo proyecta el estado vital cuando existe consentimiento específico vigente `inmemori-life-status-v1`; sin ese permiso el campo se devuelve como NULL.
- Se agregan RPCs SECURITY DEFINER limitadas a service_role. La activación bloquea la fila de la historia y exige titularidad, publicación activa y estado vital publicable. La revocación bloquea la fila, registra evento de auditoría y desactiva la proyección de forma transaccional.
- Se agrega API autenticada y acotada al titular para consultar, conceder y revocar el permiso. La UI del titular presenta el control independiente en historias ya publicadas y requiere confirmación antes de conceder o revocar. La página pública solo muestra la etiqueta de estado cuando la vista la autoriza.
- La migración 058 se incorpora al workflow de PostgreSQL desechable, con aserciones de columnas, proyección y privilegios de RPC. Se añade suite contractual de API, UI y vista pública.
- Alcance pendiente de validar por CI: compilación TypeScript/Next, tests de aplicación y aplicación secuencial de migración 058 en PostgreSQL desechable. No se considera cerrado hasta revisar todas las ejecuciones automáticas.
- No se aplicó migración a Supabase remoto, no hubo escrituras remotas ni cambios en Storage, Render o AutoDeploy. No se desplegó producción ni demo. `main` permanece intacta; PR #1 continúa Draft y sin merge. El Prompt Maestro de Mejoras Futuras no fue consultado, ejecutado ni modificado.
- Commit funcional inicial del Hito 096: `6daa77c81a473feab2de254ff2a34f5a53f8e77a`.


### Hito 096 — cierre de validación CI (22/12/2026)

- Suite de aplicación: **282/282 aprobadas, 0 fallidas**; TypeScript estricto y ESLint SUCCESS en workflow `50952892681`.
- Migración 058 aplicada secuencialmente en PostgreSQL desechable; las aserciones de proyección pública y privilegios service_role finalizaron SUCCESS en workflow `50952892692`. La vista solo entrega `life_status` cuando el consentimiento separado está activo y versionado.
- También finalizaron SUCCESS los workflows: `50952892617` (validación de audio), `50952892645` (Render queue/PostgreSQL), `50952892720` (inventario de video), `50952886179` (contrato npm/Docker), `50952886282` (lockfile reproducible), `50953062487` (contrato estático Docker) y `50953062439` (inventario de video sobre commit documental).
- Se corrigieron dos regresiones de contrato durante la validación: inclusión de la nueva ruta en ambas matrices de seguridad API y expectativa pública actualizada para permitir el estado vital únicamente con consentimiento separado. Las ejecuciones finales correspondientes terminaron SUCCESS.
- HEAD funcional/documental de cierre: `28afdc5039fbd56300803b6b9777271a02638675` en `chore/reproducible-npm-lock`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 continúa abierto, Draft y sin merge.
- La migración 058 queda versionada y probada solo en PostgreSQL desechable. No se aplicó a Supabase remoto; no hubo escrituras remotas, cambios de Storage, deploys ni cambios Render/AutoDeploy. El Prompt Maestro de Mejoras Futuras no fue consultado, ejecutado ni modificado.


## HITO 097 — rutas dinámicas compatibles con Next.js y continuidad del generador de placas
- Bajo un mismo directorio padre de App Router debe existir un solo nombre de segmento dinámico. El endpoint de placa del titular se aloja en `src/app/api/memorials/[id]/qr-plate/route.ts`, junto a los demás endpoints de memorial, evitando el conflicto entre `[id]` y `[memorialId]`.
- Al consolidar rutas dinámicas se preservan las comprobaciones de sesión, titularidad, orden pagada, elegibilidad del plan, almacenamiento privado y URLs firmadas de corta duración. Actualizar los contratos de ruta correspondientes y exigir CI automática antes de declarar el bloqueo resuelto.
- Un fallo de build debe corregirse en código antes de solicitar cualquier despliegue. La landing nueva no se considera disponible en demo/producción hasta verificar el deploy LIVE y abrir la URL pública.


## REQUISITO TRANSVERSAL — botón «Continuar» al cierre de cada etapa de construcción

- Al finalizar cada etapa/hito de construcción de InMemori, la respuesta de ChatGPT debe terminar con un botón/acción visible «Continuar» que permita al usuario iniciar la siguiente etapa de construcción.
- Este botón pertenece exclusivamente a la interacción de ChatGPT: **no forma parte de la interfaz, navegación ni funcionalidades del producto InMemori** y nunca debe incorporarse al sitio web.
- El botón debe aparecer al cierre de cada etapa, después del resumen de lo construido, las validaciones y las limitaciones pendientes. Su acción debe continuar el trabajo desde el estado real y el HEAD verificado, sin repetir etapas cerradas ni afirmar validaciones no realizadas.
- Si el entorno de respuesta no permite renderizar un botón interactivo, incluir una instrucción textual inequívoca «Continuar» como alternativa; no omitir el requisito.


## HITO 098 — aplicación de las directrices de interfaz del Centro de Administración

- Se materializa el patrón de interfaz panel-based/mobile-first: sidebar de navegación persistente en escritorio y navegación horizontal táctil en móvil, con panel central flexible y estado activo accesible.
- Se conservan fondo alabastro, pizarra y acento dorado, tipografía del sistema y operaciones administrativas existentes; no se incorporan capacidades simuladas ni permisos adicionales.
- La interfaz se implementa en src/components/admin/AdminConsole.tsx y se cubre mediante tests/admin-console.test.ts. CI del corte funcional 23a913a7b95e03c3d82c8dc0766fb60409a173ac: 283/283 pruebas, TypeScript y ESLint SUCCESS; contrato Docker estático SUCCESS.
- Esta entrega queda versionada en la rama aislada y no desplegada. No modifica main, no fusiona PR, no activa Render ni realiza migraciones/escrituras remotas Supabase/Storage.


## DIRECTIVA OPERATIVA — CONSTRUCCIÓN PARALELA EN GITHUB, SUPABASE Y RENDER

**Objetivo:** reducir el tiempo total de entrega de InMemori 1.0 mediante trabajo coordinado y paralelo sobre las tres plataformas que componen la solución: GitHub, Supabase y Render. Esta directiva prioriza construir y conectar funcionalidades reales en paralelo, evitando que una plataforma quede esperando innecesariamente a otra.

### Método de trabajo paralelo
1. **GitHub:** avanzar en paralelo en interfaz web, lógica de negocio, APIs, tipos, pruebas focalizadas, documentación, migraciones versionadas, workers, configuración reproducible y workflows existentes. Mantener todos los cambios de código versionados en la rama de trabajo autorizada.
2. **Supabase:** en paralelo, diseñar y preparar el esquema PostgreSQL, migraciones SQL, RLS, Auth, Storage, Realtime, RPC y contratos de datos necesarios para las funcionalidades que se construyen en GitHub. Conectar el código con los contratos existentes y detectar incompatibilidades de forma temprana. La preparación y versionado de migraciones no equivale a aplicarlas en el proyecto remoto.
3. **Render:** en paralelo, preparar y mantener la configuración reproducible de web, workers, cron/colas, variables documentadas, health checks, arranque y observabilidad que requiera la funcionalidad. Coordinar la compatibilidad de render.yaml, Dockerfiles y procesos con el código y los contratos de Supabase. La preparación en GitHub no equivale a modificar servicios remotos ni desplegar.
4. Dividir cada hito en frentes compatibles y avanzar simultáneamente cuando no exista dependencia técnica real. Definir primero los contratos compartidos (API, datos, variables y eventos) y luego integrar los frentes; no esperar a terminar toda una plataforma para comenzar la siguiente.
5. Entregar incrementos verticales integrados: interfaz + API + datos/migración + worker/infraestructura cuando correspondan. No declarar una funcionalidad completa si alguno de esos componentes requeridos sigue siendo solo una propuesta, mock o configuración sin conectar.

### Validaciones y auditorías proporcionales
- Limitar auditorías generales, revisiones repetidas y validaciones redundantes durante la construcción. No convertirlas en bloqueos para avanzar en interfaz y funcionalidad.
- Por cada incremento, realizar únicamente controles focalizados y suficientes para los archivos/contratos modificados; aprovechar la CI automática ya existente y sus resultados, sin iniciar manualmente workflows si está prohibido.
- Reservar auditorías integrales, revisiones exhaustivas y pruebas de aceptación de extremo a extremo para hitos de estabilización, cierre de versión o cuando exista un riesgo concreto que lo justifique.
- **No reducir ni omitir controles críticos** de autorización, RLS, privacidad, secretos, pagos, consentimiento, integridad de datos o prevención de exposición. Corregir cualquier fallo crítico antes de integrar o declarar terminado el recorrido afectado.
- Registrar con precisión qué se implementó, qué se validó y qué queda pendiente; no presentar una configuración preparada como servicio conectado, ni CI como prueba de operación real.

### Precedencia de permisos y límites de ejecución
Esta directiva organiza el trabajo en paralelo, pero **no concede por sí misma autorización para operaciones remotas** ni reemplaza restricciones más específicas vigentes. Se mantienen las siguientes salvaguardas hasta que el usuario las cambie explícitamente:
- GitHub: trabajar en la rama autorizada y no modificar main, fusionar PR ni crear recursos/repositorios adicionales sin autorización.
- Supabase: se permite preparar y versionar código, SQL, migraciones y contratos en GitHub; no aplicar migraciones, ejecutar escrituras remotas ni modificar datos, Auth, Storage o configuración remota sin autorización expresa.
- Render: se permite preparar y versionar código, Blueprint, Dockerfiles y configuración; no modificar servicios, variables/secretos, AutoDeploy ni desplegar sin autorización expresa.
- No crear recursos pagos ni incurrir en costos; no exponer ni versionar secretos.
- Si una operación remota necesaria está bloqueada por estas reglas, continuar en paralelo con todo el trabajo local/versionado que sí esté permitido y dejar claramente identificado el paso remoto pendiente, sin detener los demás frentes.

**Regla de prioridad:** maximizar el avance simultáneo y la integración temprana entre GitHub, Supabase y Render; minimizar la burocracia de auditoría, no la seguridad esencial ni el respeto de autorizaciones.


## HITO 099 — biblioteca personal de historias con búsqueda y filtros (22/12/2026)

- Se releen el Prompt Maestro V6 y los Historiales Maestros antes de seleccionar el siguiente corte. Se continúa el recorrido del espacio personal del usuario y se aplica la directiva de trabajo coordinado GitHub/Supabase/Render.
- GitHub: se incorpora `src/components/dashboard/StoryCollection.tsx`, componente cliente para la biblioteca personal. Añade búsqueda inmediata por nombre, propósito o slug; filtros por todas, borradores, publicadas y privadas; contador de resultados; estado vacío y acción para limpiar filtros. Cada tarjeta identifica el propósito de la historia (homenaje, historia personal, perfil de mascota, álbum familiar, celebración o legado), su categoría y estado de visibilidad.
- Se integra la biblioteca en `src/app/dashboard/page.tsx`: la navegación y la sección pasan de “Mis homenajes” a “Mis historias”, y se conserva el acceso a creación, vista previa privada, edición, perfil público y administración de historias.
- Se trasladan las tarjetas y controles asociados al componente de biblioteca sin cambiar los contratos existentes: gestión familiar, cápsulas del tiempo, condolencias y placas QR continúan condicionadas por publicación, orden pagada verificada y elegibilidad del plan. No se habilitan acciones nuevas de publicación ni se modifica la visibilidad de registros.
- `tests/dashboard-workspace.test.ts` amplía la cobertura contractual para navegación, búsqueda, filtros, propósitos y conservación de los controles existentes.
- Supabase: se reutilizan `story_purpose`, `life_status`, `is_preview_draft`, `is_public`, `published_at` y las consultas autenticadas ya existentes. Este corte no requiere columnas, RPC, políticas RLS ni migraciones nuevas; por ello no se prepara una migración redundante ni se realizan escrituras remotas.
- Render: se revisa `render.yaml`; el corte es una mejora del dashboard Next.js y no requiere alterar workers, health checks, variables, procesos ni infraestructura. No se modifica el servicio remoto, AutoDeploy ni se despliega.
- Commits de implementación: `8388cfdccfe0c79f6d597daac01d2effe725f697` (biblioteca), `f9940fd998fafc0f97699775c2be007e980a4ed9` (integración) y `211639ebf3f620230b39dc4c8fdb156c4a1ecc40` (prueba contractual). CI automática observada al registrar el hito: en cola/en curso; no se declara aprobada hasta consultar sus resultados finales.
- Restricciones respetadas: rama `chore/reproducible-npm-lock`; `main` sin cambios; PR #1 abierto, Draft y sin merge. Sin deploy, cambios Render/AutoDeploy, escrituras/migraciones remotas Supabase/Storage, secretos, recursos pagos ni ejecución manual de workflows. No se consulta, ejecuta ni modifica el Prompt Maestro de Mejoras Futuras.
- Estado de entrega: interfaz y comportamiento de búsqueda/filtro implementados en GitHub; validación automática pendiente; no desplegado ni visible todavía en demo/producción.


### Hito 099 — ajuste de compatibilidad TypeScript y CI en curso

- La CI automática sobre el primer corte del Hito 099 detectó un error TS2802: el target TypeScript del proyecto no admite iteración directa de `Set` en JSX. Se reemplazó el spread de ambos conjuntos de IDs por `Array.from(...)` al pasar las propiedades a `StoryCollection`; se añadió una aserción contractual para evitar la regresión.
- Corrección de implementación: `91c4b5da4bc40edd225730e0a94f2859c5b1fd12`. Prueba contractual: `f35eba9dffbb3b72e102ba4c7dc4e6a0301a68e6`.
- La ejecución que detectó TS2802 corresponde al commit anterior a la corrección; no debe usarse como resultado de validación del estado corregido. Las ejecuciones automáticas posteriores al último commit deben finalizar antes de declarar el hito validado. No se ejecutaron pruebas ni workflows manualmente.


### Hito 099 — adaptación de prueba de placa QR tras extraer las tarjetas

- La CI de aplicación confirmó que TypeScript estricto pasó después de reemplazar la iteración de `Set`; la suite encontró una prueba previa de placa QR que inspeccionaba exclusivamente el dashboard y asumía que `OwnerQrPlatePanel` seguía montado directamente allí.
- Se actualizó `tests/owner-qr-plate.test.ts` para verificar el montaje y la condición de pago dentro de `StoryCollection`, donde ahora residen las tarjetas. Se conserva la comprobación de titularidad, pago verificado y borrador no publicado; no se alteró la API ni el control de acceso.
- Commit correctivo: `48bf25b725fde942c32d6c244a8a3e04392ea4a8`. La validación del commit corregido queda pendiente de las ejecuciones automáticas; no se reintentó ningún workflow manualmente.


### Hito 099 — cierre de validación automática (22/12/2026)

- Las **ocho ejecuciones automáticas** del estado final `9c996ee27cf2af9021b5f6feb0b9e14ff27d8f74` finalizaron `completed/success`: `51083066738` (aplicación), `51083066778` (Render queue/supervisor/PostgreSQL), `51083066854` (cadena de migraciones en PostgreSQL desechable), `51083066903` (contrato Docker estático, sin ejecución de contenedores), `51083066819` (audio privado), `51083066895` (inventario MP4 read-only), `51083048774` (npm/Docker contract) y `51083048792` (lockfile reproducible).
- Suite de aplicación: **283/283 pruebas aprobadas, 0 fallidas**. TypeScript estricto SUCCESS. ESLint SUCCESS con **4 advertencias y 0 errores**; las advertencias corresponden a reglas/archivos preexistentes ajenos al componente nuevo.
- La cadena PostgreSQL desechable aplicó las migraciones versionadas y completó las aserciones de RLS, Storage, proyección pública y consentimiento; el workflow Render/PostgreSQL completó integración de cola, supervisor, concurrencia y geometría QR. Estas pruebas no se conectaron a Supabase remoto.
- El primer corte tuvo dos regresiones detectadas por CI y corregidas antes del cierre: iteración directa de `Set` incompatible con el target TypeScript, y una prueba QR que aún buscaba el panel en la página anterior en lugar de la nueva biblioteca. Los resultados fallidos intermedios no se contabilizan como validación final.
- Estado Git final: `chore/reproducible-npm-lock` en `9c996ee27cf2af9021b5f6feb0b9e14ff27d8f74`; `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- La biblioteca está implementada y validada en CI, pero no desplegada ni visible en la URL demo/producción. Sin cambios remotos Supabase/Storage, sin modificaciones Render/AutoDeploy, sin despliegue, sin merge y sin workflows manuales.


## AUTORIZACIÓN EXPRESA DEL USUARIO — OPERACIONES REALES EN SUPABASE Y RENDER (22/12/2026)

El usuario autoriza expresamente a realizar los cambios técnicos y operativos necesarios en los proyectos y servicios reales ya existentes de InMemori para entregar una versión 1.0 funcional y completa, incluyendo trabajo coordinado y reflejado en paralelo en GitHub, Supabase y Render. Esta autorización modifica y prevalece sobre las prohibiciones anteriores de operaciones remotas en Supabase y Render, exclusivamente dentro del alcance siguiente:

1. **Supabase real existente:** queda autorizado, cuando sea necesario para una funcionalidad del producto, aplicar migraciones revisadas, modificar el esquema y sus objetos, configurar y operar Auth, RLS, Storage, Realtime, RPC y Edge Functions, y realizar las escrituras de datos/archivos necesarias para implementar, integrar, verificar y mantener la plataforma. Antes de operaciones destructivas o con riesgo de pérdida de datos, realizar respaldo/plan de reversión cuando esté disponible y no proceder si no puede preservarse la integridad y privacidad.
2. **Render real existente:** queda autorizado modificar y desplegar los servicios actuales de InMemori, ajustar Blueprint/configuración, procesos web y workers, health checks, variables y secretos mediante mecanismos seguros, y ejecutar las operaciones necesarias para que la versión funcional quede publicada y operativa. Nunca escribir secretos en GitHub, logs públicos ni documentación.
3. **GitHub:** continuar versionando el código, migraciones y configuración reproducible en el repositorio oficial y la rama de trabajo autorizada. Esta autorización no ordena modificar main, fusionar el PR #1 ni cambiar sus reglas; esas acciones siguen requiriendo autorización específica.
4. **Costo y recursos:** se mantiene la condición rectora de costo cero y uso exclusivo de los planes gratuitos. No contratar, activar pruebas con conversión automática, crear recursos pagos ni exceder cuotas. Si una operación necesaria puede generar cargos, requiere un plan pago o su gratuidad no puede comprobarse, detener solo esa operación y explicar el bloqueo; no solicitar ni asumir autorización de pago.
5. **Seguridad y producción:** la autorización no permite degradar RLS, privacidad, consentimiento, autenticación, controles de pago, protección de datos ni manejo de secretos. Aplicar migraciones de forma ordenada, validar compatibilidad y preparar reversión. No borrar datos de usuarios ni sustituir información real para facilitar pruebas.
6. **Ejecución integrada:** para cada incremento, trabajar en paralelo en los tres frentes cuando corresponda y entregar la unidad funcional integrada (UI/API + datos/RLS/Storage/Realtime + servicio/worker/infraestructura). Verificar el resultado real de cada proveedor antes de declararlo operativo y distinguir claramente implementado, aplicado, desplegado y validado.
7. **Alcance de la autorización:** esta autorización se mantiene vigente para la construcción y entrega de InMemori 1.0 en los recursos existentes. No habilita la creación de repositorios, proyectos Supabase o servicios Render alternativos, ni cambios de plan o gastos.


## Registro operativo — Hito 100 (22/12/2026)

Se integró en el proyecto Supabase existente `sxarcjyqrvxbpudgahat` la cadena pendiente de migraciones 045–058 desde el repositorio, en orden secuencial. La tabla `supabase_migrations.schema_migrations` confirmó las 14 migraciones nuevas y se verificaron las columnas `story_purpose`, `life_status`, los campos de consentimiento y los RPC de consentimiento/revocación y precio de planes. No se alteraron datos de historias; no había publicaciones activas al verificar.

En Render, el servicio gratuito existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`) quedó asociado a la rama `chore/reproducible-npm-lock`. El build del HEAD `c934333862326e723abbf99292f7fea64937d8c3` compiló correctamente y el proceso de despliegue inicializó Next.js. Se configuraron las variables públicas de Supabase y URL de aplicación; nunca se expuso una clave de servicio. La clave `SUPABASE_SERVICE_ROLE_KEY` no está disponible mediante la conexión de Supabase actual y debe configurarse como secreto privado en Render para habilitar las rutas servidor que requieren privilegios elevados. No se debe sustituir por la clave pública.

El servicio principal `InMemori` permanece intacto en `main`; no se activó AutoDeploy, no se cambió la rama principal, no se fusionó PR #1 y no se crearon recursos ni costos adicionales. El despliegue de la vista previa queda sujeto a verificación final de estado y smoke test HTTP antes de declararlo operativo.


### Cierre de despliegue — Hito 100

El deploy de Render `dep-dcl90ec0916s73d8r3h0` finalizó con estado `live` sobre el HEAD `c934333862326e723abbf99292f7fea64937d8c3`; el proceso ejecutó `npm start` y Next.js informó `Ready`. El lector HTTP externo no pudo recuperar la URL para un smoke test independiente, por lo que el estado `live` de Render no se presenta como prueba de todos los recorridos funcionales. La clave privada de servicio continúa siendo el requisito para habilitar APIs server-side privilegiadas.


## HITO 101 — verificación de acceso, Auth y mínimo privilegio (22/12/2026)

- Estado Git verificado antes de actuar: rama `chore/reproducible-npm-lock` en `3f5f84dbded116cb7e211af2c3307d23eaea2024`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft y sin merge, con head `3f5f84dbded116cb7e211af2c3307d23eaea2024`. No se modificó `main`, no se fusionó el PR.
- Relectura de Prompt Maestro V6 e Historiales Maestros realizada sobre la rama antes de continuar. Se mantuvieron fuera de alcance el Prompt Maestro de Mejoras Futuras y sus iniciativas.
- Auth en GitHub: las pantallas `/login`, `/register`, `/forgot-password` y `/reset-password` comparten `AuthExperienceShell`. `AuthForm` ejecuta `signUp` y `signInWithPassword` desde el cliente Supabase público; recuperación ejecuta `resetPasswordForEmail` y `updateUser`; `/auth/callback` intercambia el código por sesión y aplica `safeAuthNextPath` para limitar redirecciones. El registro no permite seleccionar privilegios administrativos.
- Mínimo privilegio: `middleware.ts` valida la sesión con `auth.getUser()` y el cliente anónimo/publicable; `src/lib/supabase/server.ts` usa sesión/cookies y clave publicable; el dashboard consulta perfil, historias y órdenes con el cliente autenticado y filtros por `auth.uid()`. No se incorporó `SUPABASE_SERVICE_ROLE_KEY` a pantallas ni al flujo ordinario de login/registro/recuperación/dashboard.
- Supabase real `sxarcjyqrvxbpudgahat`: estado `ACTIVE_HEALTHY`; historial remoto confirmado hasta `20261222145721` (migración de consentimiento explícito de estado vital). Se consultaron las políticas RLS activas: perfiles se leen/actualizan por `id = auth.uid()`; órdenes se leen por titular y solo permiten insertar borradores propios; historias permiten lectura pública únicamente para historias publicadas y lectura/edición del titular, con inserción restringida a borradores privados. El trigger `profiles_account_type_guard` bloquea cambios de rol por usuarios no propietarios; `handle_new_user` crea el perfil desde el alta de Auth con rol `user` por defecto (administrador solo mediante configuración interna).
- La clave de servicio se conserva únicamente para operaciones que no tienen una sesión autenticada equivalente: borradores anónimos con token propio y Storage privado, limpieza/reconciliación de esos borradores, transferencias privilegiadas y operaciones administrativas globales. Esas rutas fallan cerradas si falta la clave; no se debilitaron RLS ni se sustituyó el secreto por la clave pública. No se creó una migración redundante ni se hicieron escrituras de datos remotos.
- Render real: servicio existente `inmemori-demo-preview`, workspace `InMemori`, plan `free`, una instancia, rama `chore/reproducible-npm-lock`, AutoDeploy `off`. El deploy `dep-dcl90ec0916s73d8r3h0` permanece `live` sobre el código de `c934333862326e723abbf99292f7fea64937d8c3`; logs confirman `npm start` y Next.js `Ready`. Las variables de entorno expuestas por el listado incluyen URL y claves publicables de Supabase, pero no `SUPABASE_SERVICE_ROLE_KEY`; el conector no permite recuperar ni provisionar ese secreto desde Supabase. No se imprimieron secretos ni se alteró el servicio.
- CI automática observada sobre el HEAD `3f5f84dbded116cb7e211af2c3307d23eaea2024`: seis workflows completados con `success`, incluidos `Anonymous preview, commercial landing and partner portal checks`, validación de migraciones/seguridad, integración Render/cola/PostgreSQL, contratos Docker estáticos, audio privado e inventario de video. Existen pruebas contractuales `tests/auth-experience.test.ts` y `tests/auth-recovery.test.ts`; la suite preview incluye la segunda. Estas pruebas son estáticas/contractuales y no equivalen a un alta real con correo, login real ni recuperación real.
- Límite de verificación: el lector HTTP no pudo acceder a la URL Render desde las herramientas disponibles y no se creó ni eliminó una cuenta de prueba real ni se envió un correo de recuperación. Por ello no se declara completada la prueba E2E real de Auth ni el smoke test HTTP. El despliegue está `live`, pero la operatividad integral de los recorridos no queda certificada por el estado del proceso.
- Resultado Hito 101: el recorrido Auth ordinario ya está implementado con cliente publicable y RLS; las comprobaciones estáticas automáticas pasan y las políticas reales fueron inspeccionadas. Pendientes operativos: smoke test HTTP desde navegador y prueba real de Auth con una cuenta/correo de prueba controlado; provisionar `SUPABASE_SERVICE_ROLE_KEY` privadamente en el servicio Render solo para habilitar los recorridos anónimos/admin que sí requieren privilegios. Sin cambios de código, migraciones, datos, secretos, costos ni recursos en este hito.


## HITO 102 — creación de historia y apertura inmediata de vista previa privada (22/12/2026)

- Estado inicial verificado: rama `chore/reproducible-npm-lock` en `4852be20b63ca83c82e04ace2d9f591f828a3f20`; `main` en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge. Se releen primero Prompt Maestro V6 e Historiales Maestros. No se consultó ni modificó el Prompt Maestro de Mejoras Futuras.
- Corte P0 seleccionado: completar el último paso visible del alta de historia gratuita autenticada. Antes, el formulario creaba el borrador, refrescaba el dashboard y lo dejaba al usuario localizar la tarjeta y abrir la vista previa manualmente. Ahora valida que el POST devuelva `memorial.id`, muestra confirmación y navega directamente a `/dashboard/memorials/[id]/preview`. Si el servidor no confirma el ID, informa que debe revisar “Mis historias” antes de reenviar, para evitar duplicados.
- Privacidad y autorización: el endpoint existente `POST /api/memorials` mantiene sesión Supabase autenticada, inserción con `user_id` del usuario, `is_public=false` y `is_preview_draft=true`; conserva la reconciliación idempotente ante reintento por respuesta perdida. No se modificaron RLS, roles, publicación, pagos ni permisos. No se requiere `SUPABASE_SERVICE_ROLE_KEY` para este recorrido.
- Prueba contractual añadida en `tests/dashboard-workspace.test.ts`: verifica la navegación a la vista previa, la confirmación del ID, los flags de borrador privado/no publicado y la reconciliación idempotente existente. Commits de código: `b62e4bba3ae68ba463c0c101b3282e91590e839a`; prueba: `5c0d6a99a56b22bce896086440c9b079fa2d099c`.
- CI automática sobre el commit final de código `5c0d6a99a56b22bce896086440c9b079fa2d099c`: ocho workflows `completed/success`: `51092189824` (aplicación, Wizard, comercial y biografía IA; TypeScript estricto y ESLint incluidos), `51092189715` (Render queue/supervisor/PostgreSQL), `51092189651` (migraciones y seguridad en PostgreSQL desechable), `51092189701` (validación de audio privado), `51092189836` (inventario de video read-only), `51092189864` (contratos Docker estáticos, sin ejecución de contenedores), `51092174000` (contrato npm/Docker) y `51092174029` (lockfile reproducible). No se inició manualmente ningún workflow.
- Supabase real `sxarcjyqrvxbpudgahat`: verificado `ACTIVE_HEALTHY`; historial de migraciones hasta `20261222145721`, incluida la proyección de propósito y consentimiento de estado vital. No se requiere DDL, migración ni escritura remota para este corte: se reutiliza la inserción autenticada y RLS existente. No se cambiaron datos, Auth, Storage ni secretos.
- Render real: servicio existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), workspace InMemori, plan Free, una instancia, AutoDeploy OFF, URL `https://inmemori-demo-preview.onrender.com`. Deploy manual autorizado `dep-dcl96r4s728c73ehrtfg` sobre commit `5c0d6a99a56b22bce896086440c9b079fa2d099c`; evento `deploy_ended` confirmó `succeeded`, y logs confirman `npm start` y Next.js `Ready`. No se cambió AutoDeploy, variables ni servicio principal.
- El build reportó cuatro advertencias ESLint (uso de `img` y dependencia de `useEffect` en archivos existentes) y el resumen de `npm ci` señaló 7 vulnerabilidades de dependencias (1 moderada, 5 altas y 1 crítica). No se ejecutó `npm audit fix` ni se actualizaron dependencias automáticamente; se registra como trabajo de seguridad separado para identificar paquetes/rutas afectadas sin introducir cambios incompatibles.
- Límite de prueba: el lector HTTP disponible no pudo acceder a la URL pública ni a `/api/health`. Por tanto, no se declara smoke test HTTP ni E2E real de registro/creación/preview. Render confirmó deploy exitoso y proceso Ready, pero no se ha observado aún una creación real desde navegador autenticado.
- La ausencia de `SUPABASE_SERVICE_ROLE_KEY` continúa afectando únicamente rutas anónimas/privilegiadas que la requieren; no bloquea este recorrido autenticado ni se sustituyó el secreto por la clave pública.
- Restricciones: `main` intacta; PR #1 abierto, Draft y sin merge; sin nuevos recursos, planes pagos, costos, cambios destructivos ni secretos expuestos. El servicio principal Render no se modificó.


## HITO 103 — UI guiada de creación de historias y saneamiento de dependencias Next.js (22/12/2026)

- Estado inicial: se releyeron Prompt Maestro V6 e Historiales Maestros en la rama `chore/reproducible-npm-lock`, partiendo del HEAD solicitado `f6981bfe49b4826c5399dd076ad7f8748f7c8df4`. `main` permaneció en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 siguió abierto, Draft y sin fusionar. No se consultó ni modificó el Prompt Maestro de Mejoras Futuras.
- Recorrido UI-first: el formulario autenticado de creación ahora presenta una cabecera guiada, progreso reactivo de datos esenciales, estado explícito de borrador privado, secciones de identidad/enlace/recuerdos y una vista previa viva que refleja nombre, categoría, propósito, epitafio y slug. Se conserva la navegación automática del Hito 102 hacia la vista previa privada tras guardar con éxito. No se altera publicación ni visibilidad.
- Seguridad de dependencias: `next` y `eslint-config-next` pasan de 14.2.35 a 15.5.31; `zod` pasa a 4.6.7; PostCSS se fija a `^8.5.23` con override coherente y rango directo actualizado. El lockfile se regeneró mediante el workflow automático existente. No se usó `npm audit fix --force`.
- Auditoría: el baseline de npm ci reportaba 7 vulnerabilidades (1 crítica, 5 altas, 1 moderada). La actualización de Next redujo el resultado a 3; el parche de PostCSS y la actualización mayor de Zod eliminaron los avisos restantes. El informe automático `npm audit --json` en CI terminó con `info=0, low=0, moderate=0, high=0, critical=0, total=0`; el build final de Render también informó `found 0 vulnerabilities`.
- Compatibilidad Next.js 15: se migraron los accesos a `cookies()` a `await cookies()`; los 26 handlers API con segmentos dinámicos ahora reciben `params: Promise` y esperan los valores; las seis páginas dinámicas esperan `params`; y las cinco páginas que reciben `searchParams` esperan esa promesa. Se ajustó el adaptador del handler de audio para mantener el contrato interno existente. Se actualizaron pruebas estáticas de contratos sin reducir las comprobaciones de propiedad/autorización.
- Compatibilidad Zod 4: se reemplazó la configuración antigua `errorMap` en los dos esquemas de consentimiento por la opción `error`; no se modificaron reglas de validación ni textos de consentimiento.
- CI automática final sobre el commit de código `c736f42997a0c41f146aba53d9451f96ad706bce`: 8/8 workflows `completed/success`: `51097743813` (TypeScript estricto, 289 pruebas y ESLint), `51097743622` (Render queue/supervisor/PostgreSQL), `51097744040` (migraciones/seguridad/precios), `51097743589` (audio privado), `51097743635` (inventario de video read-only), `51097743605` (contratos Docker estáticos, sin ejecutar contenedores), `51097723759` (contrato npm/Docker) y `51097723788` (lockfile reproducible). Resultado de la suite de aplicación: 289 pass, 0 fail. ESLint: 0 errores y 4 advertencias.
- Render real: servicio existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), plan Free, AutoDeploy OFF, sin cambios de variables ni recursos. Deploy final `dep-dcl9i5navr4c73f1an10` en estado `live`, sobre commit `c736f42997a0c41f146aba53d9451f96ad706bce`; build `bld-dcl9i5navr4c73f1an1g` completó con Next.js 15.5.31, compilación y chequeo de tipos correctos; logs confirman `npm start`, `Ready in 3.2s` y servicio live.
- Supabase real `sxarcjyqrvxbpudgahat`: estado `ACTIVE_HEALTHY`. No se ejecutaron migraciones ni escrituras remotas: este hito cambia dependencias, UI y compatibilidad Next; conserva la sesión autenticada, RLS y esquema existente. No se sustituyó ni se expuso `SUPABASE_SERVICE_ROLE_KEY`; continúa pendiente para las operaciones anónimas/privilegiadas que realmente requieren ese secreto.
- Límite de verificación: el lector HTTP externo no pudo acceder a la URL pública de Render. Por ello no se declara smoke test HTTP ni E2E de registro, creación y vista previa con una cuenta real. La evidencia de producción disponible es build/deploy exitoso, proceso Next.js Ready y auditoría npm en cero; falta observación de un recorrido real desde navegador autenticado.
- Estado final: HEAD de código `c736f42997a0c41f146aba53d9451f96ad706bce`; `main` intacta; PR #1 abierto/Draft/no merge. No se crearon recursos, no hubo costos ni se modificó el servicio principal.


## HITO 104 — Rediseño B2B, contraste y sistema visual responsive (22/12/2026)

- Solicitud: corregir el texto blanco casi invisible sobre fondo alabastro observado por el usuario en la sección «Programa de aliados · B2B» desde móvil; modernizar el diseño con referencias del sector y aplicar el cambio en la plataforma real.
- Investigación comparativa externa:
  - Everlum (https://www.dominaire.com/projects/everlum/everlum-app): dirección editorial, narrativa de vida y composición visual emocional.
  - Online-Tribute (https://www.online-tribute.com/overview): jerarquía clara, módulos configurables, dashboard responsive y acceso sencillo para familiares.
  - Keeper Memorials (https://www.mykeeper.com/): relación explícita entre homenaje online y placas QR físicas.
  - HonouredPages (https://www.honouredpages.com/): presentación cinematográfica y cuidada de historias y tributos.
  - La investigación se utilizó como referencia de patrones de diseño, no para copiar marca, textos ni activos protegidos.
- Diagnóstico raíz: tailwind.config.ts definía slate como un único color hexadecimal. Esa extensión reemplazaba la escala estándar y dejaba sin resolver utilidades usadas por la interfaz como bg-slate-950, text-slate-500, border-slate-200 y variantes con opacidad. En la sección B2B esto podía quitar el fondo oscuro y mantener el texto blanco, reproduciendo el contraste defectuoso de la captura.
- Corrección global: slate ahora conserva una escala completa 50–950 y un valor DEFAULT de marca #0F172A; se mantienen Alabastro #FAF9F6 y Dorado #D97706. Se restauran las utilidades Tailwind utilizadas por componentes y páginas existentes, incluidas variantes de opacidad.
- Rediseño de aliados en src/components/marketing/ModernLandingShell.tsx: hero oscuro de alto contraste con acentos dorados, composición editorial responsive, mensaje B2B jerarquizado, CTA principal/secundario con foco visible, panel visual QR → historia digital y tres tarjetas diferenciadas para marmolerías, funerarias y atribución transparente. Se conserva el flujo existente de navegación y creación de homenaje; no se altera autorización, comisiones ni lógica comercial.
- Commits de código en chore/reproducible-npm-lock: 4aa5ec3161462b3fbeed5c5ad478528c0a71990f (paleta Tailwind) y 88ecec3e629a15fe7d60340568003d0aec3d1d47 (rediseño B2B). main permanece en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. PR #1 continúa abierto, Draft, sin merge; HEAD de rama a la hora de documentar: 88ecec3e629a15fe7d60340568003d0aec3d1d47.
- Render: servicio existente inmemori-demo-preview (srv-dck6kp61egvs73dm393g), plan Free, AutoDeploy OFF. La variable SUPABASE_SERVICE_ROLE_KEY ya aparece en el inventario de nombres de variables (nunca se leyó ni expuso su valor). Deploy anterior dep-dcla1tuk1f9s73foonm0 del commit documental Hito 103 terminó live. Deploy del rediseño dep-dcla616q1p3s73eloej0, commit 88ecec3e629a15fe7d60340568003d0aec3d1d47, se inició manualmente y su build compiló Next.js 15.5.31 correctamente; completar y verificar el estado final del deploy antes de declarar la interfaz publicada.
- CI GitHub consultada para el commit 88ecec3e629a15fe7d60340568003d0aec3d1d47: en la consulta inicial todavía no había runs ni estados asociados. No declarar CI verde por esta evidencia.
- Supabase: no se realizaron migraciones ni escrituras remotas; el cambio es de interfaz/configuración Tailwind. No se crearon recursos, no se modificó el servicio principal, no hubo costos ni se tocó main.
- Verificación visual pendiente: el lector externo no proporcionó una inspección de navegador de la página desplegada. Se solicita al usuario recargar la sección «Aliados» para confirmar la apariencia en su dispositivo; la compilación no sustituye la inspección visual real.


### Verificación final del Hito 104
- El deploy del código de interfaz dep-dcla616q1p3s73eloej0 terminó en estado live el 22/12/2026; build bld-dcla616q1p3s73eloejg terminó succeeded, npm ci reportó 0 vulnerabilidades, compilación Next.js 15.5.31 exitosa, proceso npm start y Ready in 3.1s.
- GitHub Actions asociadas al commit de código 88ecec3e629a15fe7d60340568003d0aec3d1d47: seis workflows consultados completados con conclusión success, incluyendo pruebas de landing/preview anónimo/portal de aliados, contratos de audio privado, inventario de video, migraciones/seguridad, queue/supervisor/PostgreSQL y contratos de runtime Docker (sin ejecución de contenedores).
- El estado live acredita que Render sirve el nuevo commit; no equivale a inspección visual automatizada del navegador. El usuario debe abrir el menú móvil y seleccionar «Aliados» para ver la sección rediseñada. El lector web externo no pudo abrir la URL, por lo que no se declara screenshot/smoke visual independiente.
- HEAD documental final de rama/PR #1: 69a89f87a45ed45c7c3b9771fed9ab1ab0864ade; main sigue intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 abierto, Draft y sin merge.


## HITO 105 — Dirección artística distintiva para Inicio (22/12/2026)

- Solicitud basada en cuatro capturas móviles del usuario: el Hito 104 mejoró la legibilidad, pero la interfaz seguía pareciendo una plantilla clásica, con colores y módulos poco cohesionados. Se solicita una marca con más personalidad y diseño competitivo.
- Investigación actualizada de plataformas del sector:
  - Keeper Memorials: narrativa del homenaje, contenido multimedia y conexión directa entre memorial digital y placa QR. https://www.mykeeper.com/
  - Online-Tribute: temas personalizables, módulos de historias/fotos/árbol familiar y dashboard móvil. https://www.online-tribute.com/overview
  - Memoreva: biografía, línea de vida, fotos, vídeos, voz, mensajes y QR permanente. https://www.memoreva.com/en/
  - Life's QR: recorrido claro de placa física → creación del tributo → compartir recuerdos. https://lifesqr.com/
  - Legacy in Memoriam: demostración del producto con QR, vista previa y acabados físicos. https://www.legacyinmemoriam.com/
- Decisión de dirección artística: abandonar la combinación anterior de azul-negro + amarillo brillante + beige/gris + tarjetas blancas repetidas. Nueva paleta coherente y cálida: tinta profunda #17232B, marfil #F7F1E7, piedra #F4F0E8, cobre #A66B4B y champagne #D9B88A; verde apagado queda reservado a estados semánticos, no como acento decorativo.
- Rediseño de Inicio en src/components/marketing/ModernLandingShell.tsx: hero editorial asimétrico, tipografía display de gran escala, jerarquía emocional, panel QR enmarcado, detalles concéntricos, CTA redondeados, banda de identidad y secciones editoriales numeradas. Se reemplazó el patrón de tres tarjetas genéricas por una secuencia de tres pasos con separadores y tipografía expresiva. Se agregó bloque visual QR con la misma paleta.
- Cohesión del resto del shell público: fondos del contenedor y cabecera armonizados; se sustituyeron acentos amarillos, rosas y verdes decorativos dispersos por cobre/champagne y tonos tierra para reducir la fragmentación cromática. No se alteraron navegación, rutas, auth, privacidad, cobros, datos ni permisos.
- Commits de código: 59127c2d2fc050bd8ec24634e9fc863df6f5484d (nuevo hero y composición editorial) y 745abc475b6d8708f0b63b7ab8a24d341540667d (unificación de paleta). El commit final se desplegó en Render existente inmemori-demo-preview, deploy dep-dclafacs728c73elnk0g, estado live; build bld-dclafacs728c73elnk10 succeeded, Next.js 15.5.31 y runtime Ready in 3.3s. URL: https://inmemori-demo-preview.onrender.com.
- CI: dos workflows de push consultados para commit 745abc475b6d8708f0b63b7ab8a24d341540667d, ambos success (contrato reproducible npm/Dockerfile y lockfile). No se dispone aún de una suite completa de workflows asociada a este commit; no se declara validación integral de CI.
- PR #1 permanece abierto, Draft, sin merge. main no se modificó. No se realizaron cambios remotos en Supabase, no se crearon recursos ni hubo costos. Render sigue siendo el servicio gratuito existente.
- Verificación visual: despliegue live y proceso iniciado correctamente, pero no se obtuvo una inspección independiente del DOM/screenshot en navegador. Se requiere confirmación del usuario en su móvil para revisar el resultado visual real y ajustar detalles de escala/recorte si corresponde.


## HITO 106 — Reorientación de marca y experiencia «celebrar la vida» (22/12/2026)

- Solicitud del propietario basada en captura móvil: la portada seguía pareciendo un catálogo de placas funerarias, el QR dominaba la identidad y no se veía acceso a cuenta. Se reitera que InMemori no es una página para la muerte: debe valorar la vida presente y futura, incluir personas, mascotas y otros formatos de historias/legado, y mantener los requisitos del Prompt Maestro V6.
- Fuente de verdad releída: Prompt Maestro V6 e Historiales Maestros. Se respetó el alcance ya definido: categorías de memorial person/pet/historical en el modelo; vista previa gratuita privada; fotos, biografía, video/voz, familia, cápsulas, QR, PWA y portal B2B. La implementación visual no anuncia como ya funcional ningún flujo aún no habilitado.
- Investigación externa comparativa: LoveEverTag (celebrar momentos y conectar personas/mascotas), iTombs (historia personal + mascota, QR/NFC y panel privado), EverStory (biografías en vida, mascotas y privacidad por defecto), ScanStory (personas/mascotas/keepsakes), Memorygram (memorial y QR para mascotas) y Relived (recorridos diferenciados para personas y mascotas). Se tomaron patrones de posicionamiento life-first, historias en evolución y opciones por tipo de vínculo, sin copiar marcas ni activos. Fuentes: https://loveevertag.com/ ; https://itombs.net/ ; https://www.everstory.digital/faq ; https://www.scanstory.app/ ; https://checkout.memorygram.com/pages/build-and-share-a-virtual-memorial ; https://relived.com/ .
- Decisión de marca: preservar el sistema cromático y tipográfico oficial del Prompt Maestro (alabastro #FAF9F6, pizarra #0F172A, dorado #D97706, Playfair Display + Inter) pero aplicarlo con una jerarquía más viva y coherente: fondos tinta/alabastro, dorado como acento principal, cobre/terracota y piedra solo en piezas editoriales; no volver a mezclar acentos sin sistema. Se refina el logo vectorial existente, conservando el QR estilizado y la llama dorada exigidos por V6, con mejores proporciones y wordmark más reconocible.
- Nueva portada life-first: reemplaza el hero centrado en la placa por una composición editorial sobre historias que se están viviendo y recuerdos que continúan; panel visual original de marca con módulos diferenciados para personas y mascotas, mensajes de fotografía/voz/historias y QR como puente secundario, no como protagonista único. Se incorporan secciones de universo de historias, experiencia, recuerdos y creación gratuita.
- Acceso de cuenta visible: enlaces persistentes a /login y /register en cabecera y pie; versión móvil incluye acceso visible sin depender de abrir el menú. Se conserva el formulario real FreePreviewForm y ReferralCapture. La vista previa continúa privada y sin tarjeta.
- Archivos de código: nuevo src/components/marketing/LifeFirstLanding.tsx; src/app/page.tsx ahora monta esta experiencia; src/components/brand/InMemoriLogo.tsx actualiza el símbolo vectorial y wordmark manteniendo variantes default/inverted/icon-only. Commits de código: 9043400681ef23500937fafab1176612b2864adc (nueva experiencia), 071b449ecf86663875ef124df5f39cca0efc3ed1 (home switch), bb317c250d77a25e303dc6034d234fb2fdf04c1b (logo). Rama chore/reproducible-npm-lock.
- Verificación: el commit de logo bb317c250d77a25e303dc6034d234fb2fdf04c1b no reportó aún workflows/status en la consulta inicial. No se ha ejecutado un build local, E2E ni una prueba visual de navegador en esta etapa; no declarar compilación/CI/live hasta completar esas comprobaciones.
- Render existente inmemori-demo-preview (srv-dck6kp61egvs73dm393g), plan Free, AutoDeploy OFF, rama chore/reproducible-npm-lock; se verificó configuración y deploy activo anterior 745abc475b6d8708f0b63b7ab8a24d341540667d en estado live. El nuevo código todavía no está desplegado. No modificar main, no fusionar PR #1, no crear recursos ni ejecutar cambios remotos de Supabase.
- Estado de seguridad: sin migraciones, escrituras de base de datos, cambios de roles/RLS, cobros ni alteraciones de privacidad. Se preservan login/registro existentes y la creación gratuita privada.
- Pendiente inmediato: esperar CI automática o validar build de Render en el servicio Free existente; corregir cualquier error antes de desplegar/publicar. Luego comprobar despliegue live y pedir captura móvil para revisión visual real. La compilación no sustituye inspección visual.

## Regla de administración designada — Hito 106 (22/12/2026)

- La cuenta cuyo correo de autenticación confirmado coincide, sin distinguir mayúsculas/minúsculas ni espacios laterales, con `Mario.tony.gomez81@gmail.com` recibe automáticamente `admin` al crearse su perfil mediante el trigger seguro `public.handle_new_user()`.
- La designación se decide exclusivamente en PostgreSQL a partir de `auth.users.email`; nunca se acepta `role`, `is_admin` ni privilegios desde metadata editable del cliente, formularios, parámetros URL o perfil.
- El cliente autenticado solo puede actualizar `full_name` y `phone` en `public.profiles`; no puede actualizar `role`, `email`, `id` ni `created_at`. Mantener únicamente los tipos de cuenta Usuario y Administrador de la plataforma; las relaciones B2B siguen separadas de autorización.
- La regla vive en `supabase/migrations/20261222170000_designated_platform_admin.sql` y se aplicó al proyecto Supabase existente `sxarcjyqrvxbpudgahat`. No registrar ni exponer secretos. Si se cambia el correo designado, requiere una nueva migración revisada y prueba de permisos.

- Endurecimiento adicional aplicado tras verificar los grants reales: `authenticated` aún conservaba privilegio de `INSERT` en `profiles`, lo que podía permitir intentar crear un perfil privilegiado fuera del trigger. Se añadió `supabase/migrations/20261222170100_lock_profile_privileges.sql` y se aplicó en Supabase; ahora se revoca `INSERT` para `anon` y `authenticated`, y se mantienen únicamente `UPDATE(full_name, phone)` para el usuario autenticado. El trigger SECURITY DEFINER conserva la creación de perfiles.

- Verificación adicional de autorización efectiva: `/admin` no se habilita solo con `profiles.role='admin'`; el middleware consulta `get_current_admin_access()`, que requiere una fila vigente en `admin_access_grants` con `access_level='admin'` y `scope='operations'|'global'`. Se añadió y aplicó `supabase/migrations/20261222170200_designated_admin_access_grant.sql`: el trigger ahora crea/renueva el grant `global` de la cuenta designada, y la migración también cubre una cuenta preexistente. La cuenta designada todavía no existe en `auth.users`; el alta y grant se materializarán cuando complete el registro. No se probó un login real ni se creó una cuenta de prueba.


## HITO 107 — Experiencia interior editorial life-first (22/12/2026)

- Continuación desde el HEAD solicitado `fbffd5addeda74c9d97a652de80fdb9b765bc9da`. Se releen Prompt Maestro V6 e Historiales Maestros antes de implementar. No se consulta ni modifica el Prompt Maestro de Mejoras Futuras.
- Se conserva la visión de InMemori como espacio para celebrar la vida presente y las historias que continúan: personas, mascotas, historias personales, álbumes familiares, celebraciones, homenajes y legado. Se mantienen las rutas y las protecciones existentes de sesión, propiedad, borradores privados y publicación explícita.
- Rediseño de dashboard `src/app/dashboard/page.tsx`: fondo piedra, cabecera tinta, tipografía display con jerarquía más marcada, navegación lateral más amplia y superficies marfil; se preservan los datos de cuenta, pedidos, creación, biblioteca, perfil y la comprobación RPC de acceso administrativo.
- Rediseño de biblioteca `src/components/dashboard/StoryCollection.tsx`: cada historia se presenta como pieza editorial con categoría/propósito, estado de privacidad y accesos existentes para editar, revisar, administrar, abrir publicación, QR, árbol familiar, cápsulas y condolencias. Se preservan filtros, búsqueda y condiciones de elegibilidad.
- Rediseño del editor privado `src/app/dashboard/memorials/[id]/page.tsx`: lienzo de trabajo más amplio y coherente con la identidad tinta/piedra/marfil; no se modifican validaciones ni endpoints.
- Rediseño de vista previa privada `src/app/dashboard/memorials/[id]/preview/page.tsx`: superficies, encabezado y composición editorial alineados con la marca; se conserva la consulta autenticada por propietario, borrador privado y fotos con URL firmada.
- Rediseño de historia pública `src/app/m/[slug]/page.tsx`: cabecera y título editorial, mayor espacio para relato y galería; se conservan el projection público, la privacidad de video, los controles de familia/cápsulas/condolencias y la política de ubicación.
- Commits de código consecutivos en `chore/reproducible-npm-lock`: `be39482ee4058eb84f04db3f1c74fabb98a0c2b5` (dashboard), `4adfb7301965d9395ea227daedbc04763a4d62a3` (biblioteca), `a7cd3a593a3782bd23e09ec0506001c1f85a1a1a` (editor), `00ba8425ef36ad2376ad06741e95a490d2aeeb98` (perfil público) y `43fdf35e16e69272983427ce2e0ea45f84d6b7d5` (vista previa privada).
- Supabase `sxarcjyqrvxbpudgahat`: `ACTIVE_HEALTHY`; historial remoto contiene migraciones `20261222165415`, `20261222165454` y `20261222165714` para administrador designado, privilegios de perfiles y grant global. La consulta read-only de `auth.users` para el correo designado no devolvió filas: la cuenta aún no está registrada; por tanto, no existe un grant efectivo que pueda verificarse. No se creó la cuenta ni se modificó la base en este hito.
- Render: servicio Free existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), AutoDeploy OFF, sigue vinculado a la rama de trabajo. Se confirmó que `SUPABASE_SERVICE_ROLE_KEY` figura en el inventario de nombres de variables (el valor nunca se leyó). Se solicitó despliegue manual del commit `43fdf35e16e69272983427ce2e0ea45f84d6b7d5`; al cierre de esta anotación está en cola. El deploy anterior para `00ba8425ef36ad2376ad06741e95a490d2aeeb98` seguía en build al consultar.
- CI: para el commit `00ba8425ef36ad2376ad06741e95a490d2aeeb98`, las verificaciones asociadas a PR incluyen workflows en progreso y dos éxitos; los dos workflows de push de contrato reproducible también estaban en progreso. Para el último commit `43fdf35e16e69272983427ce2e0ea45f84d6b7d5` todavía no había runs asociados. No declarar CI integral verde.
- `main` verificada sin cambios en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se modificó ni fusionó PR #1. No se ejecutaron pruebas E2E reales ni inspección visual de navegador; build/deploy pendiente no equivale a prueba visual. Sin recursos nuevos ni costos.
- Pendientes de cierre: confirmar que el último deploy de Render termina `live`, esperar los workflows automáticos y revisar el estado del PR #1 con una lectura directa disponible. La cuenta designada requiere registro y confirmación de correo para verificar el rol/grant real.


### Ampliación de alcance visual Hito 107
- Se amplió el trabajo al flujo de creación y galería: `src/components/memorials/CreateMemorialForm.tsx` ahora utiliza superficies marfil/piedra, inputs de mayor tamaño y preview visual coherente; conserva categorías persona/mascota/histórica, propósitos, estado vital, validación y guardado privado.
- `src/components/memorials/PublicMemorialGallery.tsx` adopta una galería fotográfica editorial con recortes verticales, tratamiento de imagen más protagonista y lightbox oscuro de marca; conserva navegación con teclado, controles accesibles y las mismas URLs públicas autorizadas.
- Commits adicionales: `3f9cfc7686f0051a4bd2b7ea92a45130036d03bc` (galería) y `50fbe24489a669957b0ad689c5d94d92bc6fccd8` (creación).
- El último commit de código a desplegar es `50fbe24489a669957b0ad689c5d94d92bc6fccd8`; los commits documentales posteriores no alteran el bundle de la aplicación.


## HITO 108 — Universos de mascotas e historias en vida, navegación móvil y consola administrativa (22/12/2026)

- Se inició desde HEAD solicitado `81b1d6daa9bc7a3c271dd0a72cb931cd08b00d71`. Se releyeron Prompt Maestro V6 e Historiales Maestros antes de implementar. No se consulta ni modifica Prompt Maestro de Mejoras Futuras.
- Se verificó primero el despliegue pendiente de Hito 107: deploy `dep-dclb09ebcd1s73en02rg` terminó `live` con commit `81b1d6daa9bc7a3c271dd0a72cb931cd08b00d71`. No se inició un despliegue duplicado para reemplazarlo.
- Se investigó el fallo del workflow de Hito 107 `Anonymous preview, commercial landing and partner portal checks`: TypeScript/test harness reportó que `tests/dashboard-workspace.test.ts` todavía esperaba una grilla desktop de 220px después de la ampliación de la navegación a 248px. Se corrigió la expectativa, se identificó otro contrato análogo de 230px en `tests/admin-console.test.ts` tras ampliar la consola a 250px y se actualizó la prueba. También se corrigieron saltos de línea escapados que inicialmente impedían parsear el test. En el workflow del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`, TypeScript strict terminó exitoso y la etapa de pruebas identificó el contrato 230px; las expectativas fueron actualizadas en commits de test posteriores.
- Se incorporó `src/components/marketing/StoryUniversePage.tsx` y rutas dedicadas `/mascotas` y `/historias-en-vida`. Son páginas editoriales de entrada, con navegación de cuenta, CTA de registro, presentación de fotos/relatos y mensajes de privacidad; reutilizan el modelo existente de historias y el flujo real de creación, sin inventar una tabla o backend independiente para mascotas.
- Se enlazaron los universos desde la sección principal de `LifeFirstLanding.tsx`; los destinos para mascotas e historias en vida quedan explícitos y navegables.
- Se añadió navegación inferior móvil con áreas seguras del dispositivo en `src/app/dashboard/page.tsx`: Inicio, Crear historia y Biblioteca. Se armonizaron las superficies restantes del dashboard con piedra/marfil y el editor de contenido ya existente; se conserva sesión obligatoria, RLS, propiedad y gating de pago.
- Se armonizó la carcasa de `src/app/admin/page.tsx` y la navegación/superficies de `src/components/admin/AdminConsole.tsx` con tinta profunda, marfil, piedra y cobre. No se cambió el contrato de autorización global ni de operaciones; `getAdminContext()` y las rutas API administrativas siguen siendo el control efectivo.
- Commits de construcción y validación en `chore/reproducible-npm-lock`: `6f82032b9c078438b86a77e0d1766166702e1bc6` (componente de universos), `209f68cde0713957ba92a0773cda05a7c04426fc` (mascotas), `650d986926bddf6e0285ce5e0d7e4611838913f5` (historias en vida), `bce5073ac40b22cd17812877343121e952da33ee` y `2c9934a53a39d65ddc4b20ef0021f3c97656328` (enlaces desde la portada), `b017a8f606de04ff2618d67866f487c4d8ef9141` (tipado de destinos), `cdc24558f1839ced4081bd7af06ffc007a2a6145` y `973079998ea92a4140b4e9e7dc4c1d70b3630024` (dashboard móvil/superficies), `2cfb207e8240cef737866380fbfbc9eaad98d6d3`, `44d5b2c15cc615e7756c66252ed0c1d77db17f88` y `7293801b016708ef44a40b18924de1193cb85e11` (consola administrativa), `d3a09541847db0d700f655d9d179668fae2b9380`, `db7510ca77149e7928e7bde0e6db2ffde0e85e4d`, `bbfd1128d3e4e821be9b0e9c2f83f66cee516539`, `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`, `275c3f60498f29abb61ede54b88402a78a130bb4` y `6a891ddc5228fadbc39cb7a099333ca8340b4730` (ajustes de pruebas/contratos).
- Render Free existente `inmemori-demo-preview` recibió un único despliegue del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`: deploy `dep-dclcgpkipgvc73bh2c60`, build `bld-dclcgpkipgvc73bh2c6g`, ambos con éxito; logs: Next.js 15.5.31, `Ready in 3.4s`, servicio `live`. El bundle incluye las páginas dedicadas, dashboard móvil y consola administrativa. Los commits posteriores `275c3f6...` y `6a891dd...` son solo ajustes de pruebas; no requieren redeploy.
- CI automática para el commit `6a891ddc5228fadbc39cb7a099333ca8340b4730`: workflows de Docker runtime y video inventory exitosos; workflows de app checks, audio, migraciones, queue/PostgreSQL y reproducibilidad se consultaron en progreso al cierre de esta actualización. TypeScript strict ya había pasado en el run del commit `138e1a8...`, pero su suite de tests falló por la expectativa antigua de 230px, ya corregida. No declarar CI global verde hasta que termine la ejecución del último HEAD.
- Supabase `sxarcjyqrvxbpudgahat` sigue `ACTIVE_HEALTHY`; migraciones hasta `20261222170200` están registradas. La consulta read-only de `auth.users` para el correo de administrador designado sigue devolviendo cero filas. No se creó cuenta de prueba ni se escribieron datos. La cuenta y su grant global solo se materializan al completar el registro con el correo confirmado.
- Estado Git al último commit de código: HEAD `6a891ddc5228fadbc39cb7a099333ca8340b4730`; `main` sigue `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin fusionar, head sincronizado con la rama. No se modificó `main`, no se fusionó el PR y no se crearon recursos ni se incurrió en costos.
- No se pudo realizar inspección visual de navegador externo: el lector HTTP no pudo acceder a las rutas Render. El deploy y el arranque están comprobados, pero la revisión visual en dispositivo y el E2E de registro/mascotas siguen pendientes. Las rutas son páginas de presentación que conducen al flujo existente de creación; no se afirma un backend separado de mascotas.


## HITO 109 — Perfiles públicos de mascotas, álbum editorial y biblioteca segmentada (22/12/2026)

- Se inicia desde el HEAD solicitado `e63eff993ebcf29eb9449cf2e015546b494fbebf`; se releen Prompt Maestro V6, Historial Maestro general e Historial Hito 062 antes de modificar código. Se preserva la regla de no tocar el Prompt Maestro de Mejoras Futuras.
- Se mantiene el enfoque life-first y el sistema de identidad V6: alabastro, tinta pizarra, dorado/cobre como acento y tipografía editorial. Se conserva el logo de marca existente y se utiliza en la cabecera de las historias públicas, con enlace de regreso a Inicio.
- La historia pública `/m/[slug]` ahora adapta su narrativa a perfiles de mascotas: encabezado “Una historia de compañía y cariño”, descripción centrada en juegos/compañía/momentos, estados de vida expresados como “Acompañando esta historia” o “Siempre en nuestros recuerdos”, título biográfico “La historia de [nombre]” y cierre “Las huellas del cariño permanecen”. Para personas se mantiene la semántica de historia en vida/en memoria y para perfiles históricos la etiqueta existente. Los campos y estados públicos siguen limitados por la proyección pública autorizada y el consentimiento vigente; no se exponen borradores.
- `PublicMemorialGallery` acepta variante `isPet` y en perfiles animales muestra “Momentos de su mundo” / “Su álbum de aventuras”, conteo de fotografías y título contextual de lightbox. Se conservan las URLs autorizadas, navegación anterior/siguiente, teclado Escape/flechas y roles accesibles; no se amplían permisos ni se muestran medios privados.
- `StoryCollection` distingue en la biblioteca el texto de perfiles de mascotas, historias personales y álbumes familiares. Se agrega filtro específico “Mascotas” y se amplía el placeholder de búsqueda para personas, mascotas e historias. La biblioteca sigue operando sobre las filas reales de memoriales/historias existentes y mantiene los controles de borrador privado, publicación, galería, QR, árbol familiar, cápsulas y condolencias sujetos a sus condiciones actuales.
- La navegación móvil de administración ya estaba implementada como barra horizontal desplazable con secciones autorizadas; se conserva sin cambios de roles. El dashboard mantiene la navegación inferior segura para móvil y los accesos existentes a resumen, creación y biblioteca.
- Archivos modificados: `src/app/m/[slug]/page.tsx`, `src/components/memorials/PublicMemorialGallery.tsx`, `src/components/dashboard/StoryCollection.tsx`, `tests/dashboard-workspace.test.ts`, `tests/memorial-publication.test.ts`, `tests/public-memorial-gallery.test.ts`.
- Commits de código/ajustes de pruebas: `d22d24115a7f55a2c2b32c968f991b43d78c12f6`, `2108a0669c6114cd1674086ed7089867d54192c4`, `300f6d97d31561e2c8355e615e5e516063a3f6cd`, `fe7b925b0f57c362d13b7a44462e4e056853ce93`, `64d9c35e315e603d4d40541ffa3b7064a287f8dd`, `48fa7d094995763817226644b8a5a006a4ba8a79`, `92c5b47d507c44364f51866099fe57f3fb0087e4`, `cdc64c1b7cb0a67c072c27fb0c63d7df3b1d5a76`, `6d0dbdc4c2b06dd114e250e9c834faa0b694f831`, `75fb52cabb786097471a39f8a5ba38e257451f78`, `09d9acdaa5fbcc6e2902eda786cb8ae690fe0e81`, `c1b2f22fe6344850c3c1d346c1a6a103b4ad8d59`, `580b924124bb61dee78761db3aed47c5aa7289be`, `c1b2f22fe6344850c3c1d346c1a6a103b4ad8d59`, `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a`.
- CI para HEAD `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a`: workflows automáticos en curso al registrar esta anotación. Los contratos reproducibles de npm/lockfile reportan éxito; no se declara CI integral hasta que terminen los workflows restantes. En el commit anterior `580b924...`, seis validaciones (migraciones, PostgreSQL/cola, audio, video inventory, Docker runtime y lockfile) pasaron, pero app-checks reveló una expectativa obsoleta del texto accesible de la galería. Se corrigió esa expectativa en `9a64ea1...`; debe verificarse la repetición de app-checks en el HEAD final.
- Render Free existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`) sigue con AutoDeploy OFF. El último deploy live verificado continúa siendo `dep-dclcgpkipgvc73bh2c60` del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`; por tanto, los cambios de Hito 109 aún no están publicados. No se lanzó un despliegue mientras CI permanece pendiente. La variable `SUPABASE_SERVICE_ROLE_KEY` aparece en el inventario de nombres de variables de Render; el valor no fue leído ni expuesto.
- Supabase `sxarcjyqrvxbpudgahat` permanece `ACTIVE_HEALTHY`. Consulta de solo lectura para `Mario.tony.gomez81@gmail.com` no encuentra fila en `auth.users` ni grant global vigente. No se crea cuenta de prueba ni se altera la base. La designación administrativa queda pendiente de que el titular registre y confirme ese correo; las reglas y grants de migraciones existentes no se modifican en este hito.
- No se realizan escrituras/migraciones remotas, ni cambios de RLS, roles, pagos, datos o permisos. No se modifica `main` ni se fusiona PR #1. No se crean recursos ni se incurre en costos. No se afirma E2E real ni inspección visual de navegador; el despliegue de esta etapa queda pendiente de CI y publicación.


### Cierre de verificación Hito 109
- La suite automática del último commit de código `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a` terminó con **8/8 workflows exitosos**: app checks (incluye TypeScript strict, 291 pruebas funcionales y ESLint), audio, video inventory, migraciones/seguridad, cola/PostgreSQL, Docker runtime contract y los dos contratos npm/lockfile. En una ejecución intermedia se corrigieron expectativas de pruebas antiguas para el título contextual de la galería y la etiqueta pública de mascota; la ejecución final del commit `9a64ea1...` quedó verde.
- Render Free: deploy `dep-dclcmlbncjis73fnqlag`, build `bld-dclcmlbncjis73fnqlb0`, commit documental `d3507e89511ff18a11d04d35537a31a5c3f9bd66`, terminó `live`. Build reportó `found 0 vulnerabilities`, Next.js 15.5.31 compiló, el servidor ejecutó `npm start` y quedó `Ready in 3s`; URL `https://inmemori-demo-preview.onrender.com`. Los cambios de código del commit `9a64ea1...` están incluidos; el último commit solo agrega evidencia documental.
- Las rutas `/mascotas`, `/historias-en-vida`, `/m/[slug]`, `/dashboard` y `/admin` figuran en el build. Esto prueba su inclusión en el bundle, no un recorrido E2E de usuario ni revisión visual desde navegador.
- Supabase permanece `ACTIVE_HEALTHY`; la variable `SUPABASE_SERVICE_ROLE_KEY` está presente en el inventario de nombres de variables Render (el valor nunca se consultó). La búsqueda read-only del correo administrador designado continúa sin resultados; no existe aún una cuenta/grant que verificar.
- HEAD final de rama y PR #1: `d3507e89511ff18a11d04d35537a31a5c3f9bd66`; PR #1 abierto, Draft, sin fusionar. `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se modificó main ni se fusionó el PR.


## HITO 110 — Editor adaptativo para historias personales y mascotas (22/12/2026)

- Inicio solicitado: HEAD `7f92a42dac8c3f03f6ace81dbbf97409365d62fa`. Antes de cambiar código se releen los tres documentos rectores: Prompt Maestro V6, Historial Maestro general e Historial Maestro Hito 062. Se mantiene fuera de alcance el documento de mejoras futuras.
- El editor real `CreateMemorialForm` adapta sus etiquetas, ayudas y campos a la categoría y propósito elegidos: distingue mascotas, personas y figuras históricas; al seleccionar mascota propone `pet_profile`, y ese propósito no queda disponible para otras categorías. Los estados se expresan en lenguaje life-first (“Está viviendo su historia” / “Su recuerdo permanece”); el campo de fallecimiento solo se muestra cuando el estado es fallecido; la fecha opcional se contextualiza para mascotas como llegada o nacimiento. Los textos de personalidad/aventuras, experiencias en vida y dedicatoria cambian según el universo seleccionado.
- La vista previa del editor mantiene el estado de borrador privado y el enlace reservado. Se conserva el POST real a `/api/memorials`, la validación del servidor, la redirección a vista previa privada tras recibir un ID válido y los mensajes de error; no se cambia publicación, visibilidad, RLS ni permisos.
- Se agrega prueba de contrato en `tests/dashboard-workspace.test.ts` para categoría/propósito mascota, estados life-first, campos condicionales y privacidad del borrador.
- Archivos de código modificados: `src/components/memorials/CreateMemorialForm.tsx`, `tests/dashboard-workspace.test.ts`. Commits: `ea2359ccc8dc81e60782d51f48e3530f754c35a2` y `26bf52fdb2bf81395cb5d1bb472cfaf4215cf0d5`.
- Verificación inicial: la rama `chore/reproducible-npm-lock` avanzó a `26bf52fdb2bf81395cb5d1bb472cfaf4215cf0d5`; PR #1 continúa abierto/Draft/no fusionado y `main` se mantiene en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. Workflows automáticos para el código Hito 110 quedaron en ejecución/cola al momento de esta anotación; no se declara CI final hasta su cierre.
- Render Free `inmemori-demo-preview` sigue en el último deploy `dep-dclcmlbncjis73fnqlag` (live, commit documental de Hito 109); AutoDeploy está desactivado. El código Hito 110 aún no se publica. No se inicia deploy duplicado antes de validar CI.
- Supabase `sxarcjyqrvxbpudgahat` permanece `ACTIVE_HEALTHY`. Consulta SQL estrictamente read-only no encuentra cuenta en `auth.users` ni grant global vigente para `Mario.tony.gomez81@gmail.com`. No se crea cuenta de prueba ni se otorga privilegio; la verificación del grant queda pendiente de que exista la cuenta designada.
- No se modifican datos remotos, esquema, migraciones, RLS, roles, pagos o Storage. No se modifica `main`, no se fusiona PR #1, no se crean recursos y no se generan costos. Sin prueba E2E de navegador en este hito.


### Corrección de CI Hito 110 — 22/12/2026
- La ejecución automática sobre el commit `e61d85d278bca4b8a125956eeb8be6bf45a9bb3e` detectó un error TSX en el placeholder contextual del textarea de biografía: la expresión condicional se había quedado entre comillas como texto literal, rompiendo el parseo. Se corrigió el atributo para usar una expresión JSX real, manteniendo los textos por categoría.
- Commit correctivo: `b0887d4fd1ab1c59a590cd3927eec0a6a102cc56`. Se espera la nueva ejecución automática sobre este HEAD; no se considera CI aprobado hasta que finalice.
- La consulta read-only actual a Supabase sigue devolviendo cero filas para el correo administrador designado; no se crea cuenta ni grant.
- Render permanece en `dep-dclcmlbncjis73fnqlag` live, AutoDeploy OFF. No se inicia deploy de código hasta comprobar CI del commit correctivo.


## Documento rector obligatorio de diseño UI/UX — Prompt Maestro v3

A partir de esta incorporación, **consultar siempre antes de diseñar, modificar o construir cualquier interfaz gráfica de InMemori** el documento:

`docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md`

Este Prompt Maestro de Diseño complementa al Prompt Maestro V6 y es la referencia visual/técnica obligatoria para landing, navegación, login/registro, dashboard de usuario, administración, biblioteca, perfiles de personas y mascotas, editor, galerías, vistas previas, historias públicas y experiencia móvil/PWA. Debe releerse al iniciar cada hito que incluya trabajo de UI/UX; no alcanza con asumir que se recuerda.

Aplicar su paradigma **Editorial Craft + Modern Spatial Web**, paleta cálida adaptativa, tipografía fluida, materialidad sutil, composiciones Bento, transiciones progresivas, scroll-driven animations cuando sean apropiadas, Live Preview, experiencia móvil app-like, Web Share API, rendimiento y accesibilidad. La plataforma debe organizarse mediante menús, secciones, pestañas y paneles, no como una página comercial interminable ni una plantilla SaaS genérica.

Las propuestas técnicas del documento son patrones sujetos a compatibilidad y evaluación: no habilitan datos ficticios, QR no funcionales, persistencia local insegura, dependencias/costos innecesarios ni cambios que debiliten privacidad, RLS, permisos o accesibilidad. En conflictos, prevalecen seguridad, privacidad, accesibilidad, funcionamiento real y restricciones de costo de InMemori.



## Continuidad UI — 2026-12-22
- La ruta principal `src/app/page.tsx` debe montar la experiencia app-like `ModernLandingShell`, no la landing editorial larga `LifeFirstLanding`, para priorizar navegación persistente por secciones/paneles y el flujo real de creación de vista previa.
- La dirección visual debe seguir subordinada al Prompt Maestro de Diseño UI/UX v3: Editorial Craft + Modern Spatial Web, contraste AA, móvil primero, sin mocks de capacidades ni persistencia local insegura.
- Esta activación es una etapa de interfaz; no acredita por sí sola operación completa de autenticación, pagos, QR o publicación.


## Continuidad de construcción UI — 22/12/2026
- Se mantiene como entrada principal `ModernLandingShell` y se eleva su experiencia visual con la paleta cálida Editorial Craft (marfil, bronce y salvia), fondos radiales sutiles, superficies translúcidas, tipografía fluida y estados de foco visibles.
- En móvil se incorpora navegación inferior persistente para las cinco secciones de la experiencia pública, con área segura inferior; el contenido reserva espacio para que la barra no tape formularios ni contenido.
- Se respeta `prefers-reduced-motion`; los efectos de elevación solo se aplican en dispositivos con hover y movimiento permitido.
- La interfaz no acredita por sí misma disponibilidad operativa de QR, publicación, pagos ni integraciones; no introducir datos ficticios ni persistencia local sensible.


## HITO 111 — Rediseño de espacios internos — 22/12/2026
- Se aplica una capa visual Editorial Craft a Mi espacio, el formulario de creación, la navegación y las superficies del Centro de Administración. Se mantienen paneles y navegación responsive, paleta marfil/salvia/bronce, jerarquía tipográfica fluida, contraste reforzado, foco visible y respeto por `prefers-reduced-motion`.
- Los cambios son de presentación y clases de alcance; se conservan autenticación de dashboard, consultas filtradas por usuario, creación real mediante `POST /api/memorials`, borradores privados, gates de pago, RPC de acceso administrativo y endpoints reales del panel. No se amplían permisos ni se exponen contenidos privados.
- Archivos: `src/app/dashboard/page.tsx`, `src/components/memorials/CreateMemorialForm.tsx`, `src/app/admin/page.tsx`, `src/components/admin/AdminConsole.tsx`, `src/components/marketing/ModernLandingShell.tsx`, `src/app/globals.css`, `tests/dashboard-workspace.test.ts`.
- Commits de código/estilos/pruebas: `744cf1cc6a0ff9ad6e944b9f5d0d9952ed1de332`, `5f22bc6bd06de2f6dc8a4d7d35e08fe683700724`, `011d61c96e57d6d1545198c8b79c5512c2a901b6`, `1cc279bb471e7be9ba69ed016f2f1471b4866f34`, `9125e859d887d33c4f35502809aacbd410f44f52`, `11c97407b7f0405136312466def41b6f267f0641`, `ce893649fac7334cf812d949859fff27d1237c09`.
- Verificación del commit final `ce893649...`: GitHub no devuelve ejecuciones de Actions para `push` ni `pull_request` y el estado combinado no contiene checks. CI queda sin confirmar; no se iniciaron, reintentaron ni cancelaron workflows manualmente. No se ejecutaron pruebas locales.
- Render Free `inmemori-demo-preview` conserva como último deploy live `d3507e89511ff18a11d04d35537a31a5c3f9bd66`; el código de este hito no está desplegado. AutoDeploy permanece OFF. No se inicia deploy mientras CI no esté confirmado. Supabase, RLS, datos y Storage no se modifican. `main` y PR #1 no se tocan ni fusionan; no se crean recursos ni costos.


## HITO 112 — Rediseño de autenticación — 22/12/2026
- Se rediseña la experiencia compartida de login, registro, solicitud de recuperación y actualización de contraseña bajo Editorial Craft + Modern Spatial Web: panel oscuro verde bosque con acentos bronce/salvia, tarjeta marfil, tipografía fluida, campos de alto contraste y jerarquía consistente con el dashboard.
- Se agregan estilos de foco visible, controles de tamaño táctil, estados accesibles, adaptación móvil/áreas seguras y `prefers-reduced-motion`. No se agregan dependencias ni recursos externos.
- Se conservan Supabase Auth real (`signInWithPassword`, `signUp`, `resetPasswordForEmail`, `updateUser`), confirmación por correo, callback de sesión, rutas de continuación permitidas, claim de preview privado y mensajes genéricos de recuperación para evitar enumeración de cuentas. Registro no permite asignar roles administrativos.
- Commits: shell `72d6d154c4133cf5ea3183c1697291e10396dde7`; AuthForm `5483f747cb35d78d90602b86aec6e8dbcc622716`; recovery `1db18ee3b078f7ae96669e5907fbe67329f067f4`; CSS `b64e05c286a7b7e88af50346d3c63300e8de8f14`; test `e83e3ef753d9cdf9988e9c5ece030e67f8244c01`.
- Se amplía `tests/auth-experience.test.ts` para verificar clases visuales, accesibilidad de inputs y contratos de autenticación existentes. CI debe verificarse en el SHA final; no iniciar workflows manualmente.
- No se modifican proveedor, configuración ni datos de Supabase; no se tocan Render, `main` ni PR #1; no se despliega hasta disponer de CI confirmado. Sin recursos o costos nuevos.


## HITO 113 — Biblioteca personal, gestión de historias, fotografías y vista previa — 22/12/2026
- Biblioteca personal: se incorpora una capa editorial a la búsqueda, filtros, estados y tarjetas de historias. Se conserva el filtrado real en cliente, los accesos existentes a borradores, asistente, vista previa, perfil público y herramientas habilitadas por orden/pago.
- Editor de historia: se aplica el lenguaje visual InMemori al espacio de edición, con superficies cálidas, campos de contraste reforzado y foco visible. Se conservan las consultas y mutaciones existentes, el control de titularidad y el estado de borrador privado.
- Fotografías: se mantiene el flujo real ya existente de carga y lectura desde el bucket privado, las URLs firmadas de duración limitada y los límites gratuitos/por plan. No se habilita acceso público, borrado directo de Storage ni permisos nuevos.
- Vista previa: se refuerza la composición editorial de la revisión privada y la presentación de galería. La página sigue consultando solo historias del usuario autenticado que sean borradores (is_preview_draft=true, is_public=false) y firma URLs desde memorial-uploads; la ubicación sensible continúa dentro del espacio privado. No se publica ni comparte automáticamente.
- CSS responsive con foco visible y prefers-reduced-motion; prueba de contrato ampliada en tests/dashboard-workspace.test.ts. Sin nuevas dependencias, servicios, buckets, tablas ni costos.
- Commits de implementación: biblioteca d79a6ea12b400835e5df1fccf31eb022f40098c1; editor dbc104100df37e6f217b3854f5a4c074c9736c42; preview 14efb11920fbbabdbf9ea005f2f916a2e8ca9acf; CSS 800e11027e80e2e4f5f4a567911154148ce88ecc; prueba d584d59200ef4592b2e5ec67d54397c8335c4768.
- La verificación de CI se registra en el cierre documental de este hito. No se inician workflows manualmente. No se hacen escrituras remotas en Supabase/Storage ni cambios en Render; main permanece intacta y PR #1 no se fusiona.


### Cierre de verificación Hito 113
- HEAD documental final: 75cde8a3b7486a3d1ca4ced7c1687233a6704c8c. GitHub Actions consultado para eventos push y pull_request: no devuelve ejecuciones para este SHA. Estado combinado: sin checks. Por tanto, CI queda **sin confirmar**, no aprobado. No se inició, reintentó ni canceló ningún workflow manualmente.
- No se ejecutaron pruebas locales ni revisión visual E2E de navegador; la prueba de contrato quedó versionada, pero su ejecución no está acreditada.
- No hubo cambios remotos en Supabase, Storage o Render. No se desplegó. Sin nuevos recursos, dependencias ni costos. main permanece sin cambios y PR #1 sigue sin fusionar.


## HITO 114 — Administración de fotografías y contenidos — 22/12/2026
- Se mejora la sección de fotografías del editor real: galería responsive con presentación editorial, textos de contexto y privacidad, descripción accesible del selector, nombre/tamaño del archivo seleccionado, estados de carga y descripciones alternativas específicas por fotografía.
- Se conserva el envío multipart al endpoint existente y el refresco de la galería después de la carga confirmada. No se incorporan acciones de eliminación/reordenamiento para borradores gratuitos porque el endpoint de ese flujo no ofrece esas mutaciones; no se simulan acciones ni se habilitan permisos nuevos.
- El endpoint existente sigue validando sesión, titularidad, estado de borrador privado, tipos y firma binaria de imagen, límites de tamaño y reserva/finalización de almacenamiento. Se conserva el bucket privado y no se publican URLs de Storage.
- Se añade CSS de alcance para superficies, estados, foco visible y movimiento reducido. Prueba de contrato añadida en tests/dashboard-workspace.test.ts. Sin dependencias, recursos, tablas, buckets ni costos nuevos.
- Commits: editor 69bc5b5b3b015d6a8a30cc142273ee2240429147; CSS 40560788024e124e99f5ab96d7424c70694ac9c1; test 7edaefb0bc305b668a19f707c128be50786f1413.
- No se ejecutan pruebas localmente ni workflows manuales. CI, despliegue y estado remoto se documentan al cierre.


### Cierre de verificación Hito 114
- SHA documental consultado: 608ff386b2be01691e47160ea874d1acafe61da6. GitHub Actions no devolvió ejecuciones para push ni pull_request; el estado combinado no contiene checks. CI queda **sin confirmar**. No se iniciaron, reintentaron ni cancelaron workflows manualmente.
- La prueba de contrato está versionada, pero no se ejecutó localmente. No se realizó inspección visual E2E.
- No se realizaron escrituras en Supabase/Storage ni cambios en Render; no se desplegó. No se crearon recursos ni se incurrió en costos. main no se modificó y PR #1 sigue sin fusionar.


## HITO 115 — Edición de historias y gestión de galerías — 22/12/2026
- Se refuerza la edición de historias privadas con feedback accesible de guardado/error y asociación explícita de la descripción y contador del texto biográfico. Se conserva el PATCH existente, la validación de esquema, la titularidad del usuario y la condición de borrador privado no publicado.
- Se mejora la galería de órdenes pagas con estados de operación accesibles, anuncio de actividad, nombres accesibles específicos por fotografía y controles de orden/eliminación más claros. Las acciones siguen llamando exclusivamente a los endpoints existentes: PATCH para reordenar mediante RPC y DELETE para programar eliminación segura; reemplazo continúa usando POST con replaceMediaId.
- Se mantiene el límite entre flujos: el borrador gratuito no recibe controles de eliminación/reordenamiento que su endpoint no soporta. La galería paga conserva las restricciones de orden verificada, titularidad, lectura privada y bloqueo de mutaciones cuando el homenaje está publicado.
- CSS editorial responsive, foco visible y movimiento reducido. Se añade prueba de contrato; no se incorporan dependencias, tablas, buckets, servicios ni costos.
- Commits: galería c1f22816910fac53623ff0d98d869e1677e169fd; editor 608029e96991bb1b8e76c23cd1ecf361eb0edbb1; CSS 275a963866c8514d348c8715a20697850e26c639; test d193aec5c87462dfaa7f773791fa31ab865ced2a.

### Cierre de verificación Hito 115
- Registrar aquí el resultado de Actions y estado combinado consultados para el último commit documental. No iniciar workflows manuales. No afirmar CI aprobado si no hay ejecución/checks asociados.
- No realizar escrituras remotas en Supabase/Storage ni cambios/despliegues en Render. main permanece intacta y PR #1 sin fusionar.


## HITO 116 — Revisión privada y preparación para compartir — 22/12/2026
- Se amplía la lista de revisión de la vista previa privada a cuatro puntos: identidad, historia, galería y privacidad/datos sensibles. La información refleja el contenido cargado y el estado real de las fotografías; no representa aprobación editorial automática.
- Se incorpora un panel de preparación consciente para compartir: revisar contenido, derechos de uso de imágenes y datos de ubicación; informa expresamente que el borrador no tiene enlace público y que publicar, si corresponde según la orden, requiere un flujo separado y confirmación explícita.
- Se conserva autenticación, consulta filtrada por titular, `is_preview_draft=true`, `is_public=false` y URLs firmadas de corta duración desde `memorial-uploads`. La ubicación sigue apareciendo solo en la revisión privada. No se añade Web Share, copia de enlaces ni endpoint de publicación.
- Estilos de foco visible y movimiento reducido. Prueba de contrato versionada. Sin dependencias, datos, recursos ni costos nuevos.
- Commits: checklist `235ee2b90eb3ddb64ce1343dfa087bbfdb07d3ac`; preparación para compartir `fd0d2fd86f18d29df138615216331675f09f2f5f`; CSS `32b0087bf0f0a24d5a93dbc9b44fa1091e84d5de`; test `a4c583979070da2b64bfe2e8a515ea40acc0ce57`.

### Cierre de verificación Hito 116
- Registrar la consulta final de Actions y estado combinado para el commit documental. No iniciar workflows manuales. CI no se considera aprobado sin ejecución/checks.
- No se publicaron historias ni se compartieron enlaces. No se realizaron escrituras remotas en Supabase/Storage ni cambios/despliegues en Render. main intacta y PR #1 sin fusionar.


## HITO 117 — Protección de acciones duplicadas en publicación y retiro — 22/12/2026
- En el panel de publicación se añade un cerrojo síncrono por memorial para impedir que dos clics rápidos inicien solicitudes POST/DELETE concurrentes antes de que React actualice el estado visual. El cerrojo se adquiere después de la confirmación explícita del usuario, antes de la petición de red, y se libera en `finally`.
- Se expone `aria-busy` durante lectura y mutación para comunicar el estado de la operación. No se cambia el contrato API, la lógica SQL/RPC, el consentimiento, la titularidad, los permisos, el gate de pago ni el tratamiento de Storage.
- La publicación y el retiro siguen requiriendo acciones separadas y confirmación; no se automatiza ninguna transición. Se añade prueba de contrato para el orden de confirmación/adquisición del cerrojo/solicitud y liberación.
- Commits: `4ff6d8b0c86804b20c55a912981c94a909244307` (panel), `00c072c0e0023f036d7eda7d1bf8c4e6ead8fd9d` (prueba).
- Verificación CI y estado final: pendientes de consulta; no ejecutar workflows manuales. Sin escrituras Supabase/Storage, sin cambios ni despliegues Render, sin nuevas dependencias/recursos/costos. main intacta; PR #1 sin fusionar.


## HITO 118 — Biblioteca con estados actualizables y privacidad explícita — 22/12/2026
- La biblioteca personal incorpora una acción «Actualizar estados» que ejecuta `router.refresh()` y vuelve a consultar las filas reales del usuario autenticado en Supabase; no simula cambios ni mantiene un estado local alternativo.
- Cada tarjeta explica la visibilidad efectiva: borrador privado, historia publicada o historia privada. El estado contradictorio `is_preview_draft && is_public` se señala para revisión y no muestra el flujo de edición de borrador.
- Se preservan las consultas y filtros por `user_id`, los accesos existentes a vista previa y gestión, y las condiciones de pago. No se añade edición para historias no-borrador ni se altera publicación/retiro, roles, RLS o Storage.
- Commits: `558f41b28f105d53536eb0654fba66f050cfb586` (biblioteca), `202dc4f9d2dd30b0891b5f8b82d6e616b9f5f51a` (prueba de contrato).
- No se ejecutaron pruebas locales ni workflows manuales. CI pendiente de verificación final. Sin escrituras Supabase/Storage, Render ni despliegues; sin recursos/costos. main intacta y PR #1 sin fusionar.


## HITO 119 — Centro de Administración: estados operativos y refresco fiable — 22/12/2026
- El Centro de Administración diferencia explícitamente carga, ausencia de resultados y datos no disponibles tras error; el refresco muestra estado accesible y bloquea una segunda actualización simultánea.
- Cambiar el usuario objetivo de una concesión ya no vuelve a consultar todos los endpoints del panel; la selección se reconcilia con la página de usuarios más reciente sin reemplazar una selección válida.
- El directorio administrativo marca como inconsistente el estado imposible/contradictorio `is_public=true` junto con `is_preview_draft=true`; no lo presenta como publicado ni como borrador normal.
- Se mantienen consultas reales server-side, verificación de concesiones por RPC, dos tipos de cuenta (`user`/`admin`), alcance `operations`/`global`, relación B2B separada, privacidad y titularidad. No se añadieron acciones ni datos simulados.
- Commits de código: `656ee8d5ab7514acd61198b4e82e073766d0cdd8`, `80fb8696c4b5a763b046fb49beccde7c396ed085`.
- CI se consulta al cierre; no se ejecutan workflows manuales ni pruebas locales. Sin escrituras remotas Supabase/Storage, cambios Render, despliegues, recursos o costos. `main` intacta; PR #1 no se fusiona.


### Cierre técnico Hito 119
- Ajuste final del directorio: etiqueta únicamente los tipos de cuenta Usuario/Administrador, excluye al administrador actor del selector de concesiones y comunica el estado vacío de accesos activos; no permite auto-concesión desde la interfaz.
- Se actualizó `docs/ADMINISTRACION_SEGURA_INMEMORI.md` para retirar instrucciones heredadas de Superadministrador y reflejar el modelo vigente de dos tipos de cuenta, concesiones `operations`/`global` y relaciones B2B separadas.
- Commits adicionales: `0a02adb58f97e14697ee567f69ee7ee5eadd64b3`, `e48103a9a885ddeac84ba1cdc4ec1962ff2bac03`, `755a6ee9f87124c4c362c6e2a575b0c59eae9d64`.
- Verificación final: HEAD `e48103a9a885ddeac84ba1cdc4ec1962ff2bac03`; consultas de GitHub Actions para `push` y `pull_request` sin ejecuciones y estado combinado sin checks. CI **sin confirmar**. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.
- PR #1 continúa abierta, en borrador y sin fusionar. No se hicieron escrituras remotas Supabase/Storage, cambios Render ni despliegues. Sin recursos nuevos ni costos.


## HITO 120 — Seguimiento operativo de órdenes e historias — 22/12/2026
- En el Centro de Administración, el listado de órdenes presenta estados logísticos y de pago con etiquetas legibles, filtro por estado y búsqueda por comprador/orden/seguimiento. Se explicita que la tabla muestra las últimas 100 órdenes, evitando sugerir que el listado es exhaustivo.
- El resumen distingue borradores privados de historias con estado contradictorio público+borrador. El conteo de borradores se limita a `is_preview_draft=true AND is_public=false`; la anomalía se cuenta por separado y no se corrige automáticamente.
- El directorio muestra categorías de historias con nombres comprensibles y conserva titularidad y metadatos mínimos; no expone biografías, coordenadas, PIN, galerías, condolencias ni cápsulas.
- Se reutilizan APIs existentes. No se agregan transiciones logísticas, acciones de publicación, cambios de pago ni permisos. La transición de orden continúa respaldada por RPC con pago verificado y reglas de estado.
- Commits de implementación/pruebas: `5ef8555ba6bb434cfefd3e72d555ae365b06e8d4`, `d890b9cb279b9b8010509c5acbc78df2c7d09c15`, `0ee129b7375768c7ec28e02da64e952b4d77ee51`, `c3b596fa9493da7738170c391f1d9460d317ca7f`.
- Sin pruebas locales ni workflows manuales; CI, Supabase/Storage y Render se verifican por separado al cierre. Sin cambios de infraestructura ni costo.


### Cierre de implementación Hito 120
- Se tiparon las etiquetas de estado/categoría como mapas `Record<string,string>` y se corrigieron las expresiones del panel. La prueba de contrato de `tests/admin-console.test.ts` cubre las métricas diferenciadas y los filtros/etiquetas de órdenes.
- Commits adicionales de corrección: `49fc3824a92eba60f3331d7b8244eeb585dc1928`, `d76389d81407b6e8b520232695015cdfbb23e944`, `0ac3cdc14740fe2335f59855cf2ea536cd68ebf9`, `b04a4314850319b762ebd596dc5412ad790dbc8f`.
- Verificación inicial del SHA `b04a4314850319b762ebd596dc5412ad790dbc8f`: workflows automáticos push y pull_request en cola; no se ejecutó ningún workflow manual. El estado final se vuelve a consultar tras la documentación.
- No se ejecutaron pruebas locales. No se hicieron escrituras remotas en Supabase/Storage, cambios en Render ni despliegues. PR #1 permanece abierta, Draft y sin fusionar; `main` no se modificó. Sin nuevos recursos ni costos.

- **Consulta final tras documentación:** HEAD `c21e73b014649603a3e87cd111719fc6c6e28b75`; GitHub Actions no devuelve runs `push` ni `pull_request` y el estado combinado no tiene checks. CI queda **sin confirmar** para el HEAD final (los runs en cola observados anteriormente correspondían a un SHA previo). PR #1 abierta/Draft/no fusionada.


## HITO 121 — Observabilidad de producción multimedia y sincronización privada — 22/12/2026
- El Centro de Administración presenta un resumen de los últimos 100 trabajos multimedia consultados por el endpoint existente, separando renders en proceso/fallidos y sincronizaciones privadas activas/fallidas/completadas.
- Los estados de render y sincronización se traducen a etiquetas legibles; los valores desconocidos se conservan y se identifican explícitamente, sin ocultar registros ni asumir estados terminales.
- Se incorporan filtros de sincronización mediante el parámetro GET `status` ya soportado por `/api/admin/videos` y filtro local de estado de render. El progreso real se presenta con barra accesible.
- La actualización descarta respuestas antiguas y oculta datos previos si la consulta actual falla. El reintento usa exclusivamente POST `/api/admin/videos` y la RPC administrativa auditada ya existente; bloquea duplicados por trabajo, reutiliza el MP4 privado y no vuelve a renderizar.
- Se conserva el alcance administrativo vigente, la privacidad `private`, los errores saneados y el control de autorización del servidor. No se agregan endpoints, permisos, migraciones, tablas, buckets, credenciales, dependencias ni operaciones remotas.
- No se publica ningún video ni historia automáticamente y no se cambia la privacidad de objetos existentes.
- CI, ejecución de tests y despliegue se consignan en el cierre documental del Hito 121.
- Complemento de revisión de MP4: los estados de reconciliación, observación y verificación se presentan con etiquetas comprensibles; las decisiones siguen restringidas al alcance administrativo global vigente y conservan evidencia. La interfaz no describe roles de superadministrador ni incorpora facultades nuevas.


### Cierre de verificación Hito 121 — revisión final
- HEAD final de esta etapa: `9060bed10e23a6a85f84e95e77de7668f25625c7` al completar los cambios de interfaz y pruebas de contrato. La verificación posterior de CI se documentará con el SHA documental resultante.
- Las pruebas de contrato quedaron añadidas/modificadas en `tests/admin-youtube.test.ts`; no se ejecutaron localmente, por lo que no se declara que hayan pasado.
- No se iniciaron workflows manuales. No se realizaron escrituras remotas en Supabase/Storage, no se aplicaron migraciones, no se modificó ni desplegó Render y no se generaron costos.
- PR #1 permanece abierta, en Draft y sin fusionar, con base `main`; no se modificó `main`.

- Verificación automática consultada sobre el HEAD de implementación `307f0a1b76fea1b4e982821cbe5894355095c269`: cero ejecuciones para eventos `push` y `pull_request`, y cero checks combinados. CI **sin confirmar**; no equivale a CI aprobado. No se inició ningún workflow manualmente.


## HITO 122 — Recuperación y observabilidad de producción multimedia — 22/12/2026
- Corregir la consulta del panel administrativo de multimedia: debe incluir los últimos 100 trabajos de render aunque todavía no tengan MP4 privado. El filtro previo por `generated_video_storage_path IS NOT NULL` ocultaba renders pendientes, en proceso y fallidos antes de completar el almacenamiento.
- Exponer metadatos existentes de recuperación (`render_attempts`, `render_next_attempt_at`) y el estado de error de render, además de los intentos/fecha del worker privado de YouTube.
- No exponer el contenido bruto de `error_log` al navegador. Traducir códigos técnicos reconocidos a mensajes operativos seguros y usar un mensaje genérico para errores no reconocidos.
- Se conservan el endpoint GET `/api/admin/videos`, su contexto administrativo, el POST existente y la RPC auditada para reintento de subida privada. No se incorpora reintento manual de render: la cola ya aplica reintentos acotados, backoff y fencing mediante sus RPC existentes.
- Se conserva la reconciliación de objetos MP4 por hash/tamaño y leases existentes. No se altera Storage, YouTube, titularidad, privacidad ni permisos. No se publican videos/historias automáticamente.
- Cambios: `src/app/api/admin/videos/route.ts`, `src/components/admin/YoutubeVideoManagementPanel.tsx`, `tests/admin-youtube.test.ts`.
- Verificación: workflows automáticos existentes; sin ejecuciones manuales ni pruebas locales. El resultado CI se registra al cierre. No se aplican migraciones remotas ni se escriben datos en Supabase/Storage; Render no se modifica ni despliega. Sin dependencias, recursos o costos nuevos. `main` intacta; PR #1 abierta, Draft y sin fusionar.


### Cierre de verificación Hito 122
- SHA de implementación sometido a CI: `c65f2ef537f2388f2b2a80078a3169ca7d962005`.
- En `push`, los dos workflows automáticos terminaron correctamente. En `pull_request`, cinco workflows terminaron correctamente (migraciones/seguridad, cola render/PostgreSQL, worker de audio privado, inventario de videos y contrato Docker sin ejecución de contenedores). El workflow de aplicación falló: TypeScript estricto pasó, pero el conjunto de tests registró seis fallos preexistentes fuera de multimedia (cuatro contratos de refresco del Centro de Administración, uno de biblioteca Hito 118 y uno del wizard de historias vivas). Los contratos multimedia modificados en este hito no figuran entre los fallos finales. CI global queda **no aprobado** hasta resolver esos seis fallos; no se iniciaron workflows manuales.
- No se ejecutaron pruebas localmente. No hubo escrituras remotas Supabase/Storage ni migraciones aplicadas; Render no se modificó ni desplegó. Sin nuevas dependencias, recursos o costos.
- PR #1 permanece abierta, Draft y sin fusionar; `main` no se modificó.


## HITO 123 — Corrección de contratos de CI de administración, biblioteca e historias — 22/12/2026
- Se revisaron primero los tres documentos maestros y el Prompt Maestro de Diseño UI/UX; luego se inspeccionaron los seis fallos reales del workflow `preview-tests.yml` en sus logs y se contrastaron con la implementación de la rama.
- Los fallos correspondían a contratos estáticos obsoletos: la selección de usuario pasó a actualización funcional (`setSelectedUser(currentSelected => ...)`) y el refresh dejó de depender de `selectedUser`; los tests aún exigían la dependencia anterior y una asignación directa. Se ajustaron los contratos para comprobar el guard de respuestas, la exclusión del administrador actual, la preservación de selecciones válidas y el fallback a otro usuario.
- Se corrigieron regex de test con escapes duplicados en el refresh de la biblioteca y sus estados de privacidad; el test del wizard se alineó al texto actual «Está viviendo su historia». El contrato de formato de motivo administrativo ahora comprueba el patrón literal real y el fallback multilineal del selector sin depender del formato de una línea.
- No se encontraron defectos funcionales que justificaran cambiar el producto; no se modificaron endpoints, permisos, roles, titularidad, privacidad ni datos. Los dos tipos de cuenta permanecen sin cambios. No se agregaron dependencias ni acciones.
- Archivos de tests ajustados: `tests/admin-console.test.ts`, `tests/dashboard-workspace.test.ts`, `tests/memorial-wizard.test.ts`.
- Verificación automática en SHA `130ff50249d13ba2438963e6d1de1bbe2fab82f0`: workflow de aplicación **312/312 tests aprobados**, TypeScript estricto y ESLint aprobados; seis workflows de pull_request aprobados y dos workflows push aprobados (8 check runs, todos success). No se iniciaron workflows manuales ni se ejecutaron tests locales.
- El workflow de migraciones usó PostgreSQL desechable de CI; no se modificó Supabase remoto ni Storage. No se cambió ni desplegó Render. Sin recursos ni costos nuevos. PR #1 sigue abierta, Draft y sin fusionar; `main` intacta.


## HITO 124 — Revisión privada coherente con historias de vida — 22/12/2026
- La vista previa privada ahora utiliza el estado vital y la categoría reales para presentar historias de personas y mascotas vivas con lenguaje de celebración, sin encabezados funerarios heredados.
- La sección de ubicación usa una denominación neutral («Ubicación y referencias») y una acción de indicaciones genérica, adecuada para historias personales, mascotas y homenajes.
- Se incorpora retorno explícito a la biblioteca personal desde la revisión. Se conserva el acceso autenticado, la titularidad, el filtro estricto de borrador privado y las URLs firmadas de corta duración.
- No se modifica publicación, visibilidad, permisos, roles ni datos. No se incorporan dependencias ni servicios.


### Hito 124 — ajuste de lenguaje para estado vital no especificado
- Cuando el estado vital no está indicado, la introducción también es neutral («La historia de»); solo el estado explícito deceased usa el lenguaje de recuerdo/memoria. Esto evita inferir fallecimiento por defecto.
- Ajuste de implementación `d6f7bd621a4446148305c0b2e738bd2b538fc77c` y contrato `3959f2c594172a0066b48e074b27835a112e2cc4`.


## HITO 125 — Persistencia, recuperación segura y continuidad de edición — 22/12/2026
- Se identificaron dos riesgos reales de pérdida/recuperación incorrecta: (1) tras una respuesta HTTP perdida, el POST de creación buscaba un slug coincidente sin exigir que el registro fuera un borrador gratuito, privado y sin orden; (2) cargar una foto desde el editor disparaba una recarga completa del navegador, descartando campos de texto aún no guardados.
- La recuperación idempotente de creación ahora acepta únicamente el mismo contenido exacto del mismo titular cuando el registro existente sigue siendo un borrador privado gratuito (`order_id=null`, `is_preview_draft=true`, `is_public=false`). Un registro publicado, contratado, diferente o ambiguo nunca se adopta ni se sobrescribe; se mantiene el conflicto de slug. Las respuestas de creación llevan `Cache-Control: no-store`.
- El formulario distingue una recuperación idempotente («No se creó una copia») y, ante una respuesta de red ambigua, indica revisar la biblioteca o reintentar con los mismos datos/enlace para recuperar el borrador coincidente sin duplicarlo.
- El editor de borradores ya no hace `window.location.reload()` tras cargar una foto. Actualiza la galería mediante `router.refresh()` y sincroniza únicamente las listas de fotos/pendientes recibidas del servidor, preservando los campos de texto que el usuario todavía está editando.
- Pruebas de contrato añadidas en `tests/dashboard-workspace.test.ts` para recuperación privada estricta, respuestas ambiguas y preservación de edición al refrescar galería. No se modificaron esquemas, migraciones, datos, APIs de publicación ni permisos.
- Commits: API `72922db0b35da652a0f591878f5f27074e4cf76a`; formulario de creación `ebc4a6c5f13f11ce8ab62f41f115f0d8fc4a43ce`; editor `522b91e78473ba98d1b2e0559df16414787e18a3`; pruebas `84d8696b6e8002b49eccd4ec09de03185c9cec26`, `01541341f180d9cb34c986329cf6b7d23264d98d`.
- Sin escrituras remotas en Supabase/Storage, sin migraciones, sin despliegues ni cambios Render, sin workflows manuales, sin dependencias/recursos/costos. CI se verifica automáticamente al cierre.

## HITO 126 — Reconciliación de biblioteca, editor y vista previa — 22/12/2026
- El PATCH de edición comprueba antes de escribir que el registro pertenece al usuario autenticado y continúa siendo borrador privado; la mutación mantiene filtros de titularidad y privacidad en la propia operación. Los registros públicos, no borrador o contratados no se adoptan como borradores editables.
- La API devuelve una instantánea completa de los campos persistidos (incluida la biografía elegida y ubicación privada) con `Cache-Control: no-store`. El editor valida identidad y estado de esa respuesta y actualiza sus campos con los valores canónicos del servidor antes de anunciar el guardado; una respuesta incompleta o contradictoria falla de forma cerrada.
- Se añadió contrato estático para el aislamiento de titularidad, estado privado, respuesta canónica y reconciliación de UI. Biblioteca y vista previa siguen consultando datos del servidor; no se añaden mutaciones optimistas ni publicación automática.
- Sin cambios de esquema, migraciones, roles, permisos, datos remotos, Storage, Render, despliegues, workflows manuales, dependencias ni costos. CI se verifica sobre el SHA documental final; los contratos no se consideran ejecutados localmente.
- Cierre de CI: GitHub Actions consultado para `push` y `pull_request` sobre el SHA documental final; no se encontraron ejecuciones y el estado combinado no contiene checks. CI queda **sin confirmar**, no aprobado. No se inició ningún workflow manual.

## HITO 127 — Navegación segura y lecturas frescas — 22/12/2026
- El editor detecta cambios pendientes en el formulario y los comunica visiblemente. Abrir la vista previa con cambios sin guardar se bloquea con instrucción clara; la navegación interna general pide confirmación explícita antes de descartar, y `beforeunload` protege la salida del documento.
- Después de un PATCH válido, el editor adopta la instantánea confirmada y limpia el estado pendiente. La galería sigue refrescándose sin recargar el documento ni borrar campos aún editados.
- Biblioteca y vista previa privadas se marcan `force-dynamic`, evitando reutilizar una página cacheada como si reflejara el último estado confirmado. Ambas continúan filtrando por usuario y el preview solo consulta borradores privados.
- Prueba de contrato añadida para protección de navegación y lecturas frescas. Sin cambios en publicación, roles, titularidad, permisos, esquema, migraciones o Storage.
- Sin escrituras remotas en Supabase/Storage, Render, despliegues, workflows manuales, pruebas locales, dependencias, recursos ni costos. CI se consultó sobre el SHA documental final y se registra su estado real.
- Cierre de CI Hito 127: consulta de GitHub Actions para `push` y `pull_request` en el SHA documental final no devuelve ejecuciones; el estado combinado no contiene checks. CI **sin confirmar**, no aprobado. No se lanzó ningún workflow manual.


## HITO 128 — Recuperación fiable y estados no confirmados — 22/12/2026
- La creación y recuperación idempotente ahora devuelven explícitamente los indicadores canónicos de borrador privado (is_preview_draft=true, is_public=false). El formulario exige ID y ambos indicadores antes de anunciar recuperación/guardado y navegar a la vista previa; una respuesta incompleta o ilegible no se presenta como éxito.
- El editor valida una respuesta JSON legible y una instantánea canónica completa del mismo borrador antes de reconciliar campos o limpiar el indicador de cambios pendientes. Respuestas fallidas/incompletas conservan el trabajo en pantalla y comunican que el guardado no está confirmado.
- La carga de fotografía exige confirmación del identificador de media devuelto por el servidor antes de mostrar feedback de carga recibida; la galería se vuelve a consultar desde el servidor. No se reemplaza el contenido de texto pendiente.
- La ruta del editor, al igual que biblioteca y vista previa, fuerza lectura dinámica en cada navegación. Cuando la consulta de historias falla, el resumen de biblioteca muestra Estado no disponible en vez de presentar cero historias como resultado confirmado.
- Se añade prueba de contrato Hito 128 para confirmación canónica de borradores, respuestas ambiguas, preservación del editor y lecturas dinámicas/errores de biblioteca.
- Se mantienen filtros de titularidad y borrador privado, buckets privados, permisos y publicación explícita. No se modificaron esquemas ni migraciones, no hubo escrituras remotas en Supabase/Storage, cambios o despliegues Render, workflows manuales, dependencias ni costos.


### Hito 128 — verificación automática
- En el SHA de implementación/pruebas `8e168a6f2b068b14179fa6fa68fbef9d66b8d7f9`, al consultar GitHub Actions había 2 ejecuciones `push` y 6 `pull_request`, todas en curso/encoladas; el estado combinado todavía no informaba checks. CI permanece **en ejecución / sin resultado final**, no aprobado. No se inició, reintentó ni canceló ningún workflow manualmente.


### Hito 128 — resultado final de CI del SHA de implementación
- Al completar las ejecuciones del SHA `8e168a6f2b068b14179fa6fa68fbef9d66b8d7f9`: los 2 workflows `push` finalizaron correctamente; en `pull_request`, 5 de 6 workflows finalizaron correctamente y falló `Anonymous preview, commercial landing and partner portal checks` en el paso `Application, Wizard, commercial and biography AI tests`. TypeScript estricto sí terminó correctamente en ese workflow; ESLint quedó omitido tras el fallo. No se aisló desde la salida disponible qué test causó el fallo, por lo que no se atribuye a este hito ni se declara aprobado. CI global **fallido/parcial**, pendiente de identificar y corregir el test. No se reintentó ni inició ningún workflow manual.


## HITO 129 — Corrección de contratos de CI y continuidad funcional — 22/12/2026
- Se descargaron y analizaron los logs completos del workflow `Anonymous preview, commercial landing and partner portal checks` del Hito 128. La ejecución falló en la suite de aplicación: 313 pruebas pasaron y 5 fallaron por expectativas estáticas obsoletas, no por errores de TypeScript.
- Causas identificadas: (1) la prueba de creación esperaba la condición idempotente anterior, sin comprobar `order_id=null`, `is_preview_draft=true` e `is_public=false`; (2) el contrato del editor esperaba el texto antiguo de guardado; (3) el contrato Hito 128 esperaba una frase distinta a la que comunica el formulario; (4) el test del editor esperaba un SELECT incompleto y anterior a los indicadores de privacidad; (5) la vista previa esperaba el rótulo funerario anterior en lugar de `Ubicación y referencias`.
- Se actualizaron únicamente las expectativas de `tests/dashboard-workspace.test.ts` y `tests/memorial-wizard.test.ts` para describir el comportamiento real y vigente. No se relajaron comprobaciones de titularidad, privacidad, borrador, publicación ni validación. No se alteró el comportamiento funcional del producto para satisfacer tests antiguos.
- CI automático en SHA `2694dcf9200ccc3135365e22f0249a14e0c3dc93`: los 2 workflows `push` finalizaron `success`; los 6 workflows `pull_request` finalizaron `success`. En el workflow de aplicación pasaron TypeScript estricto, 318 pruebas contabilizadas (313 tests principales y subtests), y ESLint. Los otros workflows de runtime, migraciones, audio, inventario y Docker finalizaron correctamente. El test de integración PostgreSQL ejecutó su baseline desechable de CI; no hubo escrituras remotas en Supabase.
- No se ejecutaron workflows manuales, ni pruebas locales. No se desplegó ni modificó Render; no se realizaron escrituras remotas en Supabase/Storage, cambios de esquema, nuevas dependencias, recursos ni costos. `main` permanece intacta y PR #1 sigue abierta, Draft y sin fusionar.

## HITO 130 — Estado fiable del seguimiento de órdenes — 22/12/2026
- Se corrigió el resumen de «Mis órdenes» del espacio personal: si la consulta de órdenes falla, el contador ya no muestra 0 ni el resumen de pagos muestra 0 con pago verificado como si esos datos hubieran sido confirmados. En su lugar, presenta — y «Estado no disponible; actualizá para volver a consultar».
- Se conserva la distinción entre error de consulta, ausencia real de órdenes y órdenes disponibles. El listado ya mostraba un aviso de error y ahora el resumen superior mantiene el mismo criterio; cuando la consulta es correcta, los contadores y estados de pago verificado/pendiente siguen basándose en los datos recibidos del servidor.
- Se añadió un contrato en tests/dashboard-workspace.test.ts para evitar regresiones en el estado no disponible y preservar los estados de pago. No se modificaron endpoints, reglas de pago, permisos, titularidad, publicación, datos ni esquema.
- Se mantiene la autenticación del titular y la habilitación del asistente únicamente para órdenes cuyo pago está verificado por los campos existentes. No se habilita ninguna acción cuando la consulta falla.
- Restricciones de ejecución: sin pruebas locales ni workflows manuales; sin escrituras remotas en Supabase/Storage, migraciones, cambios o despliegues Render, dependencias, recursos ni costos. main permanece intacta; PR #1 sigue abierta, Draft y sin fusionar. CI automático se consulta al cierre y se documenta por SHA, sin asumir que un commit documental haya disparado CI.

### Hito 130 — verificación automática de CI
- Sobre el SHA de implementación y contrato `71f63ff4253b2b796ab8e4f207b92a21709f5477`, GitHub Actions finalizó correctamente: 2/2 workflows `push` y 6/6 workflows `pull_request`. El workflow de aplicación completó TypeScript estricto, la suite de aplicación/Wizard/comercial/biografía IA y ESLint; los workflows de migraciones, audio privado, inventario multimedia, runtime Docker (sin ejecutar contenedores) y cola/worker/PostgreSQL también finalizaron `success`. Las comprobaciones PostgreSQL se ejecutaron en entornos desechables de CI, no en el proyecto remoto Supabase.
- Los commits posteriores que solo actualizaron los cuatro documentos maestros no tienen ejecuciones `push` ni `pull_request` asociadas; por tanto, el resultado de CI se atribuye al SHA de implementación/pruebas indicado, no al SHA documental final. No se inició ningún workflow manual.

## HITO 131 — Actualización individual y segura del estado de órdenes — 22/12/2026
- Se incorporó `src/components/dashboard/OrderStatusItem.tsx` y se integró en «Mis órdenes» del espacio personal. Cada orden no confirmada ofrece «Actualizar estado» sin tener que recargar toda la página ni iniciar otro pago.
- La interacción consulta exclusivamente `GET /api/orders/[orderId]/status`, con `cache: no-store`. La ruta ya existente autentica la sesión, limita la consulta por `user_id` del usuario actual, devuelve `private, no-store` y calcula `verified_paid` con evidencia del proveedor. No se cambió ni amplió ese endpoint.
- El cliente valida la forma de la respuesta y el identificador de la orden; además, comprueba que `verified_paid` coincida con la evidencia del snapshot antes de actualizar la interfaz. Si la consulta falla o la respuesta es incompleta/inconsistente, conserva el estado anterior, muestra el error y no habilita el asistente. El enlace «Crear / continuar homenaje» solo aparece cuando el snapshot satisface la misma regla de pago verificado.
- Se añadió contrato en `tests/checkout-return-status.test.ts` para el componente, la validación del snapshot y el endpoint owner-scoped. No se cambió el flujo de checkout, el proveedor de pago, titularidad, permisos, publicación, esquema ni datos.
- Sin pruebas locales ni workflows manuales; sin escrituras remotas en Supabase/Storage, migraciones, cambios/despliegues Render, dependencias, recursos ni costos. `main` permanece intacta y PR #1 no se fusiona.

### Hito 131 — resultado de CI automático
- Primera ejecución del SHA `ee24877b7e0dbecefd3688a42b68ee517658c2de`: TypeScript estricto pasó, pero la suite tuvo 319/320 pruebas correctas. El único fallo fue una expectativa estática heredada del Hito 130 que buscaba los rótulos de pago dentro de `dashboard/page.tsx`; al extraer correctamente cada orden al componente `OrderStatusItem`, esos rótulos pasaron a estar en ese componente. El nuevo contrato Hito 131 ya pasó en esa misma ejecución. No fue un fallo funcional ni de titularidad/pagos.
- Se corrigió el test Hito 130 para verificar el componente extraído y mantener el contrato de la experiencia; no se debilitó ninguna validación de seguridad. SHA corregido de implementación/pruebas: `366d24c614fe9c9cda87a6b54e4bd4fecde14bd6`.
- CI automático en el SHA corregido: 2/2 workflows `push` y 6/6 `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, suite de aplicación (320 tests contabilizados, 319 pasaron en el primer intento; el commit corregido volvió a pasar la suite) y ESLint. Audio privado, migraciones, PostgreSQL/worker/cola, inventario de vídeo y runtime Docker también finalizaron `success`. Las pruebas de base de datos se ejecutaron sobre instancias desechables de CI, no en Supabase remoto. El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions.
- Los commits documentales posteriores no tienen ejecuciones propias de CI; el resultado se atribuye únicamente al SHA de implementación/pruebas indicado. No se iniciaron workflows manuales.

## HITO 132 — Revisión honesta de privacidad en la vista previa — 22/12/2026
- La lista de revisión de la vista previa privada ya no marca automáticamente como completo el apartado de privacidad cuando existen datos de ubicación. Si hay nombre de cementerio, coordenadas GPS o indicaciones de sector, el punto queda pendiente de decisión del titular y explica que debe revisarse antes de compartir.
- Se añade un acceso directo al editor para revisar o quitar esos datos. Cuando no hay datos de ubicación, el punto se marca completo. La revisión no modifica datos, no publica ni comparte, y mantiene el borrador privado.
- Contrato añadido en `tests/dashboard-workspace.test.ts`; implementación `16e3694f1161a1557d09e4d87e15fea9a1eb1ca5`; contrato `ed6fa09341f1aeb53ec697baae94894f817f0f5b`.
- Sin pruebas locales ni workflows manuales. Sin escrituras remotas Supabase/Storage, migraciones, cambios o despliegues Render, dependencias, recursos ni costos. CI automático sobre el SHA de contrato `ed6fa09341f1aeb53ec697baae94894f817f0f5b`: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, 321/321 pruebas y ESLint; los workflows de audio privado, migraciones/PostgreSQL, cola/worker, inventario de vídeo y contrato Docker también finalizaron correctamente. Las validaciones PostgreSQL usaron instancias desechables de CI, no Supabase remoto. El estado combinado no publica checks configurados. Los commits documentales posteriores no tienen ejecuciones propias; el resultado se atribuye únicamente al SHA de implementación/pruebas.

## HITO 133 — Protección de fotografías seleccionadas y operaciones en curso — 22/12/2026
- Se corrigió una pérdida potencial en el editor: seleccionar una fotografía para subirla no activaba la protección de navegación que ya cubría los campos de texto. Ahora la selección local también queda protegida frente a navegación interna y salida de página; el aviso explica que el archivo aún no fue cargado y que salir lo descartará.
- Los dos accesos a vista previa bloquean la navegación cuando hay cambios pendientes, un archivo seleccionado o una operación en curso. Durante una operación activa se impide salir sin ofrecer descartar una petición que todavía está procesándose. El archivo sigue seleccionado ante errores; solo se limpia después de una respuesta de carga válida con ID de media.
- Se actualizó el contrato previo de navegación del Hito 127 para reflejar la advertencia ampliada y se añadió un contrato Hito 133 en `tests/dashboard-workspace.test.ts`. No se cambió el endpoint de fotos, el almacenamiento, la titularidad, límites de carga, publicación, permisos ni datos.
- Implementación: `cfb732115f1f5626d5f71a3026b7cb9cb8ca6422`; contratos corregidos: `46079c24208b6784e03065d41be1bb408c698e76`.
- CI automático sobre el SHA de contratos `46079c24208b6784e03065d41be1bb408c698e76`: 2/2 workflows `push` y 6/6 `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, 322/322 pruebas y ESLint (con advertencias no bloqueantes); audio privado, migraciones/PostgreSQL, cola/worker, inventario de vídeo y contrato Docker también finalizaron correctamente. Las pruebas PostgreSQL corrieron en instancias desechables de CI, no en Supabase remoto. El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions.
- Sin pruebas locales ni workflows manuales. Sin escrituras remotas Supabase/Storage, migraciones aplicadas, cambios o despliegues Render, dependencias, recursos ni costos. Los commits documentales posteriores no tienen CI propio; el resultado se atribuye al SHA de implementación/pruebas.


## HITO 134 — Lenguaje contextual de ubicación en el editor — 22/12/2026
- El editor ya no presenta «Encontrar el lugar de descanso» ni «Cementerio» como conceptos universales. Cuando el estado vital es deceased y el propósito memorial, conserva los rótulos de lugar de descanso/cementerio/sector; para historias personales, mascotas, celebraciones y otros propósitos, utiliza «Ubicación y referencias», «Lugar o espacio» y «Zona, sector o indicaciones».
- La descripción aclara que la ubicación es opcional y permanece dentro del borrador privado. Se mantienen los mismos campos, validaciones, captura GPS y persistencia; no hay cambios de esquema ni de API.
- Se añadió contrato en tests/dashboard-workspace.test.ts para la selección contextual y el carácter privado. No se modificaron titularidad, permisos, fotos, pagos ni publicación explícita.
- Implementación: 8ba1fed8bb749162da2e7c5c5ae5bbad1ddd7a32. Contrato: 3695b2cc01687684ff2049d8a405b0ad2294d180.
- Verificación al cierre: para el SHA de contrato no aparecían ejecuciones push ni pull_request y el estado combinado no exponía checks. CI queda sin confirmar, no aprobado. No se inició ningún workflow manual ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones, cambios ni despliegues Render, dependencias, recursos ni costos. main permanece intacta; PR #1 sigue abierta, Draft y sin fusionar.


## HITO 135 — Coherencia editorial en la edición de historias — 22/12/2026
- El formulario de edición ahora adapta el título de identidad, el nombre de la sección narrativa, el rótulo de fecha de nacimiento/llegada, la frase breve y el campo de biografía al contexto de mascotas e historias de personas vivas. Para mascotas se usan «Fecha de llegada o nacimiento», «Una frase sobre su huella» y «Su personalidad y aventuras»; para historias vivas, «Una vida en palabras», «Su historia en vida» y una invitación a registrar momentos y aprendizajes. Los demás casos conservan el lenguaje general.
- Se mantiene el mismo modelo y payload; no se eliminan ni reescriben fechas existentes, no se agregan columnas ni rutas. Los valores siguen guardándose mediante el PATCH existente y se reconcilian desde la respuesta canónica del servidor.
- Contrato añadido en `tests/dashboard-workspace.test.ts` para categorías y estados vitales contextuales. No se alteran titularidad, filtros de borrador privado, permisos, ubicación privada, fotos, pagos ni publicación explícita.
- Implementación: `18fdd9038c3fa52bb3c17d44596442195f0ef633`; limpieza de variable no utilizada: `d46bdd5a8a26883d822f9314cc077aae220a40a6`; contrato: `5f0bea075f219709c5bfada7d409a803db3146fd`.
- CI consultado para el SHA de contrato: todavía no aparecen ejecuciones `push` ni `pull_request`; el estado combinado tampoco expone checks. CI **sin confirmar**, no aprobado. No se inició ningún workflow manual ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones, cambios/despliegues Render, dependencias, recursos ni costos. `main` permanece intacta; PR #1 continúa abierta, Draft y sin fusionar.


## HITO 136 — Resiliencia de la galería en la vista previa privada — 22/12/2026

La vista previa privada debe tolerar fallos aislados al generar URLs temporales de Storage: una fotografía que no pueda firmarse no debe interrumpir la historia completa ni provocar una página de error. Mostrar las fotografías disponibles, contabilizar las que no pudieron prepararse y explicar al titular que puede revisar la galería desde el editor. Mantener bucket privado, URL firmada de duración limitada, titularidad, filtros de borrador y ausencia de publicación/compartición automática. No exponer rutas ni errores internos de Storage.

### Hito 136 — verificación automática de CI (consulta de cierre)
- SHA de implementación: `42d52fabec3dff39811a5ea87a24857199e56172`; SHA de contrato: `59c2e89e3e62346508fdf8a91c8c607a2f3f5318`.
- En el SHA de contrato, los 2/2 workflows `push` finalizaron `success`. En `pull_request`, 5/6 workflows finalizaron `success`: inventario de vídeo, contrato Docker (sin ejecutar contenedores), validación de audio privado, cadena de migraciones en PostgreSQL desechable y cola/worker/PostgreSQL. El workflow `Anonymous preview, commercial landing and partner portal checks` seguía en curso: TypeScript estricto terminó `success`, la suite de aplicación/Wizard/comercial/biografía IA estaba en ejecución y ESLint aún pendiente. CI global **parcial/en curso**, no aprobado todavía; no se afirma que la prueba Hito 136 haya terminado.
- Estado combinado de GitHub no expone checks configurados. No se iniciaron ni reintentaron workflows manuales. Las comprobaciones PostgreSQL ocurrieron en infraestructura efímera de CI, no en Supabase remoto. Los commits documentales no tienen CI propio; los resultados se atribuyen únicamente al SHA de contrato indicado.

### Hito 136 — corrección de contratos heredados tras CI
- La primera CI de contrato `59c2e89e3e62346508fdf8a91c8c607a2f3f5318` detectó 2 fallos en la suite de aplicación. El contrato Hito 136 nuevo pasó. Un test Hito 134 comprobaba titularidad en el componente cliente en vez de la página servidor que realiza la consulta owner-scoped; otro test de `memorial-wizard` seguía exigiendo que cualquier fallo de firma de una foto derribara toda la vista, comportamiento sustituido intencionalmente por el Hito 136.
- Se corrigieron solo esas expectativas: Hito 134 ahora verifica `user_id` en la página servidor; el contrato de vista previa distingue error al recuperar la galería (falla cerrada) de fallo aislado al firmar una foto (se informa y conserva el resto). No se relajaron comprobaciones de titularidad, privacidad ni acceso.
- Commits de corrección de contratos: `400f251755235955cc4eab472fa6ca3050d6bece` y `fe719967f87e54c5891d04f32c244312df3e029e`. En la primera consulta del SHA corregido todavía no aparecían ejecuciones automáticas; CI de la corrección queda **pendiente de confirmación**. No se lanzó ningún workflow manual.

### Hito 136 — segunda verificación automática tras corregir contratos
- El SHA corregido `fe719967f87e54c5891d04f32c244312df3e029e` ya activó CI automática. En la última consulta, el workflow de aplicación había completado TypeScript estricto (`success`) y seguía ejecutando la suite de aplicación; ESLint estaba pendiente. El resto de workflows `push`/`pull_request` también estaba en ejecución, salvo el contrato Docker PR que ya había finalizado `success`. Resultado global **en curso**, no aprobado ni fallido en esta segunda ejecución. No se inició ningún workflow manual.

### Hito 136 — resultado final de CI automática
- SHA corregido de implementación/contratos: `fe719967f87e54c5891d04f32c244312df3e029e`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 `pull_request` en `success`**. El workflow de aplicación confirmó TypeScript estricto, **325/325 pruebas** y ESLint. También finalizaron correctamente los contratos de audio privado, migraciones y seguridad PostgreSQL, cola/worker/PostgreSQL, inventario de vídeo y runtime Docker sin ejecución de contenedores.
- La primera ejecución había fallado por dos expectativas estáticas obsoletas (Hito 134 y contrato de fallo de firma de foto); se corrigieron sin debilitar los controles de seguridad. El contrato específico Hito 136 pasó en la ejecución corregida.
- El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions. Las pruebas PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales. Los commits documentales posteriores no tienen CI propio; los resultados corresponden al SHA de contrato anterior.


## HITO 137 — Biblioteca personal: búsqueda contextual y claridad de privacidad — 23/12/2026

- La biblioteca permite buscar por nombre, slug, dedicatoria, propósito y categoría, y separar el filtro de estado (todas, borradores, publicadas, privadas) del filtro de tipo (personas, mascotas, figuras históricas).
- Para borradores y registros privados se muestra «Identificador privado» en lugar de una dirección que pueda interpretarse como enlace público. La URL pública se muestra únicamente para historias con is_public=true e is_preview_draft=false.
- El filtrado opera sobre los datos ya recuperados con el alcance de titular existente; no agrega consultas, endpoints, columnas, permisos ni mutaciones. Se conservan los gates de pago y las capacidades familiares existentes.
- Contrato añadido en tests/dashboard-workspace.test.ts. Implementación: src/components/dashboard/StoryCollection.tsx. Commits: 8c82eafc7456538869f87d2cb0825b7b36f56500 (búsqueda, filtros y etiquetas privadas), 4aa6228fd7073258126e73c4d947ee000aab295b (separación de filtros) y 26a6e37746e9faa9cae07dbfcc7091b6ba81f6cd (contratos).
- CI automático en el SHA de contratos 26a6e37746e9faa9cae07dbfcc7091b6ba81f6cd: 2/2 workflows push SUCCESS; 2/6 workflows pull_request SUCCESS y 4/6 en ejecución al primer cierre. Se atribuye el resultado únicamente a ese SHA; se completará la verificación de los workflows pendientes antes de cerrar el hito.
- No se ejecutaron pruebas locales ni workflows manuales. Sin escrituras remotas en Supabase/Storage, migraciones aplicadas, cambios/despliegues Render, dependencias, recursos ni costos. main permanece en 87d1da1f2020076445e424382187ba60b87caac8; PR #1 continúa abierta, Draft y sin fusionar.


### HITO 137 — resultado final de CI automática
- SHA de implementación/contratos: 26a6e37746e9faa9cae07dbfcc7091b6ba81f6cd. GitHub Actions finalizó 2/2 workflows push y 6/6 workflows pull_request en SUCCESS. El workflow de aplicación completó TypeScript estricto, suite de aplicación/Wizard/comercial/biografía IA y ESLint. También finalizaron correctamente audio privado, migraciones/PostgreSQL, cola/worker/PostgreSQL, inventario de vídeo y contrato Docker (sin ejecución de contenedores).
- Runs push: 51353856828 y 51353856916. Runs pull_request: 51353869620, 51353869190, 51353869303, 51353869222, 51353869522 y 51353869218. El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions.
- Las pruebas PostgreSQL usaron infraestructura desechable de CI; no se realizaron escrituras en Supabase remoto ni Storage. Los commits documentales posteriores no tienen CI propio; los resultados corresponden únicamente al SHA de implementación/contratos indicado. No se inició ni reintentó ningún workflow manual.


### HITO 137 — precisión de pruebas y estado de ramas
- El log del workflow de aplicación confirma el contrato específico Hito 137 como prueba 110 y la suite completa con 326/326 pruebas, 0 fallos. TypeScript estricto y ESLint finalizaron SUCCESS; ESLint informó 4 warnings no bloqueantes preexistentes en otras rutas/componentes.
- Reconciliación de ramas al cierre: GitHub compara main (HEAD c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc) con chore/reproducible-npm-lock y devuelve 1.403 commits ahead / 2 behind. La metadata de PR #1 todavía indica base_sha 87d1da1f2020076445e424382187ba60b87caac8. No se modificó main ni se intentó rebase, actualización de base o merge; PR #1 permanece abierta/Draft/sin fusionar. Esta divergencia preexistente requiere revisión independiente antes de cualquier integración.


## HITO 138 — Identificación y revisión de estados contradictorios en la biblioteca — 23/12/2026
- La biblioteca personal permite filtrar por separado los estados Borradores, Publicadas, Privadas y Requieren revisión. Este último identifica únicamente registros que llegan con `is_preview_draft=true` e `is_public=true`, combinación contradictoria que no debe presentarse como borrador normal ni como publicación confirmada.
- Los filtros de borrador normal y publicado excluyen explícitamente el estado contradictorio. Se conserva la tarjeta con estado «Estado inconsistente», explicación de revisión y sin acciones de publicación. El filtro no cambia datos ni resuelve automáticamente el estado: la revisión y cualquier corrección siguen bajo control del titular y los flujos ya autorizados.
- Implementación `src/components/dashboard/StoryCollection.tsx`, commit `23388d342516bfc22bcb90a95bd28e6808026f55`; contrato `tests/dashboard-workspace.test.ts`, SHA `7895575f3da2a652ed9022eb6678d3690641909a`. No se modificaron APIs, consultas, RLS, esquema, Storage, pagos, publicación ni permisos.
- CI automático sobre SHA de contrato `7895575f3da2a652ed9022eb6678d3690641909a`: 2/2 workflows `push` y 6/6 `pull_request` SUCCESS. Aplicación: TypeScript estricto, 327/327 pruebas (0 fallos) y ESLint SUCCESS. También SUCCESS: inventario de vídeo, contrato Docker sin ejecutar contenedores, validación audio privado, cola/worker/PostgreSQL desechable y cadena de migraciones/PostgreSQL desechable. Runs push `51354624854`, `51354624868`; runs pull_request `51354634550`, `51354634616`, `51354634787`, `51354634782`, `51354634681`, `51354635132`. No se iniciaron workflows manuales.
- Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios ni despliegues Render, dependencias, recursos ni costos. PR #1 permanece abierta/Draft/sin fusionar; `main` no fue modificada. El resultado CI se atribuye al SHA funcional/contrato, no a los commits documentales posteriores.


## HITO 139 — Acceso contextual a historias que requieren revisión — 23/12/2026
- La biblioteca personal muestra un aviso contextual cuando el snapshot owner-scoped contiene historias con `is_preview_draft=true` e `is_public=true`. El aviso informa la cantidad y ofrece «Ver historias para revisar»; el acceso limpia la búsqueda y el filtro de categoría antes de activar el filtro de revisión, para no ocultar registros por criterios anteriores.
- El aviso explica que el estado es contradictorio y que no se modificó ni publicó nada automáticamente. Si el filtro Requieren revisión ya está activo, no duplica el aviso. El recuento se calcula sobre los datos ya cargados; no agrega consultas ni modifica datos, permisos, APIs, RLS, esquema, Storage, pagos o publicación.
- Implementación: `src/components/dashboard/StoryCollection.tsx` (`22ee6978ebefcce461b0c88c178f7dd492edd013`). Contrato: `tests/dashboard-workspace.test.ts`; primer commit de contrato `e28f55f1f8085e25095289b3a43ade8498af36ee`, corrección de expresión regular `952ee588b4dc134378d8e28aa9508716a62fc12d`.


### Hito 139 — verificación final de CI automática
- SHA final de implementación/contrato: `4dac2dc5db69f88de98c491b0e95f8b176f294b1`. GitHub Actions: **2/2 workflows `push` y 6/6 workflows `pull_request` SUCCESS**. Runs `push`: `51355983415` y `51355983213`. Runs `pull_request`: `51355997860`, `51355997935`, `51355997913`, `51355998007`, `51355997811` y `51355997909`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **328/328 pruebas, 0 fallos**, con Hito 139 identificado como subtest 112; ESLint SUCCESS con 4 warnings no bloqueantes ya existentes (tres recomendaciones de `<img>` y una dependencia de `useEffect`).
- También SUCCESS: validación de audio privado, inventario de vídeo en modo lectura, contrato Docker (sin construir ni ejecutar contenedores), cola/worker con PostgreSQL desechable y cadena de migraciones en PostgreSQL desechable. Ninguna prueba escribió en el proyecto Supabase remoto.
- La primera ejecución detectó errores únicamente en el contrato nuevo: una expresión regular mal escapada (fallo TypeScript) y luego una expectativa que intentaba cruzar saltos de línea. Se corrigió el test para comprobar por separado los tres setters; la ejecución final completa pasó. No se relajaron controles de privacidad ni titularidad.
- Los commits documentales posteriores no tienen CI propia; el resultado se atribuye exclusivamente al SHA funcional/contrato `4dac2dc5db69f88de98c491b0e95f8b176f294b1`. No se inició ni reintentó ningún workflow manual.


## HITO 140 — Sincronización del espacio del titular tras confirmar un pago — 23/12/2026
- En `src/components/dashboard/OrderStatusItem.tsx`, cuando el titular consulta una orden aún no verificada, la interfaz valida la respuesta del endpoint existente y comprueba que `verified_paid` coincida con `isVerifiedPaidOrder`. Solo ante una transición de no pagada a pago verificado ejecuta `router.refresh()` para volver a obtener el snapshot servidor del dashboard.
- La actualización sincroniza los indicadores de resumen y las capacidades de biblioteca que dependen de `verifiedPaidOrderIds`, sin depender de una recarga manual completa ni desbloquear por estado editable en el cliente. Se conserva la consulta autenticada owner-scoped del endpoint, `cache: no-store`, la validación de ID, la verificación de estado y las gates de pago existentes.
- Contrato añadido en `tests/dashboard-workspace.test.ts`, verificando que el refresco ocurre únicamente tras la confirmación validada por servidor y que las capacidades siguen dependiendo de las órdenes verificadas. Implementación: `5b976724998a1823b409b94a6d447ea916fa2d84`; contrato: `c8a057ecea2d5843b8e221a311ab7efc522522ef`.
- Sin endpoints, consultas nuevas, mutaciones, esquema, RLS, Storage, permisos ni dependencias adicionales. No se realizaron escrituras remotas en Supabase, migraciones, operaciones Render ni despliegues. CI automática del SHA de contrato pendiente de consulta/cierre; no se inició ningún workflow manual.


### Hito 140 — verificación final de CI automática
- SHA de implementación/contrato: `c8a057ecea2d5843b8e221a311ab7efc522522ef`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs `push`: `51372505502` y `51372505374`. Runs `pull_request`: `51372519268`, `51372519293`, `51372519258`, `51372519177`, `51372519178` y `51372519290`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **329/329 pruebas, 0 fallos**, con Hito 140 como subtest 113; ESLint SUCCESS con 4 warnings no bloqueantes (tres usos de `<img>` y una dependencia `useEffect` en otros componentes). El contrato Hito 140 verifica que la actualización global solo se solicita después de confirmar el pago mediante el snapshot validado del servidor.
- También SUCCESS: audio privado, inventario de vídeo de solo lectura, contrato Docker sin ejecución de contenedores, cola/worker y PostgreSQL desechable, y cadena de migraciones/seguridad con PostgreSQL desechable. Sin escrituras en Supabase remoto. No se iniciaron workflows manuales.
- Los commits documentales posteriores no tienen CI propia; los resultados se atribuyen solo al SHA funcional/contrato `c8a057ecea2d5843b8e221a311ab7efc522522ef`.


## HITO 141 — Fechas visibles y búsqueda cronológica en la biblioteca personal — 23/12/2026
- La biblioteca personal incorpora las fechas de nacimiento y fallecimiento que ya devuelve la consulta autenticada del dashboard. Las tarjetas muestran el intervalo cuando ambas fechas existen y una fecha inicial/final cuando solo hay un valor.
- La búsqueda incluye las fechas en formato ISO recibido y en formato localizado `es-AR`. El formateo interpreta fechas civiles en UTC para evitar cambios de día por la zona horaria del dispositivo.
- Se conserva la consulta owner-scoped existente (`user_id`), sin nuevas consultas, mutaciones, esquema, permisos ni persistencia. Los enlaces públicos continúan limitados a historias públicas que no son borradores; la presentación de fechas no altera titularidad ni publicación.
- Implementación: `e6cfe7abe7cb2e942696c9fe0f00c44853bd5af3`; corrección del parser ISO: `e4e3a401132f55856f2e49955b81e940fc808fcc`; contrato y ajuste de patrones: `887943b8e96bbc9889b7f1d4bf947a9e0b2bfaf9`, `811bdfecd610524568d23f38043266c636a1fb23`, `269c20d777a39da3ab69d818b3b9ebe75cf2cd85`.
- CI automática del SHA contractual final `269c20d777a39da3ab69d818b3b9ebe75cf2cd85`: workflows `push` y `pull_request` detectados; en la consulta de cierre inicial estaban en cola/en ejecución. Resultado global pendiente, no se declara aprobado hasta consultar sus conclusiones. Sin workflows manuales, pruebas locales ni ejecución Docker.
- Sin escrituras remotas en Supabase/Storage, migraciones, cambios o despliegues Render, dependencias, recursos ni costos. `main` permanece intacta; PR #1 continúa abierta, Draft y sin fusionar.


### Hito 141 — verificación final de CI automática
- SHA de implementación y contratos: `269c20d777a39da3ab69d818b3b9ebe75cf2cd85`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs `push`: `51375313051` y `51375312598`. Runs `pull_request`: `51375326478`, `51375326364`, `51375326692`, `51375326361`, `51375326466` y `51375326503`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **330/330 pruebas, 0 fallos**; ESLint SUCCESS con 4 warnings no bloqueantes en otros componentes (tres usos de `<img>` y una dependencia `useEffect`). El contrato Hito 141 forma parte de la suite completada.
- También SUCCESS: contrato Docker sin construir ni ejecutar contenedores, inventario de vídeo en modo lectura, validación de audio privado, cadena de migraciones/seguridad en PostgreSQL desechable y cola/worker con PostgreSQL desechable. No hubo escrituras en Supabase remoto. El workflow de lockfile también finalizó SUCCESS.
- Los commits documentales posteriores no tienen CI propia; los resultados se atribuyen solo al SHA funcional/contrato indicado. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.


## HITO 142 — Validación cronológica en la creación de historias — 23/12/2026
- `src/components/memorials/CreateMemorialForm.tsx` ahora detecta en cliente una fecha de fallecimiento anterior a la fecha de nacimiento antes de enviar el borrador. Los inputs date aplican `max` a nacimiento y `min` a fallecimiento; el campo afectado expone `aria-invalid` y mensaje accesible, y el guardado queda bloqueado hasta corregir el orden.
- Al cambiar cualquiera de las fechas se limpia el error de fecha asociado. El endpoint `src/app/api/memorials/route.ts` conserva su validación Zod `.superRefine` como autoridad final; la validación cliente solo mejora feedback y no sustituye seguridad servidor.
- Contrato Hito 142 añadido a `tests/dashboard-workspace.test.ts`, incluyendo la validación server-side existente. Implementación `b17922486ce280945283a15eed68d209e91b45b5`; contrato `f86ef3a6fd766f5fe8452f7b17d321394c63a302`.
- No se modificaron consultas, APIs, esquema, migraciones, RLS, titularidad, almacenamiento, pagos ni reglas de publicación. Sin dependencias, recursos ni costos nuevos. Sin escrituras remotas en Supabase/Storage, cambios/despliegues Render, workflows manuales ni pruebas locales.


## HITO 143 — Ordenación de la biblioteca personal — 23/12/2026
- La biblioteca del titular incorpora un selector de ordenación con tres opciones: más recientes (predeterminado), más antiguas y nombre A–Z con comparación localizada `es-AR` sin distinguir mayúsculas/minúsculas.
- La ordenación se aplica después de la búsqueda y los filtros existentes, y se recalcula al cambiar los datos o el criterio. Reutiliza `created_at`, que ya forma parte del snapshot del dashboard autenticado; no agrega consultas ni persistencia.
- Se conserva el alcance owner-scoped, la separación de estados privados/publicados/revisión, los enlaces públicos solo para historias publicadas y no borrador, y las capacidades condicionadas por pagos verificados. No se cambian APIs, esquema, RLS, Storage, permisos ni publicación explícita.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `2e2109143ca6b627a2e07b6973d83a88b9c9fba1`. Contrato: `tests/dashboard-workspace.test.ts`; commits de pruebas/corrección `399db706aa7fa3442ae018d98763482eee1e7d5c`, `c80429271f20ccb9bd1101d852e7e037579b8870` y `1721f07870709f2fcdda98bcb9944115ea299a3e`. La primera ejecución reveló dos expectativas estáticas desalineadas con el código existente; se ajustaron las expectativas, sin cambiar la implementación funcional ni relajar controles.
- SHA final de implementación y contrato: `1721f07870709f2fcdda98bcb9944115ea299a3e`. GitHub Actions: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`.
- Runs `push`: `51379456608` (Prepare reproducible npm lockfile) y `51379456606` (Reproducible npm and Dockerfile contract).
- Runs `pull_request`: `51379474303` (migraciones/seguridad sobre PostgreSQL desechable), `51379474357` (contrato Docker sin ejecutar contenedores), `51379474393` (validación de audio privado), `51379474438` (inventario de vídeo de solo lectura), `51379474469` (cola/worker y PostgreSQL desechable) y `51379474510` (aplicación).
- Workflow de aplicación: TypeScript estricto SUCCESS; 332/332 pruebas, 0 fallos; ESLint SUCCESS. El contrato Hito 143 se ejecutó como subtest 116. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.
- Los workflows PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. Los commits documentales posteriores no tienen CI propia; estos resultados se atribuyen únicamente al SHA funcional/contractual indicado.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, dependencias, recursos ni costos. PR #1 continúa abierta, Draft y sin fusionar; `main` permanece intacta.

## HITO 144 — Restablecimiento completo de la vista de biblioteca — 23/12/2026
- La biblioteca del titular ofrece ahora una acción contextual para restablecer de una sola vez búsqueda, filtro de estado, filtro de categoría y orden. Se muestra únicamente cuando existe algún criterio distinto de la vista predeterminada; funciona tanto si hay resultados como si el titular llegó a un estado vacío.
- La acción devuelve la búsqueda a texto vacío, los filtros a «Todas»/«Todos los tipos» y el orden a «Más recientes». El contador de resultados permanece visible y el estado vacío ya no duplica una acción de limpieza separada.
- La implementación es estado local del componente, no escribe ni persiste preferencias y no modifica historias. Reutiliza el snapshot autenticado existente; no añade consultas, rutas, mutaciones, esquema, RLS, permisos ni dependencias. Se mantienen titularidad, privacidad de borradores, enlaces públicos solo para historias publicadas y controles de acceso existentes.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `8d41503948d37c824280d89986cf02ea636ac0cf`. Contrato: `tests/dashboard-workspace.test.ts`, con corrección de expresión regular del test; SHA final funcional/contractual `299d03780bae2abcd43f8399368ef0037ba931d3`. El contrato Hito 144 se ejecutó como subtest 117.
- CI automática sobre SHA `299d03780bae2abcd43f8399368ef0037ba931d3`: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`. Runs push: `51381392429` (contrato npm/Dockerfile) y `51381392451` (lockfile reproducible). Runs pull_request: `51381408488` (aplicación), `51381408478` (migraciones/seguridad PostgreSQL desechable), `51381408882` (cola/worker y PostgreSQL desechable), `51381408397` (audio privado), `51381408469` (contrato Docker sin ejecutar contenedores) y `51381408592` (inventario de vídeo de solo lectura).
- Workflow de aplicación: TypeScript estricto SUCCESS; **333/333 pruebas, 0 fallos**; Hito 144 subtest 117; ESLint SUCCESS. Los demás cinco workflows pull_request finalizaron SUCCESS. Las pruebas de PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto.
- La primera ejecución del test detectó una expresión regular mal escapada en el contrato nuevo y detuvo TypeScript antes de ejecutar la suite. Se corrigió únicamente la expresión regular; el SHA final indicado pasó TypeScript, suite completa y ESLint. No se relajó lógica de producto ni controles de seguridad. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, dependencias, recursos ni costos. PR #1 continúa abierta, Draft y sin fusionar; `main` permanece intacta. La rama conserva divergencia preexistente: 1.455 commits ahead / 2 behind frente a `main` (HEAD `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`, merge-base `87d1da1f2020076445e424382187ba60b87caac8`). No se realizó merge, rebase ni actualización de base.


## HITO 145 — Recuentos contextuales en los filtros de la biblioteca — 23/12/2026
- Los selectores de estado y categoría de la biblioteca personal muestran el número de historias correspondiente a cada opción. Los recuentos se calculan desde el conjunto de historias ya recibido por el dashboard autenticado, no desde una consulta adicional.
- Los estados se cuentan con las mismas condiciones excluyentes que usa el filtrado: borrador privado, publicado, privado y estado contradictorio que requiere revisión. Las categorías muestran Persona, Mascota y Figura histórica; «Todos» conserva el total del conjunto.
- Los recuentos permanecen vinculados al snapshot de historias del titular y se recalculan cuando cambia ese conjunto. No se agregan endpoints, consultas, persistencia, mutaciones, esquema, RLS, permisos ni dependencias. No se altera contenido, titularidad ni estado de publicación.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `13a4cd5fcab0cf4adca23fd3f112a9ee3f7dd69a`. Contrato: `tests/dashboard-workspace.test.ts`, commit `dca0e671e954dc474c115fba698251f8f048bff2`. CI automática del SHA contractual en curso al registrar esta entrada; se añadirá el cierre con sus resultados verificados.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones o despliegues Render, workflows manuales, pruebas locales, Docker, dependencias, recursos ni costos. PR #1 permanece abierta, Draft y sin fusionar; `main` no se modifica.


### Hito 145 — verificación final de CI automática
- SHA contractual corregido: `99c8ba3d76759a6445d83144654ac2c919b7a049`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs push: `51383521650` (Prepare reproducible npm lockfile) y `51383521667` (Reproducible npm and Dockerfile contract). Runs pull_request: `51383535815` (cadena de migraciones/seguridad PostgreSQL desechable), `51383535600` (audio privado), `51383535732` (inventario de vídeo de solo lectura), `51383535878` (contrato Docker sin ejecutar contenedores), `51383535777` (cola/worker y PostgreSQL desechable) y `51383535671` (aplicación).
- Workflow de aplicación: **334/334 pruebas, 0 fallos**; el contrato Hito 145 se ejecutó como subtest 118; ESLint terminó sin errores y con 4 warnings no bloqueantes preexistentes en otros componentes (tres usos de `<img>` y una dependencia de `useEffect`).
- La primera ejecución del SHA `dca0e671e954dc474c115fba698251f8f048bff2` detectó una expectativa del test que no contemplaba el cierre exacto `}), [stories])` del `useMemo`. Se corrigió únicamente el patrón del contrato en `99c8ba3d76759a6445d83144654ac2c919b7a049`; no se cambió la implementación ni se relajó ninguna regla de producto. La ejecución corregida completó toda la suite.
- Las validaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales ni se ejecutaron pruebas locales. Los resultados se atribuyen al SHA contractual corregido; los commits documentales posteriores no tienen CI propia.


## HITO 146 — Fecha de incorporación visible y localizable en la biblioteca — 23/12/2026
- Cada tarjeta de historia de la biblioteca personal muestra «En tu biblioteca desde [fecha]», usando el campo `created_at` que ya devuelve el snapshot autenticado del dashboard. La fecha se presenta con el formateador civil existente en formato localizado `es-AR`, interpretado en UTC para evitar cambios de día por zona horaria.
- La búsqueda incorpora tanto el valor ISO recibido como la fecha localizada de creación, permitiendo encontrar una historia por el día en que se incorporó al espacio del titular. No se infieren fechas ni se modifica la cronología biográfica (nacimiento/fallecimiento), que sigue mostrándose por separado.
- La tarjeta solo expone este dato dentro de la biblioteca autenticada y owner-scoped. No se añade el dato a páginas públicas, ni se cambia la visibilidad de identificadores privados, enlaces, borradores o estados contradictorios. Los enlaces públicos siguen limitados a `is_public=true` y `is_preview_draft=false`.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `3eabe81e99071a02f9c6b8ec61cfab0ad820d004`. Contrato: `tests/dashboard-workspace.test.ts`, commit `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`. El contrato verifica el uso del snapshot existente, la búsqueda por fecha y la conservación de los límites de publicación.
- No se agregan consultas, endpoints, persistencia, mutaciones, esquema, RLS, permisos, Storage, dependencias, recursos ni costos. Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, workflows manuales, pruebas locales ni ejecución Docker. CI automática pendiente de cierre documental tras consultar sus resultados.


### Hito 146 — verificación final de CI automática
- SHA funcional/contractual: `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`. GitHub Actions terminó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs push: `51388407357` (Reproducible npm and Dockerfile contract) y `51388407693` (Prepare reproducible npm lockfile). Runs pull_request: `51388422192` (cadena de migraciones y seguridad con PostgreSQL desechable), `51388422193` (cola/worker y PostgreSQL desechable), `51388422392` (validación de audio privado), `51388422045` (aplicación), `51388422107` (inventario de vídeo de solo lectura) y `51388421920` (contrato Docker sin ejecutar contenedores).
- Workflow de aplicación: **335/335 pruebas, 0 fallos**; el contrato Hito 146 se ejecutó como subtest 119. TypeScript estricto y ESLint finalizaron sin errores. ESLint reportó 4 warnings no bloqueantes ya existentes en otros componentes.
- No hubo fallos de la prueba Hito 146. Las comprobaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales ni se ejecutaron pruebas locales o Docker.
- Los resultados se atribuyen al SHA funcional/contractual `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`; los commits documentales posteriores no tienen CI propia.


## HITO 147 — Limpieza contextual de la búsqueda en la biblioteca — 23/12/2026
- La búsqueda de la biblioteca personal ofrece un control accesible para borrar únicamente el texto ingresado. El control aparece solo cuando existe una consulta no vacía; al activarlo, conserva los filtros de estado, categoría y el orden seleccionados, y vuelve a mostrar los resultados correspondientes a esos criterios.
- El control tiene nombre accesible «Limpiar búsqueda de historias», foco visible y objetivo táctil. No se modifica ninguna historia ni se ejecutan acciones de servidor.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `ba0006858bf45000216b5e840354f0a98bd0b09f`. Contrato: `tests/dashboard-workspace.test.ts`, SHA contractual `f4f8c522218928968714367656a7e55eea8f4154`.
- No se agregan consultas, endpoints, persistencia, mutaciones, esquema, RLS, permisos, Storage, dependencias, recursos ni costos. Se mantiene el snapshot autenticado owner-scoped, la privacidad de borradores y la publicación explícita.
- CI automática: 2/2 workflows push SUCCESS. De pull_request, dos de seis finalizaron SUCCESS y cuatro seguían en ejecución al registrar esta entrada; se añadirá el cierre al completarse. Sin workflows manuales, pruebas locales, Docker, escrituras remotas en Supabase/Storage ni operaciones o despliegues Render.


### Hito 147 — cierre de CI automática
- SHA contractual final: `eb08c36992b2ec95e3da67eee43cfb7d996e9de9`. GitHub Actions terminó **2/2 workflows push y 6/6 workflows pull_request en SUCCESS**. Push: `51392986559` (Prepare reproducible npm lockfile) y `51392986682` (Reproducible npm and Dockerfile contract). Pull request: `51392999927` (migraciones y seguridad con PostgreSQL desechable), `51392999744` (cola/worker y PostgreSQL desechable), `51392999941` (validación de audio privado), `51392999729` (aplicación), `51392999917` (inventario de vídeo de solo lectura) y `51392999831` (contrato Docker sin ejecutar contenedores).
- Workflow de aplicación: **336/336 pruebas, 0 fallos**; Hito 147 quedó aprobado como subtest 120. TypeScript estricto y ESLint finalizaron SUCCESS.
- La ejecución previa en `7f628413e2b64114c36ac46170c23755170fcbbf` falló únicamente porque el test seguía esperando `setQuery(" ")`; se corrigió el matcher para la llamada real `setQuery("")`, sin alterar la implementación ni relajar controles. La ejecución final del SHA `eb08c369...` aprobó la suite completa.
- Las comprobaciones PostgreSQL se realizaron en infraestructura desechable de CI, no en Supabase remoto. No se iniciaron workflows manuales, no se ejecutaron pruebas locales ni Docker, y no hubo escrituras remotas, migraciones remotas, operaciones/despliegues Render ni costos nuevos. PR #1 sigue abierta, Draft y sin fusionar; `main` permanece intacta. Los resultados corresponden al SHA contractual; los commits documentales posteriores no tienen CI propia.


## HITO 148 — Contadores accesibles de caracteres en la creación de historias — 23/12/2026
- En el formulario real de creación, la dedicatoria opcional muestra el recuento dinámico sobre su límite existente de 180 caracteres y la biografía opcional muestra el recuento dinámico localizado en `es-AR` sobre su límite de 10.000 caracteres.
- Cada contador tiene un identificador asociado al campo mediante `aria-describedby` y anuncia los cambios con `aria-live="polite"`. Se conservan los límites nativos y el envío existente; no se recorta texto silenciosamente ni se altera la validación del servidor.
- Ambos campos continúan dentro del formulario autenticado de creación y del flujo de borrador privado. Los contadores no persisten texto, no agregan consultas, endpoints, mutaciones, permisos, esquema, Storage ni dependencias.
- Implementación en `src/components/memorials/CreateMemorialForm.tsx`, commit `31820bd772145ffd68e244f67df88220a77745a4`. Contrato añadido al final de `tests/dashboard-workspace.test.ts`; matcher corregido en commit `379d4be45b9d7a3fbbbba3b26322ed353ce0b0d3` para escapar las llaves JSX de `maxLength`, sin cambiar el comportamiento del producto.
- CI automática sobre SHA contractual final `379d4be45b9d7a3fbbbba3b26322ed353ce0b0d3`: **2/2 workflows push y 6/6 workflows pull_request SUCCESS**. Push: `51400857816` (Prepare reproducible npm lockfile) y `51400857810` (Reproducible npm and Dockerfile contract). Pull request: `51400864915` (Docker runtime contract), `51400865086` (inventario de vídeo), `51400864936` (cola/worker y PostgreSQL desechable), `51400864912` (validación de audio privado), `51400865032` (aplicación) y `51400864973` (cadena de migraciones/seguridad con PostgreSQL desechable).
- Workflow de aplicación: TypeScript estricto SUCCESS; **337/337 pruebas, 0 fallos**; ESLint SUCCESS. El contrato Hito 148 se ejecutó dentro de esa suite. Las verificaciones PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. No se ejecutaron pruebas locales ni workflows manuales.
- La primera ejecución del contrato Hito 148 falló por un matcher que no escapaba las llaves literales de JSX; se corrigió únicamente el matcher. La ejecución final del SHA indicado aprobó TypeScript, suite completa y ESLint.
- PR #1 continúa abierta, Draft y sin fusionar. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación al cierre: 1.491 commits ahead / 2 behind, merge-base `87d1da1f2020076445e424382187ba60b87caac8`. No se realizó merge, rebase ni actualización de base.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones o despliegues Render, dependencias, recursos ni costos. No se inició, reintentó ni canceló ningún workflow manual.


## HITO 149 — Anuncio accesible del contador de dedicatoria al editar historias — 23/12/2026
- Se completa la accesibilidad del contador de dedicatoria en el editor de historias existentes: el campo tiene el identificador `story-epitaph`, referencia su contador mediante `aria-describedby` y el contador anuncia las actualizaciones con `aria-live="polite"`. Se conserva el recuento visible y el límite existente de 180 caracteres.
- La mejora opera sobre el estado local ya controlado por el editor. No modifica el texto, no guarda automáticamente, no agrega solicitudes ni altera titularidad, privacidad, borradores o publicación. La biografía conserva su asociación accesible existente.
- Implementación: `src/components/memorials/EditMemorialForm.tsx`, commit `0d64f2bd9ac5e6f5d0c442dd6f69de789e43bf07`. Contrato: `tests/published-memorial-edit.test.ts`, SHA funcional/contractual `25048b02e7181f19cd203dc35ff74ca320366a1f`.
- CI automática sobre el SHA contractual: **2/2 workflows push SUCCESS y 6/6 workflows pull_request SUCCESS**. Push: `51402063478` (Reproducible npm and Dockerfile contract) y `51402063494` (Prepare reproducible npm lockfile). Pull request: `51402071935` (aplicación), `51402071937` (cadena de migraciones/seguridad con PostgreSQL desechable), `51402071711` (cola/worker y PostgreSQL desechable), `51402071784` (validación de audio privado), `51402071792` (inventario de vídeo de solo lectura) y `51402071975` (contrato Docker sin ejecutar contenedores).
- Workflow de aplicación: TypeScript estricto SUCCESS; **338/338 pruebas, 0 fallos**; ESLint SUCCESS. El contrato Hito 149 está incluido en esa suite. Las pruebas PostgreSQL utilizaron infraestructura desechable de CI; no se accedió a Supabase remoto. No se ejecutaron pruebas locales ni contenedores Docker.
- PR #1 continúa abierta, Draft y sin fusionar. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se realizó merge, rebase ni actualización de la base.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones o despliegues Render, dependencias, recursos ni costos. No se inició, reintentó ni canceló ningún workflow manual.

## HITO 150 — Validación accesible de cronología en el editor — 23/12/2026
- En el editor autenticado de historias existentes, los selectores de nacimiento y fallecimiento ahora tienen identificadores estables (`story-birth-date` y `story-death-date`), límites nativos dinámicos (`max` para nacimiento según fallecimiento y `min` para fallecimiento según nacimiento) y estados `aria-invalid` cuando la cronología es incoherente.
- Cuando las fechas se contradicen, ambos controles referencian mediante `aria-describedby` el mismo mensaje `story-date-order-error`, anunciado como alerta. El guardado continúa deshabilitado hasta corregir la cronología; la validación del servidor permanece como autoridad definitiva.
- Implementación en `src/components/memorials/EditMemorialForm.tsx`, commit `4dc0b3aedd513b0b3dd6b636ff47200d72918e61`. Contrato añadido a `tests/published-memorial-edit.test.ts`; SHA funcional/contractual final `cf086d0529eb6ffc6f20da0f820617f2e4669293`.
- La primera ejecución de la prueba contractual detectó aserciones demasiado escapadas; se corrigieron para comprobar el JSX exacto mediante inclusión de cadenas. No se cambió la implementación funcional ni se relajaron controles. La ejecución final pasó.
- CI automática sobre SHA `cf086d0529eb6ffc6f20da0f820617f2e4669293`: **2/2 workflows push y 6/6 workflows pull_request SUCCESS**. Push: `51403317514` (Prepare reproducible npm lockfile) y `51403317524` (Reproducible npm and Dockerfile contract). Pull request: `51403325628` (contrato Docker sin ejecución de contenedores), `51403325592` (inventario de vídeo de solo lectura), `51403325615` (validación de audio privado), `51403325619` (cadena de migraciones/seguridad PostgreSQL desechable), `51403325586` (cola/worker y PostgreSQL desechable) y `51403325565` (aplicación, Wizard, landing y portal comercial).
- Workflow de aplicación: TypeScript estricto SUCCESS; **339/339 pruebas, 0 fallos**, incluida la prueba Hito 150; ESLint SUCCESS. Las verificaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se ejecutaron pruebas locales ni Docker.
- PR #1 continúa abierta, Draft y sin fusionar; HEAD `cf086d0529eb6ffc6f20da0f820617f2e4669293`, mergeable según la consulta final, sin realizar merge ni rebase. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación: 1.503 commits ahead / 2 behind, merge-base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones ni despliegues Render, workflows manuales, dependencias, recursos ni costos. La estimación global se mantiene en 76%; esta mejora de accesibilidad no justifica por sí sola aumentar el porcentaje.

## HITO 151 — Continuidad del universo de historia durante el alta — 23/12/2026
- Las páginas de entrada de Mascotas e Historias en vida conservan el universo elegido al pasar a registro o ingreso. Se transmite únicamente un destino interno allowlisted (`/dashboard?universe=pets|living`); no se aceptan destinos externos ni parámetros arbitrarios.
- El destino se conserva durante el cambio entre registro/ingreso y durante la confirmación de correo mediante `safeAuthNextPath`. El formulario autenticado precarga categoría, propósito y estado vital correspondientes: mascota → `pet` / `pet_profile` / `alive`; historia en vida → `person` / `personal_story` / `alive`. El usuario puede modificar todos los campos antes de guardar.
- El POST existente mantiene su autoridad: crea únicamente un borrador privado (`is_preview_draft=true`, `is_public=false`) y valida los datos en servidor. No hay publicación, cambio de titularidad, persistencia adicional, esquema, RLS, Storage, dependencia ni proveedor externo nuevos.
- Código: `StoryUniversePage.tsx`, páginas `register`/`login`, `auth-safe-next-path.ts`, `CreateMemorialForm.tsx`; contrato en `tests/dashboard-workspace.test.ts`. Commits de implementación: `2e8d3b57e774f2249309b3ad1d0e99cf3bceef06`, `99ff035423dc21bffd4ea331bc7941e71812c341`, `e8fb520ac5667ed0a18285f9450ced96fa1f3b8e`, `69563c962ddb4a0663c9a06982dbc2ea2b9d0709`, `4715c1b419a7458dec3a6b4f52951c605c7db7a1`, `2f04d3e4186f38ccca029d1f99863528e8c66e1e`, `d7a0b1380260ee3c4519801f85314d19a01d9569` y `9c339191d0f438a5f78a25ec3bdb293c13fef9df`.
- SHA de código y contratos al registrar: `9c339191d0f438a5f78a25ec3bdb293c13fef9df`. CI automática consultada: 8 checks detectados; `docker-runtime-contract`, `npm-lockfile-contract`, `generate-lockfile` y `read-only-inventory` SUCCESS; `app-checks`, `render-queue-tests`, `memorial-audio-validation` y `migration-chain` aún en ejecución al registrar. No declarar CI global aprobada hasta consultar su resultado final.
- Restricciones: sin workflows manuales, pruebas locales, Docker ejecutado, escrituras/migraciones remotas Supabase/Storage, operaciones ni despliegues Render, dependencias o costos. PR #1 permanece abierta Draft y sin fusionar; `main` intacta.

### Hito 151 — cierre de CI automática
- SHA funcional/contractual verificado: `9c339191d0f438a5f78a25ec3bdb293c13fef9df`. CI: **2/2 workflows push SUCCESS y 6/6 workflows pull_request SUCCESS (8/8)**: `generate-lockfile`, `npm-lockfile-contract`, `app-checks`, `read-only-inventory`, `docker-runtime-contract`, `render-queue-tests`, `memorial-audio-validation` y `migration-chain`.
- `app-checks`: TypeScript estricto (`tsc --noEmit`) SUCCESS; **340/340 pruebas, 0 fallos**, incluida la prueba Hito 151 (subtest 122); ESLint SUCCESS (4 warnings preexistentes/reportados por el workflow, 0 errores).
- Las suites restantes, incluidas validación de cadena SQL/PostgreSQL desechable, cola/worker, audio privado, inventario de vídeo y contrato Docker sin ejecutar contenedores, finalizaron SUCCESS. No se ejecutó Docker ni se hicieron escrituras/migraciones en Supabase remoto.
- La CI corresponde al SHA funcional/contractual indicado. Los commits documentales posteriores no dispararon workflows adicionales. PR #1 continúa abierta Draft, sin fusionar; al cierre su HEAD documental es `8bc2225d4b2374741c92a2a8f05cd70dfb6e7e5e`, base `main` `87d1da1f2020076445e424382187ba60b87caac8`, mergeable; comparación 1.517 ahead / 2 behind. `main` no fue modificada.

## HITO 152 — Denuncia de mensajes públicos y revisión administrativa — 23/12/2026
- Se completa el recorrido vertical de denuncia del libro público de condolencias: cada mensaje aprobado ofrece “Denunciar este mensaje”, con motivos acotados y detalle opcional de hasta 500 caracteres. El formulario usa clave idempotente por mensaje y conserva el token de reintento en sessionStorage; los detalles normalizan caracteres de control sin bloquear saltos de línea.
- El endpoint público solo acepta mensajes pertenecientes a un homenaje publicado, con consentimiento de condolencias vigente y mensaje todavía aprobado. La base limita a 5 denuncias por mensaje/hora y 30 por homenaje/hora. El token idempotente rechaza reintentos con contenido diferente.
- La proyección pública expone únicamente el ID opaco del mensaje como última columna, conservando el orden de columnas existente y el wrapper SECURITY INVOKER sobre la vista privada de `inmemori_private`. No expone la tabla de denuncias ni metadatos de moderación a visitantes.
- El Centro de Administración incorpora la bandeja “Denuncias”, disponible a administradores con grant activo de alcance operations/global. Permite marcar revisada o descartar, con control de versión, clave de solicitud, motivo y auditoría append-only. La revisión no oculta, elimina ni cambia automáticamente el mensaje; el titular conserva la moderación y control de publicación.
- Migración nueva `059_public_condolence_reports.sql`: tabla privada con RLS, sin grants de lectura a anon/authenticated; RPCs server-only para recepción, listado y resolución; auditoría en `admin_audit_events`. Inventarios `API_SECURITY_MATRIX_HITO_036.md` y `API_SECURITY_MATRIX_HITO036.md` actualizados a 51 rutas. Pruebas de contrato en `tests/condolence-reports.test.ts` y contratos de inventario/límites en `workers/tests/test_container_runtime.py`.
- SHA funcional/contratos y migración verificado por CI: `e67a56c6cb3eb3c3acff80e4139a3f0546e5cc70`. CI automática: 2/2 workflows push y 6/6 pull_request SUCCESS. `app-checks`: TypeScript estricto PASS, 345/345 pruebas PASS, ESLint PASS con 4 warnings y 0 errores. La cadena SQL 059 y sus grants/vista SECURITY INVOKER pasan en PostgreSQL desechable; el contrato Docker es estático y no ejecuta contenedores.
- Restricciones: sin workflows manuales, sin pruebas locales, sin escrituras ni migraciones en Supabase remoto, sin Storage remoto, sin despliegues ni cambios Render, sin dependencias nuevas ni costos. PR #1 sigue abierta Draft y sin fusionar; `main` no fue modificada.


## HITO 153 — Archivo reversible de borradores privados — 23/12/2026
- Incorporar al ciclo de vida de la biblioteca una acción para archivar y recuperar borradores gratuitos privados sin orden asociada.
- El archivo es reversible y no elimina la historia ni fotografías. La operación queda limitada en base de datos al titular, `is_preview_draft=true`, `is_public=false` y `order_id IS NULL`; las historias publicadas, contratadas o inconsistentes no son elegibles.
- Las funciones transaccionales usan `FOR UPDATE`, exigen `service_role` y no conceden ejecución a `anon`/`authenticated`. La UI ofrece filtro Archivadas y recuperación; el editor y la vista previa rechazan borradores archivados.
- No se borran objetos de Storage, no se crean recursos ni dependencias y la migración queda versionada para revisión/autorización; no se aplica en Supabase remoto.


### Cierre y verificación CI — Hito 153 — SHA funcional `b6c13f1cdb259dd42ae6eee20e26d8f73080cde9`
- CI automática del SHA funcional: **8/8 workflows SUCCESS**. `app-checks`: TypeScript estricto PASS, **347/347 pruebas PASS**, ESLint 0 errores (4 warnings), npm audit 0 vulnerabilidades. Contrato Docker estático, inventario de vídeo, audio privado, cola/worker, lockfile y preparación reproducible también SUCCESS.
- La cadena PostgreSQL desechable aplicó la migración 060 y verificó `archived_at`, ambas RPC y sus grants exclusivos a `service_role`; resultado SUCCESS. No se ejecutaron tests locales ni workflows manuales.
- La primera pasada detectó discrepancias temporales en el inventario de rutas, delimitador PL/pgSQL y contratos de pruebas existentes; se corrigieron y la CI del SHA final quedó verde. Las pruebas contractuales de biblioteca reflejan ahora el filtro de archivadas y sus recuentos.
- PR #1 permanece abierta Draft y mergeable; head funcional verificado `b6c13f1cdb259dd42ae6eee20e26d8f73080cde9`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación: 1.586 commits ahead / 2 behind. No se hizo merge.
- Migración 060 y cambios de aplicación están versionados en la rama; **no están activos en producción**: no se ejecutó ninguna escritura/migración remota en Supabase/Storage ni despliegue/operación Render. No hubo gasto ni nuevos recursos. El documento de mejoras futuras no fue modificado (SHA `bde231dd62e0f01800505d6312268b2b30caa014`).


## HITO 154 — Seguimiento de pedidos visible para el titular — 23/12/2026
- Se completa el tramo de postventa del pedido: el titular consulta desde «Mis órdenes» el estado vigente, el historial cronológico de transiciones y el código de seguimiento registrado por InMemori. Puede actualizar la consulta incluso después del pago; el cliente no recibe acciones para modificar pagos, impresión ni despacho.
- Nueva migración `061_customer_order_tracking_timeline.sql`: tabla `order_status_events` append-only; trigger de PostgreSQL que registra automáticamente la creación y cada cambio real de `orders.status`; RLS de lectura limitada al propietario mediante la relación orden/user_id; sin permisos de escritura para usuarios. La tabla no expone datos de pago ni el código logístico, que se lee de la propia orden autenticada.
- Para órdenes existentes se agrega un evento `snapshot` con la fecha de activación del historial, identificado como fotografía del estado actual. No se inventan fechas pasadas de impresión o despacho. Las nuevas órdenes registran su creación y las transiciones posteriores con fecha real del servidor.
- La ruta existente `GET /api/orders/[orderId]/status` ahora devuelve `tracking_code` y los eventos owner-scoped, después de validar sesión y propiedad de la orden. La página SSR del dashboard carga los eventos bajo la misma RLS. La tarjeta de orden muestra movimientos, fechas, código de seguimiento y actualización manual; el texto aclara que el operador logístico se consulta por separado.
- Pruebas: nuevo `tests/order-tracking.test.ts` (3 contratos) integrado en `test:preview`, más script enfocado `test:order-tracking`. Las dos matrices de seguridad amplían la descripción de la ruta existente; no se agregan endpoints.
- SHA funcional/contractual: `9555280f6d62f02b8f74a0107fe21eac40736b39`. CI automática: **11/11 workflows SUCCESS** — 6 pull_request y 5 push. `app-checks`: TypeScript estricto PASS, **350/350 pruebas PASS**, ESLint 0 errores / 4 warnings y npm audit 0 vulnerabilidades. La cadena PostgreSQL desechable aplicó 061 y verificó trigger, RLS owner-only, grants y protección append-only; SUCCESS. Cola/worker, audio, inventario, Docker runtime contract estático, npm lockfile y preparación reproducible también SUCCESS. No se ejecutaron contenedores ni pruebas locales.
- En el primer ciclo CI fallaron dos contratos históricos que asumían que el titular no podía refrescar órdenes ya pagadas. Se actualizaron para el nuevo requisito de refresco logístico y la suite completa final aprobó en el SHA funcional indicado.
- PR #1 permanece abierta Draft, mergeable y sin fusionar; HEAD funcional verificado `9555280f6d62f02b8f74a0107fe21eac40736b39`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación: 1.593 commits ahead / 2 behind, merge-base `87d1da1f2020076445e424382187ba60b87caac8`.
- La migración y el código están versionados en la rama y **no están activos en producción**. Sin escrituras/migraciones remotas Supabase/Storage, operaciones/despliegues Render, workflows manuales, dependencias, recursos ni costos. El Prompt Maestro de Mejoras Futuras permanece intacto (SHA `bde231dd62e0f01800505d6312268b2b30caa014`).


## HITO 155 — Centro privado de soporte — 23/12/2026
- Añadir canal autenticado de soporte al espacio del titular: solicitudes por categoría, historial de conversación, respuestas y estados abiertos, en revisión, esperando al titular, resueltos y cerrados.
- Administración dispone de bandeja filtrable para leer conversaciones, responder y actualizar estado. El acceso se limita a titulares y administradores con autorización activa; no concede acceso a contenidos privados ajenos al ticket.
- Persistencia en `support_tickets` y `support_ticket_messages`, RLS habilitada, sin permisos directos para anon/authenticated, RPC server-only y mensajes append-only.
- Las APIs validan sesión, titularidad o autorización administrativa, CSRF en mutaciones, límites de cuerpo y respuestas seguras. No se incorpora correo saliente, proveedor externo ni promesa de SLA.
- Migración 062 versionada y añadida a la cadena PostgreSQL desechable de CI; no aplicar en Supabase remoto.


## HITO 155 — Verificación final — 23/12/2026

### Hito 155 — cierre de verificación CI automática
- SHA funcional/contractual: `fcb82072da6bd3ce4319f6873e8fa077ddb4ef4a`. GitHub Actions: **6/6 workflows pull_request SUCCESS y 3/3 workflows push SUCCESS (9/9)**.
- Pull request: aplicación/preview SUCCESS, migración PostgreSQL 062 SUCCESS, contrato Docker estático SUCCESS, cola/worker/PostgreSQL SUCCESS, inventario de vídeo de solo lectura SUCCESS y validación de audio privado SUCCESS.
- Push: migración PostgreSQL 062 SUCCESS, contrato npm reproducible SUCCESS y preparación del lockfile SUCCESS.
- Aplicación: TypeScript estricto SUCCESS; **355/355 pruebas, 0 fallos**, incluidos los cinco contratos del Centro de soporte y sincronización de la matriz de rutas; ESLint SUCCESS, 0 errores y 4 advertencias no bloqueantes preexistentes.
- La cadena de migraciones ejecutó 062 en PostgreSQL desechable y verificó tablas, triggers, RLS, grants y RPC server-only. El contrato Docker fue estático; no se construyeron imágenes ni se iniciaron contenedores.
- Una primera ejecución del contrato Docker detectó que las dos matrices de seguridad seguían declarando 52 rutas cuando ya existían 56. Se incorporaron las cuatro rutas de soporte a ambas matrices, se actualizó el recuento y se añadió una prueba de sincronización; la ejecución final aprobó.
- No se ejecutaron workflows manuales ni pruebas locales. No hubo escrituras/migraciones remotas Supabase/Storage, operaciones ni despliegues Render, merge, dependencias, recursos ni costos.



## HITO 156 — Exportación privada de datos personales del titular — 23/12/2026
- Se incorpora una descarga de datos estructurados desde «Mi cuenta» mediante el botón «Descargar mis datos». La operación es iniciada explícitamente por el titular y entrega un archivo JSON versionado con perfil, historias y sus datos narrativos/privacidad, pedidos y su historial de estados, metadatos de medios, estados de trabajos de render, cápsulas e historial, vínculos familiares e historial, solicitudes y mensajes de soporte, metadatos de placas QR y consentimientos/historial de publicación.
- Nueva ruta read-only `GET /api/account/export`: exige sesión Supabase validada por `auth.getUser()`; deriva la identidad del servidor y limita cada colección a `user_id`/`owner_id` autenticado o a IDs de historias, órdenes y tickets pertenecientes a esa cuenta. No acepta IDs ni filtros de cuenta desde el cliente.
- Las lecturas se paginan en bloques de 500 y se acotan a menos de 5.000 filas por colección. Cualquier error, ausencia de esquema o límite alcanzado aborta la exportación completa con respuesta genérica 503; no devuelve un archivo parcial ni altera datos.
- La respuesta es adjunto JSON con `private, no-store` y `Vary: Cookie`. No incluye contraseñas, tokens, secretos, credenciales de proveedor, rutas internas de Storage, PIN de acceso ni datos de otras cuentas. Incluye metadatos de archivos multimedia, pero no los binarios originales de fotos, audio o video; la interfaz lo informa antes de descargar.
- UI nueva `src/components/auth/AccountDataExport.tsx`, integrada en el panel «Tu cuenta». Pruebas `tests/account-data-export.test.ts` (4 contratos) integradas en `test:preview`; contrato estático adicional en `workers/tests/test_api_authorization_contract.py`. Las dos matrices de seguridad registran la ruta y sincronizan el inventario a 57 endpoints.
- No requiere migración ni cambios de esquema. No se ejecutaron escrituras remotas, descargas/cargas Storage, operaciones Render ni despliegues. No se agregaron dependencias o recursos.


### Hito 156 — verificación final CI automática
- SHA de implementación y contratos: `4c0605a77e6b4564accc89afb8789f337112a142`. GitHub Actions: **6/6 workflows pull_request SUCCESS y 2/2 workflows push SUCCESS (8/8)**.
- Aplicación: TypeScript estricto SUCCESS; **359/359 pruebas PASS, 0 fallos**; ESLint SUCCESS. npm audit reportó 0 vulnerabilidades.
- Pull request SUCCESS: aplicación/Wizard/comercial/biografía IA; migraciones/seguridad PostgreSQL desechable; cola/worker/PostgreSQL; validación de audio privado; inventario de video de solo lectura; contrato Docker estático sin ejecución de contenedores.
- Push SUCCESS: contrato npm/Dockerfile reproducible y preparación del lockfile. El contrato de autorización estático incluyó el nuevo endpoint y comprobó su autenticación, límites, alcance por propietario y ausencia de rutas/secretos.
- No se ejecutaron pruebas locales ni workflows manuales. La validación PostgreSQL fue exclusivamente desechable de CI; no hubo escrituras/migraciones remotas Supabase/Storage, operaciones/despliegues Render, merge ni costos nuevos.
- El primer ciclo detectó (a) compatibilidad del target TypeScript con iteradores Map y (b) un recuento histórico de 56 rutas en el contrato del Hito 155 tras añadir la exportación. Se corrigieron la deduplicación mediante `Array.from` y el inventario a 57; la CI final del SHA indicado aprobó completa.


## HITO 157 — Instalación PWA adaptada a cada plataforma — 23/12/2026
- La acción de instalación del homenaje público distingue iOS/iPadOS, Android y navegadores de escritorio. Cuando el navegador ofrece `beforeinstallprompt`, se invoca el prompt nativo y se diferencia su aceptación/rechazo; la instalación efectiva se confirma además mediante `appinstalled` o el modo standalone ya activo.
- Cuando no existe prompt nativo, la interfaz ofrece instrucciones específicas: Safari → Compartir → Agregar a pantalla de inicio en iOS; menú de Chrome en Android; barra de direcciones/menú en escritorio. Se informa que instalar la app no guarda automáticamente homenajes ni fotografías.
- El panel mantiene el flujo existente de copias públicas voluntarias, caducidad de siete días y revocación al reconectar. No se amplía el caché a rutas privadas ni a datos no consentidos.
- Implementación: `src/components/memorials/PublicMemorialOffline.tsx`, commit `66f8345c1de0715ec4f87b5b8cb77fd1e425e441`. Contratos añadidos a `tests/pwa-offline.test.ts`, SHA funcional/contractual `b6ba81fbba91be9a03da3d6157d4e26ac0cabe93`.
- CI automática consultada para `push` y `pull_request` sobre el SHA contractual: no se encontraron ejecuciones ni checks al momento del cierre. CI queda **sin confirmar**, no aprobada. No se ejecutaron pruebas locales ni workflows manuales.
- Sin cambios en Supabase/Storage remoto, migraciones, Render, despliegues, dependencias, recursos ni costos. PR #1 continúa abierta Draft y sin fusionar; `main` permanece intacta.


## HITO 158 — Continuidad de borrador privado a contratación y publicación consentida — 23/12/2026
- Se resolvió una discontinuidad funcional: el borrador privado creado antes de contratar no quedaba enlazado al checkout, mientras que el asistente pago y la publicación recuperan la historia por `order_id`.
- La vista previa privada ofrece los planes del catálogo comercial vigente y transmite el ID del borrador al checkout. La clave de idempotencia se delimita por plan e historia para evitar colisiones entre borradores del mismo titular.
- Checkout valida en servidor titularidad, borrador activo, privado y no archivado; registra la referencia en `orders.memorial_id` sin publicar ni convertir el borrador en una historia contratada antes del pago. Mientras exista checkout asociado, el borrador no puede archivarse.
- El webhook continúa consultando el pago directamente a Mercado Pago, valida importe/moneda/referencia y aplica el evento verificado. Solo tras estado `approved` ejecuta el RPC server-only `link_paid_order_memorial`, que comprueba pago aprobado, titular coincidente, borrador privado y ausencia de asociación conflictiva antes de fijar `memorials.order_id`.
- Con `order_id` confirmado, la vista previa dirige al asistente contratado existente. La publicación continúa separada y exige revisión, selección de campos/fotos y consentimiento explícito. No se publica automáticamente al pagar.
- Migración nueva `063_paid_order_private_draft_link.sql`; el workflow de PostgreSQL desechable se amplió para aplicar y verificar la migración. Contratos en `tests/paid-order-draft-link.test.ts` y actualización de `tests/payment-checkout.test.ts`.
- Implementación funcional en la rama `chore/reproducible-npm-lock`; CI automática detectada en ejecución al registrar esta entrada. No se declara aprobada hasta consultar el resultado final. No se ejecutaron pruebas locales ni workflows manuales.
- No se aplicó la migración en Supabase remoto. Sin escrituras remotas, Storage, Render, despliegues, dependencias, recursos ni costos. PR #1 sigue Draft y sin fusionar; `main` permanece intacta.

## HITO 158 — Endurecimiento transaccional de checkout y archivo — 23/12/2026
- Se cierra la carrera entre asociar un borrador a una orden y archivarlo concurrentemente. El trigger `orders_guard_memorial_private_draft` bloquea la fila del memorial (`FOR UPDATE`) al insertar o asociar `orders.memorial_id`, y rechaza borradores ajenos, archivados, públicos o no elegibles.
- `archive_free_memorial_draft` bloquea la misma fila y consulta órdenes asociadas antes de archivar. Por tanto, checkout y archivo quedan serializados en PostgreSQL: si checkout obtiene primero el bloqueo, el archivo se rechaza; si el archivo gana, la asociación posterior se rechaza.
- Se mantiene la verificación de pago del proveedor y el enlace definitivo a `memorials.order_id` exclusivamente mediante RPC server-only después de aprobación verificada. No se publica ni se modifica consentimiento.
- Cambios: `supabase/migrations/063_paid_order_private_draft_link.sql`, `tests/paid-order-draft-link.test.ts` y `.github/workflows/migration-chain-postgres.yml`. Commits: `466f3c92f71c95d76df2abb4ffd6cdca4f9445b8`, `2cbbffd1813a17563a2126c0c7dc720f099d597b` y `190668b758f2d3d9b65ab80c015f19cf8fc4dd73`.
- Contratos estáticos y comprobación de CI PostgreSQL desechable ampliados para verificar trigger, bloqueo de fila y guard de archivo. CI automática del nuevo HEAD pendiente de resultado; no declarar aprobada hasta consultarlo. No se ejecutaron pruebas locales ni workflows manuales.
- Migración 063 continúa solo versionada; sin aplicación remota Supabase/Storage, Render, despliegues, recursos, dependencias ni costos.

## HITO 159 — Integridad transaccional del recorrido de contratación — 23/12/2026
- Se corrige el defecto de sintaxis detectado por la CI del Hito 158 en las dos funciones PL/pgSQL añadidas a la migración 063: guard_order_memorial_private_draft y archive_free_memorial_draft vuelven a usar delimitadores $$ completos.
- Se conserva el mismo bloqueo de fila (FOR UPDATE) en la asociación de una orden y en el archivo del borrador. La asociación rechaza borradores no propios, públicos, archivados o ya vinculados; el archivo rechaza órdenes asociadas y se ejecuta mediante RPC server-only.
- Se refuerzan los contratos de tests/paid-order-draft-link.test.ts para comprobar la sintaxis de las tres funciones de la migración, el trigger y la serialización. La cadena PostgreSQL desechable de CI verifica además SECURITY DEFINER, bloqueo de fila y ausencia de ejecución directa del trigger por anon/authenticated.
- La corrección funcional está versionada en supabase/migrations/063_paid_order_private_draft_link.sql; contrato y workflow de migraciones también actualizados. CI automática del SHA a5cd63166dcf8a631d3cb942ca7473459a78d1ba en curso al registrar esta entrada; no declarar aprobada hasta consultar los resultados finales.
- Sin pruebas locales ni workflows manuales. Sin escrituras/migraciones remotas Supabase/Storage, operaciones/despliegues Render, merge, nuevas dependencias, recursos ni costos.


### Hito 159 — verificación final CI automática
- SHA funcional/contractual verificado: `a5cd63166dcf8a631d3cb942ca7473459a78d1ba`. CI: **6/6 workflows pull_request SUCCESS y 3/3 workflows push SUCCESS (9/9)**. La cadena PostgreSQL desechable aplicó 063 y comprobó trigger, bloqueo, `SECURITY DEFINER` y grants; SUCCESS. `app-checks`: TypeScript estricto PASS, **361/361 pruebas PASS**, ESLint SUCCESS con 0 errores y 4 warnings no bloqueantes. Contrato Docker estático, inventario de vídeo, validación de audio, cola/worker/PostgreSQL y lockfile SUCCESS.
- La primera ejecución del Hito 158 había fallado en la migración 063 por delimitadores `as $`; el SHA funcional corregido indicado arriba pasó toda la CI automática. No se ejecutaron pruebas locales ni workflows manuales.
- El porcentaje global permanece en **77% estimado**: este hito convierte en verificable y seguro el flujo de contratación ya construido, pero no añade por sí solo un nuevo dominio funcional de producto; no se infla el avance por corregir una regresión bloqueante.


## HITO 160 — Recuperación de pagos rechazados/cancelados y conciliación — 23/12/2026

- Inventario breve: checkout idempotente, webhook HMAC con consulta directa a Mercado Pago, confirmación de pago, seguimiento logístico y consulta privada de órdenes ya existían. Se detectó que el webhook persistía mp_provider_status para rechazos/cancelaciones pero la orden quedaba presentada como pendiente genérica; además, /api/checkout reutilizaba la preferencia terminal anterior y no había recuperación funcional del pago.
- Nueva ruta POST /api/checkout/retry: sesión Supabase obligatoria; consulta de orden por id y user_id autenticado; solo permite pending_payment con mp_provider_status rejected o cancelled, sin mp_payment_id y con preferencia previa. Plan e importe se obtienen de DB, nunca del cliente.
- La nueva preferencia conserva la misma orden, el importe, el plan, el referido ya asociado y memorial_id. Su clave idempotente deriva de la orden y de la preferencia terminal anterior, por lo que reintentos concurrentes convergen en una sola preferencia. La actualización compara la preferencia anterior y reconcilia el resultado ante carreras.
- La recuperación no marca el pago como aprobado ni altera titularidad, borrador, vínculo de historia o consentimiento. Estados pending, in_process, authorized e in_mediation no habilitan otro intento. La única confirmación continúa siendo el webhook firmado que consulta el pago directamente al proveedor y aplica la RPC existente.
- orderPaymentStatusLabel ahora diferencia rechazo, cancelación y mediación. El retorno de checkout y «Mis órdenes» ofrecen reintento solo para estados terminales permitidos, y dejan de mostrar un mensaje de espera engañoso. El Centro de Administración permite filtrar pagos rechazados/cancelados y buscar por estado del proveedor.
- Se actualizan los contratos de tests/checkout-return-status.test.ts y la matriz de seguridad de ambas variantes. El test de retorno ya estaba incluido en test:preview; no se agrega dependencia ni migración.
- Restricciones: sin migraciones/escrituras remotas Supabase o Storage, sin operaciones ni despliegues Render, sin workflows manuales, sin Docker local, sin recursos ni costos. La función queda versionada en la rama Draft y no está activa en producción. CI automática del HEAD del hito pendiente de cierre; no declarar aprobada hasta consultar sus resultados.
- Estimación global al iniciar el cierre: 77%; recalcular después de la CI final según el alcance funcional nuevo, no por volumen de commits.


### Hito 160 — cierre de CI automática y estimación — 23/12/2026

- SHA funcional/contractual final: b2dedb34075b2c883ed18f9faf6735c08f85e6ea.
- GitHub Actions: **6/6 workflows pull_request SUCCESS y 2/2 workflows push SUCCESS (8/8)**.
- app-checks: TypeScript estricto SUCCESS; **363/363 pruebas PASS, 0 fallos**; ESLint SUCCESS. El contrato de recuperación Hito 160, los estados del titular, los filtros administrativos y la matriz de rutas quedaron dentro de la suite.
- PostgreSQL desechable y cadena de migraciones 001–042, 044 y 055–063 SUCCESS; no se añadió migración en este hito. Cola/worker/PostgreSQL SUCCESS, audio privado SUCCESS, inventario de vídeo read-only SUCCESS, Docker runtime contract estático SUCCESS (sin ejecutar contenedores), lockfile/npm reproducible SUCCESS.
- La primera pasada de CI encontró aserciones contractuales que todavía esperaban el texto previo de retorno y una condición de pago expresada con la forma anterior; se alinearon las pruebas con el copy y guard reales. La CI final del SHA indicado quedó completamente verde.
- Estimación global actualizada de **77% a 78%**: se cierra un recorrido comercial que antes no permitía recuperar una orden tras rechazo/cancelación, con API owner-scoped, preferencia idempotente, UI del titular y conciliación administrativa. El aumento es deliberadamente de un punto; no se cuenta como progreso la corrección de pruebas ni el volumen de commits.
- PR #1 permanece abierta Draft, mergeable y sin fusionar. HEAD funcional/contractual verificado: b2dedb34075b2c883ed18f9faf6735c08f85e6ea. main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- Sin workflows manuales, pruebas locales, escrituras/migraciones remotas Supabase/Storage, cambios/operaciones Render, despliegues, merge, nuevas dependencias, recursos ni costos. El documento Prompt Maestro de Mejoras Futuras permanece intacto (SHA bde231dd62e0f01800505d6312268b2b30caa014).


### Hito 160 — endurecimiento final de idempotencia y SHA definitivo

- Se endureció la clave del proveedor para recuperación: el identificador estable derivado de orden + preferencia anterior se transforma mediante SHA-256 en una clave hexadecimal de 64 caracteres, manteniendo idempotencia concurrente y evitando exceder límites del encabezado del proveedor.
- SHA funcional/contractual definitivo: 62dc524b4b75ce36896ddf83864b78595157f7ff (sustituye como referencia final al SHA intermedio b2dedb34075b2c883ed18f9faf6735c08f85e6ea).
- CI automática sobre el SHA definitivo: **6/6 pull_request SUCCESS + 2/2 push SUCCESS (8/8)**. app-checks: TypeScript estricto PASS, **363/363 pruebas PASS**, ESLint SUCCESS. PostgreSQL desechable, cola/worker, audio privado, vídeo read-only, contrato Docker estático y npm/lockfile reproducible: SUCCESS.
- La estimación global permanece en **78%**. Esta corrección endurece una capacidad ya incorporada y no añade otro punto de progreso.


## HITO 161 — Seguimiento de despacho físico y trazabilidad para el titular — 24/12/2026

- Inventario funcional breve: la contratación, verificación de pago, recuperación de intentos, asociación de borrador privado, producción, impresión y cambio logístico a despachado ya existían. El gap real era el último tramo de entrega: el panel solo capturaba un código de seguimiento, sin identificar transportista ni enlazar al rastreo; el titular debía buscar por su cuenta el sitio del operador.
- Nueva migración versionada 064_order_carrier_tracking_details.sql: agrega tracking_carrier y tracking_url a orders, con restricciones de longitud, HTTPS y consistencia entre transportista, URL y código. Sustituye la RPC de transición logística por una versión que exige esos datos al despachar, bloquea la orden con FOR UPDATE, comprueba el pago aprobado por Mercado Pago y solo admite printed → shipped. La función queda revocada a public/anon/authenticated y concedida exclusivamente a service_role.
- La auditoría administrativa registra la transición, transportista, sufijo del código y host del enlace; no copia el código completo ni la URL íntegra en el evento de auditoría.
- API administrativa: valida transportista (2–80), código (3–80) y URL HTTPS válida (hasta 500), y entrega campos de seguimiento a la consola. El formulario OrderShipmentForm sustituye el prompt libre por controles etiquetados, estado de envío y errores accesibles.
- API de estado del titular devuelve transportista y URL solo después de autenticar la sesión y consultar la orden con id + user_id. «Mis órdenes» muestra transportista, código y enlace HTTPS en pestaña nueva con noopener noreferrer. La exportación JSON del titular incluye también estos dos campos.
- Contratos nuevos en tests/order-shipment-tracking.test.ts; se incorpora el archivo a test:preview. Se amplían tests/order-tracking.test.ts y tests/admin-console.test.ts; workflow PostgreSQL aplica y verifica 064 después de 063.
- SHA funcional/contractual: 022d585796672d450b0105e46545d9a3254501db. CI automática: 6/6 workflows pull_request SUCCESS + 2/2 push SUCCESS (8/8). TypeScript estricto PASS; 368/368 pruebas PASS; ESLint SUCCESS con 0 errores y 5 advertencias no bloqueantes. PostgreSQL desechable aplicó migración 064 y verificó columnas, restricción HTTPS, RPC server-only, guard de pago y bloqueo; SUCCESS. Cola/worker/PostgreSQL, vídeo read-only, audio privado, Docker contract estático y npm/lockfile SUCCESS.
- Estimación global: 78% → 79%. Se suma un punto por completar un tramo operativo nuevo de entrega: captura de transportista/enlace, transición protegida, trazabilidad visible y exportación del dato por el titular. No se contabilizan los commits ni el volumen de pruebas como progreso separado.
- PR #1 sigue abierta Draft, mergeable y sin fusionar. main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. La migración 064 queda solo versionada; no está aplicada en Supabase remoto ni desplegada.
- Sin escrituras remotas Supabase/Storage, Render, despliegues, workflows manuales, pruebas locales, Docker, nuevas dependencias, recursos ni costos. Prompt Maestro de Mejoras Futuras permanece intacto.


## HITO 162 — Solicitud de eliminación, revisión de retenciones y cierre verificable — 24/12/2026

- Inventario funcional breve: la exportación de datos del titular ya estaba implementada; las migraciones 038–039 protegen el journal durable de transferencias de fotos frente a la eliminación de auth.users. No existía una API propia para solicitar la eliminación de cuenta ni una bandeja administrativa para revisar retenciones y evidencias. Se evita duplicar la exportación y se conserva intacta la protección del journal.
- Nueva migración versionada 065_account_deletion_requests_retention_and_verification.sql: crea ledger de solicitudes independiente de auth.users, eventos append-only, retenciones legales/contractuales/operativas y recibos inmutables de verificación. El ledger conserva un ID opaco, hash SHA-256 del correo confirmado y versión de consentimiento; no guarda el correo en claro.
- API del titular /api/account/deletion: GET owner-scoped para estado e historial; POST requiere sesión, consentimiento literal y coincidencia exacta del correo de la sesión; permite cancelar solo antes de aprobar/iniciar el tratamiento. No elimina identidad Auth, contenido ni objetos Storage.
- API administrativa /api/admin/account-deletions: GET/PATCH restringida a alcance global; permite iniciar revisión, aprobar el tratamiento, registrar retenciones con categoría, fundamento, motivo, fecha de revisión y vencimiento opcional, y liberar retenciones con motivo. La aprobación no equivale a eliminación. No hay botón ni endpoint de administración para marcar «completada».
- UI: el panel «Tu cuenta» muestra consentimiento, confirmación por correo, estado y trazabilidad de la solicitud; la consola global agrega la bandeja Privacidad, retenciones y verificaciones recibidas. La exportación permanece antes de la solicitud. Se agregan pruebas de contrato en tests/account-deletion.test.ts y se sincronizan ambas matrices API_SECURITY_MATRIX.
- El cierre de la solicitud solo se puede realizar mediante RPC service_role. Exige: ausencia de identidad en auth.users, perfil sin PII, ninguna historia del titular, ninguna retención activa y ocho verificaciones recientes aprobadas (identidad Auth, perfil, historias, pedidos, soporte, objetos Storage, journal de transferencias y auditoría). Las evidencias deben ser recientes (24 h); un fallo bloquea el cierre. El rol service_role no tiene UPDATE directo sobre solicitudes ni retenciones; las transiciones usan RPC. Eventos y verificaciones no se pueden modificar ni borrar.
- Retención: no se inventan períodos legales ni se liberan retenciones por vencimiento automático. Cada hold exige fundamento y fecha de revisión; la fecha de vencimiento es opcional y su liberación requiere motivo registrado. Los registros financieros/operativos que deban sobrevivir se verifican como retenidos o anonimizados, no se borran indiscriminadamente.
- Límite explícito de este hito: se construyó el flujo de solicitud, revisión, retención y la barrera transaccional de cierre; **el procesador que ejecuta la eliminación/anonimización real en Auth, tablas y buckets Storage aún no está implementado**. Por eso no se generaron verificaciones ficticias ni se marcó ninguna cuenta como eliminada. La RPC de cierre permanecerá inaccesible desde el navegador y fallará mientras falte cualquiera de las evidencias. Este procesador y el inventario completo de objetos por bucket quedan como el gap prioritario siguiente; las duraciones de conservación requieren política legal/operativa aprobada, no inferencias.
- CI automática del SHA funcional/documental 4fc1f3d5e58330c3ad78593a635011e959849f2b: 6/6 workflows pull_request SUCCESS + 3/3 push SUCCESS (9/9). TypeScript estricto PASS; 372/372 pruebas PASS; ESLint SUCCESS. PostgreSQL desechable aplicó 065 y verificó tablas privadas, grants, RPC server-only, revocación de UPDATE directo, eventos/verificaciones inmutables y barrera de finalización; SUCCESS. Render queue/PostgreSQL, audio privado, vídeo read-only, Docker runtime contract estático y npm/lockfile SUCCESS.
- PR #1 continúa abierta Draft, sin merge; main permanece en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. Migración 065 solo versionada y aplicada en PostgreSQL desechable de CI; no aplicada a Supabase remoto ni desplegada.
- Progreso global estimado: 79% → 80%. El punto reconoce el nuevo flujo de privacidad, retenciones auditables y cierre fail-closed; no contabiliza como terminado el procesador de borrado real.
- Sin escrituras remotas Supabase/Storage, migraciones remotas, Render, despliegues, workflows manuales, pruebas locales, Docker local, nuevas dependencias, recursos ni costos. Prompt Maestro de Mejoras Futuras permanece intacto.


## Hito 163 — procesador owner-scoped de eliminación y anonimización

- Se implementó la migración versionada `066_account_deletion_processor_manifest_and_treatment.sql` y el procesador `workers/account_deletion_processor.py`. La ejecución usa un manifiesto durable por registro y objeto, con disposiciones explícitas; no se considera terminada una solicitud por haber sido aprobada o iniciada.
- El inventario cubre los seis buckets Storage (`memorial-uploads`, `memorial-public`, `memorial-preview-temp`, `memorial-videos`, `memorial-plates`, `memorial-audio`) y las referencias owner-scoped de perfiles, memoriales, medios, borradores, render, pedidos, soporte, journals, consentimiento y relaciones comerciales.
- Las eliminaciones Storage son idempotentes y se confirman consultando la ausencia real. El procesador vuelve a descubrir objetos tardíos, los incorpora al manifiesto y reconcilia también las colas de fotos pagas, intents de render y tombstones de audio. Un inventario opcional desconocido o un objeto sin resolver bloquea el cierre.
- El tratamiento elimina contenido propio y anonimizan los campos personales de perfil, pedidos y soporte. Los pedidos y hechos financieros se conservan mediante snapshots verificables. Se preservan los journals de transferencia 038–039, auditoría, eventos de pedido/pago, consentimientos IA/restauración y eventos de publicación, vínculos familiares, cápsulas y condolencias.
- Las cuentas con grants administrativos, relaciones B2B activas, actoría de liquidaciones, placas QR pendientes, reservas de publicación o restauraciones en curso se derivan a revisión manual con motivo auditable. Los holds legales/operativos bloquean y vencen la concesión activa; el orden de bloqueo es solicitud primero y ejecución después. Una comprobación fallida registra `verification_failed`, bloquea el run y permite reanudación controlada.
- Las ocho verificaciones se emiten después de consultar el estado real de Auth, tablas, finanzas, journals y Storage. El cierre requiere manifiesto sin pendientes, ocho resultados PASS vigentes y ausencia de PII/contenido/objetos sin resolver.
- El scheduler existente del worker reconoce el procesador, pero la compuerta de liberación permanece cerrada por defecto. La migración solo fue aplicada por CI en PostgreSQL desechable; no se ejecutó tratamiento en Supabase/Storage remoto ni se habilitó producción.
- CI del SHA funcional `59e8e9e701d45aa2e8a043cba6ca9ca5f4780d46`: 6/6 workflows pull_request y 4/4 push SUCCESS; TypeScript PASS; 373/373 pruebas PASS; ESLint 0 errores y 5 advertencias no bloqueantes. La cadena PostgreSQL aplicó 066 y sus pruebas específicas de procesador, B2B y reintento YouTube finalizaron SUCCESS.
- PR #1 permanece abierta Draft, sin merge; `main` continúa en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, workflows manuales, pruebas locales, Docker local, nuevas dependencias ni recursos.
- El progreso global estimado pasa de 80% a 81%: se completa el módulo de ejecución y verificación de eliminación, pero la activación productiva y el resto de la preparación 1.0 siguen pendientes.


## Hito 164 — bandeja de notificaciones internas, persistentes y owner-scoped

- Inventario breve: el dashboard ya mostraba el historial de pedidos y el centro de soporte privado, pero no había una bandeja central para enterarse de cambios de pedido o respuestas del equipo sin abrir cada sección. Se eligió este gap por su impacto transversal en seguimiento y continuidad del titular.
- Nueva migración `067_owner_scoped_in_app_notifications.sql`: tabla `user_notifications` con feed e índice unread por titular, clave de origen única, RLS habilitada y acceso browser revocado. Triggers PostgreSQL generan avisos solo ante transiciones persistidas de pedido y mensajes de soporte con `sender_role='admin'`; no se copian cuerpos de soporte ni se crean avisos a terceros.
- API `/api/notifications`: GET autenticado, feed limitado y conteo no leído filtrados por `user_id` de la sesión; PATCH con CSRF y cuerpo estricto para marcar un aviso o todos como leídos. Nunca acepta el ID del titular desde el cliente. Las lecturas y mutaciones usan `private, no-store`.
- UI `NotificationCenter` integrada en Mi espacio, con contador de pendientes, fecha, categorías pedido/soporte, destinos internos, actualización, lectura individual y lectura masiva. Se añadió navegación «Avisos».
- Idempotencia por `source_key`; contenido, titular, destino y fecha inmutables; el estado de lectura solo avanza de no leído a leído. La bandeja es interna, sin proveedor de correo, push ni servicio externo, por lo que no añade costos.
- Integración de privacidad: el procesador owner-scoped incluye `user_notifications` en el manifiesto; una RPC service_role elimina los avisos solo después de sellar y limpiar Storage y exige que cada fila existente esté en el manifiesto. Los triggers dejan de generar nuevas notificaciones cuando la solicitud está en procesamiento, verificación fallida o completada. La verificación de datos de soporte/comunicaciones falla si quedan avisos del titular.
- Se actualizan ambas matrices API_SECURITY_MATRIX a 61 rutas y el workflow PostgreSQL aplica 067, verifica grants/índices/triggers/RPC server-only y ejecuta la prueba de integración de eventos y borrado.
- SHA funcional/documental: `392e9d0c312b9dd0bdd3784af8d7b0f68cb8b80a`. CI automática: 6/6 workflows pull_request SUCCESS + 3/3 push SUCCESS (9/9). TypeScript estricto PASS; 377/377 pruebas PASS; ESLint 0 errores y 5 warnings no bloqueantes. PostgreSQL desechable aplicó 067 y pasó los tests de notificación por transición de pedido/respuesta de soporte, erasure manifest y eliminación de filas; Render queue, audio privado, inventario read-only y Docker contract SUCCESS.
- PR #1 sigue abierta Draft, sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. La migración 067 solo fue aplicada por CI en PostgreSQL desechable; no se realizaron escrituras remotas Supabase/Storage, despliegues ni cambios Render.
- Progreso global estimado: 81% → **82%**. Se suma un punto por completar el canal interno de novedades del titular y su integración con el ciclo de eliminación; no se contabilizan commits ni pruebas como progreso separado.


### Cierre documental del Hito 164

- El SHA funcional de código es `392e9d0c312b9dd0bdd3784af8d7b0f68cb8b80a`; en él la CI fue 6/6 PR + 3/3 push SUCCESS y 377/377 pruebas.
- El HEAD documental resultante de los tres anexos append-only es `6b6c23ab1f041ffa5ebd0e7e4d9d69b14df69d24`; su CI automática final fue 6/6 pull_request SUCCESS + 2/2 push SUCCESS (8/8).
- PR #1 permanece abierta Draft y sin merge. `main` verificada en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El Prompt Maestro de Mejoras Futuras conserva SHA `bde231dd62e0f01800505d6312268b2b30caa014`.


## Hito 165 — catálogo comercial con precios dinámicos coherentes

- Inventario funcional breve: ya existían edición administrativa de precios, catálogo de planes, checkout Mercado Pago, órdenes idempotentes, portal de aliados y pedidos de mostrador con consentimiento de contacto. El gap comprobado era que la UI pública, el checkout y el flujo B2B seguían usando importes estáticos del código: editar el precio en `plans` provocaba bloqueo por discrepancia o mostraba importes antiguos.
- Se completa el circuito sin repetir el panel administrativo: `plans.price_ars` pasa a ser la fuente de verdad para portada, página de checkout, endpoint de checkout y pedidos de mostrador B2B.
- Nuevo `src/lib/commercial-catalog.ts`: combina inclusiones y límites de planes ya definidos con precios leídos del catálogo. Rechaza importes inválidos o catálogos incompletos y nunca cae silenciosamente en precios de referencia antiguos.
- `src/app/page.tsx` consulta el catálogo en servidor, sin caché, y entrega los importes vigentes a `ModernLandingShell`. Si la consulta falla o falta un plan, la UI informa que el catálogo no está disponible y no muestra precios obsoletos.
- `src/app/checkout/[plan]/page.tsx` obtiene el precio vigente del catálogo. `/api/checkout` vuelve a leer el precio desde la base de datos, exige que coincida con el importe mostrado al usuario y usa únicamente el precio del servidor al crear la orden/preferencia Mercado Pago. Si el precio cambió mientras la página estaba abierta, devuelve conflicto, invalida la clave de idempotencia del intento y refresca la cotización antes de permitir continuar.
- Los importes de órdenes existentes siguen siendo snapshots inmutables: una modificación posterior del catálogo no recalcula órdenes ni comisiones ya generadas. Una clave de checkout ligada a un importe anterior no reutiliza una orden con precio diferente.
- `src/app/partner/page.tsx` y `CounterOrderForm` muestran los mismos precios actuales. `/api/partner/counter-orders` consulta el catálogo del servidor, valida el precio mostrado como expectativa (nunca como autoridad), y almacena el importe de la base de datos. Si cambió la cotización, bloquea el registro, actualiza el formulario y permite reintentar con una clave nueva. Se mantienen consentimiento explícito de contacto e idempotencia.
- No se añadió migración ni dependencia: la edición de precio existente ya persiste en `plans`; el hito conecta sus consumidores. No se alteran inclusiones de planes, snapshots históricos, pagos verificados, atribución ni tasa de comisión.
- Pruebas de contrato agregadas/actualizadas en `tests/commercial.test.ts`, `tests/payment-checkout.test.ts` y `tests/partner-portal.test.ts`: mapeo de precios dinámicos, rechazo de catálogo incompleto/importes inválidos, expectativa de precio, retry seguro y eliminación de precios hardcodeados de las interfaces.
- SHA funcional validado: `83021e4076a18835e4dc4175a6355b8a610c1fd6`. CI automática: 6/6 workflows pull_request SUCCESS + 2/2 push SUCCESS (8/8). TypeScript estricto PASS; 380/380 pruebas PASS; ESLint 0 errores y 5 warnings no bloqueantes. PostgreSQL/worker integration, migraciones hasta 067, audio privado, vídeo read-only, Docker contract y npm/lockfile SUCCESS.
- No se ejecutaron pruebas locales ni workflows manuales. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni nuevos recursos. PR #1 continúa abierta Draft y sin merge; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- Progreso global estimado: 82% → **83%**. El punto refleja la coherencia de precios entre administración, presentación B2C, checkout y canal B2B, no el número de commits ni de pruebas.


### Cierre de verificación Hito 165

- SHA funcional de implementación: `83021e4076a18835e4dc4175a6355b8a610c1fd6`.
- HEAD documental previo a este cierre append-only: `7850b0a3105da748477b691cdb00583f2b410fb8`. CI automática de ese HEAD: 6/6 workflows pull_request SUCCESS + 2/2 push SUCCESS (8/8).
- App checks: TypeScript estricto PASS; **380/380 pruebas PASS, 0 fallos**; ESLint 0 errores y 5 warnings no bloqueantes. Migración chain, PostgreSQL worker integration, audio privado, vídeo read-only y Docker contract SUCCESS.
- PR #1 abierta Draft, sin merge; main intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no se modificó y conserva SHA `bde231dd62e0f01800505d6312268b2b30caa014`.
- No pruebas locales ni workflows manuales; no escrituras remotas Supabase/Storage, migraciones remotas, Render ni despliegues. Sin costos ni recursos nuevos.
- Progreso global estimado: **83%**.

## HITO 166 — trabajador independiente para eliminación de cuentas (2026-12-25)

- El procesador transaccional existente `workers/account_deletion_processor.py` se conserva como única autoridad de inventario, manifiesto, tratamiento, eliminación Auth y ocho verificaciones. No duplicar su lógica.
- Se añade `workers/account_deletion_worker.py` como proceso independiente y supervisado. Ejecuta como máximo una solicitud aprobada por ciclo, conserva el lease durable para reintentos y emite heartbeat propio durante operaciones prolongadas.
- `workers/worker_supervisor.py` incorpora el proceso `account-deletion` y su umbral de heartbeat. El supervisor puede reiniciarlo independientemente de render y YouTube; el apagado conserva la terminación/recolección de procesos.
- Se elimina el scheduler de eliminación del proceso render para evitar doble ejecución y acoplamiento: el nuevo proceso dedicado es el único consumidor.
- La compuerta `ACCOUNT_DELETION_PROCESSOR_RELEASED` requiere el literal `true`. Si está cerrada, el proceso solo emite heartbeat `disabled`: no crea cliente Supabase, no consulta PostgreSQL/Auth y no toca Storage. No se configura ni abre la compuerta en este hito.
- Incluso con la compuerta abierta, el procesador solo selecciona solicitudes aprobadas y mantiene las derivaciones de revisión manual, retenciones, propiedad verificable, manifiesto inmutable, confirmación exacta de ausencia Storage y las ocho verificaciones vigentes. No convertir aprobación en finalización.
- Se agregan pruebas unitarias aisladas para latch cerrado sin I/O, apertura literal, límite de una solicitud, reutilización del cliente y heartbeat. El contrato Docker estático y la CI de supervisor se amplían para PR; no se ejecutan pruebas localmente.
- No se añade migración, dependencia, servicio, recurso ni configuración de Render. No se ejecutan operaciones remotas, tratamientos reales, despliegues ni workflows manuales.
- La interfaz administrativa conserva la distinción entre disabled, processing, blocked/manual review, verification failed y completed; solo las ocho verificaciones del procesador pueden habilitar el estado final.

## HITO 167 — observabilidad administrativa del trabajador de privacidad

- El gap encontrado tras el Hito 166 era que el supervisor ya incluía el proceso `account-deletion`, pero la bandeja administrativa de privacidad no mostraba su disponibilidad real. Una solicitud aprobada podía quedar visible sin que el administrador distinguiera worker listo, en tratamiento, deshabilitado por latch, degradado o sin telemetría.
- `GET /api/admin/account-deletions` consulta el endpoint local `127.0.0.1:WORKER_HEALTH_PORT/healthz` solo después de validar sesión y alcance global. La lectura tiene timeout corto, no-store y fallback `unknown`; no depende de servicios externos ni escribe datos.
- La API extrae únicamente estado normalizado, proceso vivo, antigüedad del heartbeat y contador de reinicios del worker `account-deletion`. No expone PID, último error, variables de entorno, secretos, rutas internas ni snapshots de otros workers.
- La bandeja `AccountDeletionInbox` distingue Disponible, Procesando, Tratamiento deshabilitado, Degradado y Estado desconocido. Explica expresamente que la compuerta cerrada significa que no se ejecutan eliminaciones. Un estado de worker saludable nunca equivale a una solicitud completada.
- El contrato de contenedor se actualiza para esperar los tres procesos (render, YouTube y account-deletion), verificar su presencia y preservar la independencia de reinicios. La prueba de integración viva sigue opt-in y no se ejecuta en este hito.
- `start.sh` y el docstring del supervisor se alinean con el conjunto real de procesos.
- No se agregan migraciones, escrituras Supabase/Storage, endpoints públicos, permisos nuevos, secretos ni configuración remota. No se abre `ACCOUNT_DELETION_PROCESSOR_RELEASED`.
- Los contratos automáticos incluyen el nuevo estado administrativo y el inventario de los tres workers. No se ejecutan pruebas locales ni workflows manuales.

## HITO 168 — directorios administrativos completos y consultables (2026-12-25)

- Gap funcional: la bandeja de órdenes limitaba la consulta a las 100 más recientes y el directorio de homenajes a las 150 más recientes. La búsqueda posterior en el navegador solo podía encontrar elementos ya incluidos en esos recortes, ocultando órdenes/homenajes anteriores.
- Se completa la consulta paginada del lado del servidor para ambos directorios, con páginas de 50 registros, orden estable por fecha e ID, desplazamiento validado, indicador `hasMore` y `nextOffset`.
- Órdenes: búsqueda de comprador (nombre/correo), identificador exacto de orden y código de seguimiento; filtros por estado logístico y por pagos rechazados/cancelados consultados en servidor. La API no devuelve el identificador de pago ni el ID interno del titular.
- Homenajes: búsqueda por nombre, slug y nombre del titular. La respuesta sigue limitada a metadatos operativos necesarios y elegibilidad de placa; no incluye biografía, ubicación, galería ni datos privados del homenaje.
- UI administrativa: botón Buscar/Enter, filtros server-side y acciones «Cargar más órdenes» / «Cargar más homenajes». Los elementos ya cargados se deduplican al anexar páginas; se mantienen las acciones existentes de impresión, despacho y generación de placas, sin alterar su autorización.
- La paginación y la búsqueda usan consultas autenticadas existentes, `no-store`, validación de offsets y límites acotados. No se agregan tablas, migraciones, dependencias, servicios, roles ni permisos.
- Contratos de CI ampliados para verificar paginación, límites, búsqueda server-side y continuidad de los directorios. No se ejecutaron pruebas locales; la CI automática posterior a los commits funcionales queda pendiente de consulta.
- No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni operaciones manuales de CI. La compuerta del procesador de privacidad permanece cerrada.
- Progreso global estimado: 85% → **86%**, por eliminar los topes que impedían encontrar registros históricos en dos herramientas administrativas centrales; no se contabilizan commits ni pruebas como avance funcional.

### Cierre de verificación Hito 168 — 25/12/2026

- SHA funcional verificado: `be06c03d597b93de20fe34dcd3fa9aa79b3cfe43`.
- CI automática en ese SHA: **9/9 SUCCESS** (7 workflows `pull_request` + 2 workflows `push`). No se iniciaron ni reintentaron workflows manualmente.
- App checks: TypeScript estricto SUCCESS; **382/382 pruebas PASS, 0 fallos**; ESLint SUCCESS con 0 errores y 5 warnings no bloqueantes preexistentes en componentes ajenos al directorio.
- Docker runtime contract, worker supervisor, PostgreSQL/cola, migraciones 001–067 según matriz, audio privado, vídeo read-only, landing/preview/B2B y lockfile reproducible: SUCCESS. Las pruebas PostgreSQL se ejecutaron en el entorno desechable de CI, no en Supabase remoto.
- PR #1 continúa abierta Draft, sin merge; HEAD `be06c03d597b93de20fe34dcd3fa9aa79b3cfe43`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- El HEAD documental posterior a este cierre append-only tendrá solo cambios de documentación; la CI 9/9 corresponde al SHA funcional indicado arriba y no debe atribuirse a un commit documental posterior.
- Prompt Maestro de Mejoras Futuras no se modificó. Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias ni recursos nuevos.
- Progreso global estimado: **86%**.

## HITO 169 — historial de auditoría global consultable y paginado (2026-12-25)

- Gap funcional verificado en el inventario: `GET /api/admin/audit` devolvía únicamente los 100 eventos más recientes, sin filtros ni acceso incremental a registros históricos. El panel global no podía reconstruir eventos anteriores al recorte.
- La API de auditoría incorpora páginas de 50 eventos, offset validado y acotado, orden estable por `created_at DESC, id DESC`, y metadatos `hasMore` / `nextOffset`.
- Filtros aplicados en servidor por acción exacta, tipo de destino (`order`, `user_access`, `platform`) e ID UUID del destino. Se rechazan filtros malformados y tipos no permitidos.
- El panel global incorpora controles accesibles para aplicar filtros y cargar más eventos; conserva el snapshot mientras se consulta, evita duplicados y descarta respuestas obsoletas al cambiar filtros o refrescar.
- La consulta sigue requiriendo alcance administrativo global, usa `no-store` y expone solo los campos de auditoría ya previstos por el esquema. No se agregaron datos privados de homenajes, mensajes, contenido narrativo, nuevas capacidades de escritura ni permisos.
- No se agregaron tablas, índices, migraciones, dependencias, servicios, roles ni recursos. No se modificó la política append-only ni el proceso que genera eventos.
- CI de partida en HEAD documental `dbf2f4a4b81708dc82ec6b191632e9409b6a5c36`: 9/9 SUCCESS. La CI automática del cambio funcional se verificó en `74dacd4601ddbd9b1046130302a97f31ad714ddf`: 9/9 SUCCESS (7 `pull_request` + 2 `push`).
- Verificación de aplicación: TypeScript estricto SUCCESS; **383/383 pruebas PASS, 0 fallos**; ESLint SUCCESS con 0 errores y 5 warnings. Los contratos de worker, Docker, PostgreSQL/cola, migraciones según matriz, audio privado, vídeo read-only, landing/preview/B2B y lockfile también SUCCESS.
- Dos ejecuciones automáticas iniciales señalaron expresiones de contrato de prueba demasiado rígidas ante espacios en el código; se corrigieron las aserciones, sin alterar la lógica de la funcionalidad. La validación final terminó 9/9 SUCCESS. No se ejecutaron pruebas locales ni workflows manuales.
- Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, operaciones manuales de CI, ni apertura de compuertas de tratamiento.
- PR #1 permanece abierta Draft y sin merge; `main` permanece intacta. El cierre registrará los SHA finales exactos después de actualizar los documentos rectores.
- Progreso global estimado: 86% → **87%**, por recuperar trazabilidad histórica útil en el control administrativo global; no se cuentan commits ni pruebas como avance funcional.


## HITO 170 — cola administrativa de denuncias de condolencias paginada

La bandeja administrativa de denuncias de mensajes públicos debe permitir recorrer toda la cola abierta, no solo una ventana inicial de registros. La lectura se realiza mediante RPC PostgreSQL server-only, con autorización administrativa vigente (operations o global), páginas de 50 filas, offset entero acotado (0–100.000), orden estable por fecha ascendente e ID ascendente, y lectura adicional de una fila para determinar hasMore. La API responde reports, nextOffset y hasMore, con no-store; rechaza offsets malformados o fuera de rango.

La interfaz conserva las tarjetas ya cargadas, permite «Cargar más denuncias», deduplica por ID y descarta respuestas obsoletas. Los errores de una carga incremental permiten reintentar. Resolver o descartar sigue siendo una decisión administrativa auditada y versionada; nunca oculta ni elimina el mensaje público, ni sustituye la decisión de publicación del titular. La migración 068 agrega una sobrecarga paginada de la RPC sin retirar la firma anterior, y la CI valida su existencia, orden, offset y privilegios exclusivamente en PostgreSQL desechable. No aplicar esta migración en Supabase remoto como parte de este hito.


## HITO 171 — historial completo y paginado de notificaciones privadas

La bandeja del usuario no debe limitar el historial visible a los 50 avisos más recientes. El endpoint autenticado GET /api/notifications admite offset decimal no negativo, limitado a 100.000, y devuelve páginas de 50 filas más una fila de control para calcular hasMore. La consulta debe mantener el filtro por user_id derivado exclusivamente de auth.getUser(), orden determinista created_at DESC, id DESC, cabeceras private/no-store y contador unreadCount global del titular. Responder notifications, unreadCount, hasMore y nextOffset. Rechazar offset malformado, inseguro o fuera del límite.

El centro de notificaciones del dashboard debe conservar los avisos cargados, ofrecer «Cargar más avisos», deduplicar por ID y descartar respuestas obsoletas. Una carga incremental fallida conserva la página ya visible y permite reintentar. No mostrar un estado vacío si la primera consulta falló. Mantener intactos el marcado individual/masivo de lectura, los enlaces permitidos y el aislamiento por titular. No crear nuevos tipos de notificación, destinatarios, permisos, migraciones o canales externos. La bandeja sigue derivándose de eventos persistidos de órdenes y respuestas administrativas de soporte.


## HITO 172 — historial completo de soporte para titulares y administración

El Centro de soporte ya permitía crear solicitudes, responder y consultar conversaciones privadas, pero los listados estaban truncados: el titular solo recibía las 50 solicitudes más recientes y la bandeja administrativa solo las 100 primeras. Esta limitación impedía consultar el historial completo.

La API del titular y la API administrativa incorporan paginación server-side de 50 solicitudes, offset decimal entero acotado (0–100.000), lectura de una fila adicional para determinar hasMore, nextOffset y orden estable por last_activity_at DESC, id DESC. La bandeja administrativa conserva el filtro de estado. Ambas respuestas son private/no-store.

Los paneles de titular y administración incorporan «Cargar más», contador de conversaciones cargadas, anexado sin duplicados y protección frente a respuestas obsoletas. Un fallo incremental conserva los elementos ya visibles y permite reintentar; el estado vacío no sustituye un error inicial. Se mantienen los mensajes privados y las mutaciones existentes. La consulta del titular sigue derivando user_id exclusivamente de auth.getUser(); la bandeja administrativa exige getAdminContext(). No se modifican el esquema, las RPC, RLS, los roles, los permisos ni la política append-only de mensajes.

No se agregaron migraciones, escrituras remotas Supabase/Storage, recursos, dependencias ni costos. No hubo cambios Render, despliegues, pruebas locales ni workflows manuales.


## HITO 173 — historial completo de solicitudes de privacidad en la consola global

La bandeja administrativa de solicitudes de eliminación de cuentas no debe quedar limitada a las 100 solicitudes más recientes. GET /api/admin/account-deletions admite offset decimal entero validado entre 0 y 100.000, entrega páginas de 50 solicitudes y consulta una fila adicional para determinar hasMore; responde nextOffset y mantiene orden estable por requested_at DESC, id DESC.

La consulta de solicitudes, retenciones, eventos, verificaciones y ejecuciones del procesador queda acotada al conjunto de IDs de la página actual. La autorización continúa exigiendo alcance administrativo global; se mantienen private/no-store, campos operativos ya previstos y el estado normalizado del worker. El panel permite «Cargar más solicitudes», muestra el número cargado, deduplica por ID, descarta respuestas obsoletas y conserva los registros visibles ante errores incrementales.

Se corrige además la validación decimal del puerto de salud local del worker para que acepte exclusivamente dígitos, sin alterar su consulta local de solo lectura.

No se habilita ACCOUNT_DELETION_PROCESSOR_RELEASED, no se ejecuta tratamiento ni eliminación de cuentas y no se alteran retenciones, verificaciones, manifiestos, RPC, esquema, RLS o permisos. Sin migraciones, escrituras remotas Supabase/Storage, cambios Render, despliegues, dependencias ni recursos nuevos.


## HITO 174 — libro de comisiones B2B completo y paginado

El panel administrativo de comisiones no debe presentar un historial parcial por límites fijos. La RPC server-only `admin_list_partner_commission_dashboard` devuelve páginas independientes de 50 aliados activos, órdenes elegibles e historial de liquidaciones, con offsets enteros validados, orden estable, `hasMore` y `nextOffset`.

Las órdenes pagadas solo se consideran elegibles si Mercado Pago está aprobado, existe fecha y referencia de pago, la comisión es positiva y existe snapshot de tasa. La exclusión de liquidaciones se realiza con `NOT EXISTS` sobre el ledger completo; no se utiliza una lista limitada de IDs. La lectura exige grant administrativo vigente y la RPC solo es ejecutable por `service_role`. La API y el panel conservan respuestas privadas/no-store, paginación independiente, deduplicación y protección frente a respuestas obsoletas. La RPC transaccional de registro, la inmutabilidad del ledger, la auditoría y la prevención de doble liquidación permanecen intactas.

Migración versionada: `069_paginate_partner_commission_dashboard.sql`. La migración no se aplica en Supabase remoto desde este flujo. No habilitar lectura directa del ledger, transferencias de fondos, publicación de videos ni acciones que alteren relaciones B2B. Mantener los dos tipos de cuenta Usuario y Administrador de la plataforma.

CI automática del SHA funcional `b8e672b2d5edfa3890885f24d0f695805f32c6b1`: 9/9 workflows SUCCESS (7 pull_request, 2 push). Sin pruebas locales ni workflows manuales. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias o costos.

Progreso global estimado: 91% → **92%**.


## HITO 175 — paginación del inventario administrativo multimedia

El inventario de producción multimedia del panel de administración debe recorrer el historial completo de trabajos sin el límite fijo de 100. La API `GET /api/admin/videos` admite `offset` entero no negativo con tope 100.000, mantiene el filtro opcional de estado YouTube y consulta páginas de 100 más una fila de anticipación para informar `hasMore` y `nextOffset`. El orden es estable por `updated_at DESC, id DESC`.

La respuesta incluye exclusivamente metadatos administrativos ya autorizados y mantiene `Cache-Control: private, no-store, max-age=0` y `Vary: Cookie`. Los trabajos sin MP4 privado siguen incluidos. La interfaz incorpora «Cargar más trabajos», deduplicación por ID, descarte de respuestas obsoletas y conservación de las filas cargadas si falla una página posterior. Los indicadores aclaran que resumen únicamente los trabajos ya cargados; el filtro de render sigue aplicándose sobre ese conjunto.

La paginación es de solo lectura. No altera el worker, la cola, las políticas OAuth/YouTube, la privacidad `private`, la reproducción temporal del titular, el almacenamiento privado ni la RPC auditada de reintento manual. No hay reintentos automáticos ni acciones de publicación. Sin migraciones nuevas ni escrituras remotas.

CI automática del SHA funcional `ea7e6f016739dd4fced76acbb0a1ee40b9072443`: **9/9 SUCCESS** (7 pull_request, 2 push). Incluye TypeScript estricto, suite de aplicación, ESLint, pruebas PostgreSQL aisladas, cadena de migraciones, inventario de video read-only, supervisor, audio privado y contratos Docker sin ejecución de contenedores. No se iniciaron ni reintentaron workflows manualmente y no se ejecutaron pruebas locales.

Progreso global estimado: 92% → **93%**.


## HITO 177 — biblioteca personal de historias paginada (2026-12-26)

- La biblioteca del dashboard deja de depender de una consulta sin rango explícito. La primera carga trae hasta 50 historias del titular; la API privada `GET /api/dashboard/stories?offset=N` devuelve páginas incrementales de 50 con desempate estable por ID y metadatos `hasMore/nextOffset`.
- La ruta verifica la sesión con Supabase Auth, filtra obligatoriamente por `user_id` del titular y responde `private, no-store` con `Vary: Cookie`. No recibe ni confía en un user_id del navegador.
- La interfaz anexa páginas sin duplicar IDs, bloquea cargas concurrentes, conserva los registros visibles ante errores incrementales y anuncia estados de carga/error. La búsqueda y los filtros son locales a las páginas ya cargadas; el texto lo aclara y el usuario puede cargar más para ampliar el conjunto.
- Los contadores del dashboard identifican el alcance cargado y no presentan el primer bloque como total global. No se agregaron datos personales, permisos, roles, migraciones, dependencias, servicios ni operaciones de publicación.
- No se modificaron el contenido de historias, fotos, consentimientos, publicación, familiares ni cápsulas del tiempo. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, pruebas locales ni workflows manuales.
- La CI automática del SHA funcional y la validación de TypeScript/ESLint/tests se consignan únicamente después de su finalización; los commits documentales posteriores no se atribuyen validaciones que no ejecutaron.
- Progreso global estimado: 93% → 94%, por resolver el acceso incremental a bibliotecas extensas del titular sin debilitar aislamiento ni privacidad.


### Cierre de verificación Hito 177 — 2026-12-26

- SHA funcional final validado: `1c1cfcfbd7f95cce5aa7c6128843e214d3b94fc5`.
- CI automática del SHA funcional: **9/9 SUCCESS** (7 `pull_request` + 2 `push`). TypeScript estricto SUCCESS; tests de aplicación SUCCESS; ESLint SUCCESS. Contratos de API/security matrix, worker, Docker sin ejecución de contenedor, PostgreSQL desechable, audio privado, vídeo read-only, migraciones según matriz y lockfile reproducible: SUCCESS.
- La primera ejecución detectó la ausencia de la ruta nueva en las dos matrices de seguridad; se añadió la fila y una prueba de autorización owner-scoped. La CI también señaló contratos estáticos que esperaban el estado local previo de la biblioteca; se actualizaron para comprobar el estado paginado. La ejecución automática final concluyó 9/9 SUCCESS. No se reintentaron workflows manualmente.
- La nueva ruta aparece en ambas matrices; los tests de inventario y conteo quedaron sincronizados con las 62 rutas API actuales.
- PR #1 abierta Draft, sin merge. `main` intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El HEAD documental final se registra en el commit de cierre.
- El archivo `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, costos o recursos nuevos.


## HITO 178 — revocación del consentimiento de eliminación antes del inicio del tratamiento (2026-12-26)

La solicitud de eliminación de cuenta debe seguir siendo revocable después de su aprobación administrativa, siempre que el procesador todavía no haya iniciado ninguna ejecución durable. La aprobación no sustituye el consentimiento vigente del titular.

- La migración versionada `070_revoke_deletion_consent_before_processing.sql` reemplaza `withdraw_account_deletion_request`. La RPC bloquea primero la fila de solicitud (`FOR UPDATE`), valida que el estado sea `requested`, `reviewing`, `on_hold` o `approved`, y comprueba que no exista ninguna fila en `account_deletion_processing_runs`.
- La cancelación se registra como evento append-only con el estado desde el que se retiró el consentimiento y `processing_started=false`. La función continúa siendo ejecutable exclusivamente por `service_role`.
- El bloqueo de la fila de solicitud respeta el mismo orden de locks que `begin_account_deletion_run`. Si la revocación obtiene el lock primero, la solicitud pasa a `withdrawn` y el worker ya no puede iniciar. Si el worker crea primero la ejecución y cambia la solicitud a `processing`, la revocación se rechaza.
- La existencia de cualquier ejecución durable impide cancelar, incluso si el run está bloqueado, fallido o su lease venció: pudo existir tratamiento parcial y no es seguro presentar esa solicitud como cancelada antes del inicio.
- `GET /api/account/deletion` consulta la existencia del run y devuelve `canWithdraw` calculado en servidor. Si esa consulta falla, la API responde error privado/no-store y no habilita la cancelación por inferencia.
- `AccountDeletionRequest` muestra «Cancelar solicitud» únicamente cuando el servidor confirma que todavía no existe ejecución. La UI explica la ventana de revocación tras la aprobación y por qué una retención posterior al inicio no equivale a cancelar.
- Pruebas de contrato y PostgreSQL verifican cancelación aprobada antes de crear el run, rechazo del inicio posterior y rechazo de revocación una vez creado el run.
- No se abrió `ACCOUNT_DELETION_PROCESSOR_RELEASED`, no se ejecutó el worker ni se eliminó o modificó ningún dato real. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, costos ni recursos nuevos.
- CI automática del SHA funcional `131c582771c0b4503b0799648aae706e6ab49085`: **10/10 SUCCESS** (7 `pull_request` + 3 `push`). TypeScript estricto, suite de aplicación, ESLint, migración 070 y pruebas PostgreSQL desechables finalizaron correctamente. No se iniciaron ni reintentaron workflows manualmente.
- PR #1 continúa abierta Draft y sin merge; `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. La comparación de ramas al cierre documental se registra en el cierre del hito.
- El Prompt Maestro de Mejoras Futuras no se modificó.
- Progreso global estimado: **94% → 95%**. Estimación manual de cobertura funcional; no es una métrica automática.


## HITO 179 — historial público completo del libro de condolencias (2026-12-26)

La página pública de cada homenaje debe permitir recorrer el historial de mensajes aprobados sin truncarlo al límite inicial de lectura del proveedor.

- La carga inicial obtiene 50 mensajes aprobados y una fila adicional para detectar si existen páginas siguientes. El orden es determinista: `created_at DESC, id DESC`.
- La ruta ya existente `GET /api/public/memorials/[slug]/condolences` incorpora lectura paginada con offset entero no negativo y tope 100.000. Consulta exclusivamente `public_memorial_condolences`, la vista pública de proyección que solo contiene mensajes aprobados y está condicionada por publicación y consentimiento de condolencias vigente.
- La UI pública añade «Cargar más mensajes», mantiene los mensajes existentes si la lectura incremental falla, valida la forma de la respuesta y deduplica por ID. No modifica la presentación ni los controles del envío, moderación, denuncias o velas virtuales.
- Las respuestas son `no-store`; no se exponen filas pendientes, datos de moderación, IDs internos de titular ni columnas de tablas privadas. No se crea una ruta nueva, tabla, vista, migración o dependencia.
- La restauración facial IA ya estaba integrada en `PaidMemorialPhotoGallery` con consentimiento, cuota y reemplazo opcional; no se duplicó esa capacidad.
- CI automática del SHA funcional `9c950c339b9bbda76f5d6da5d273cce783bede69`: **9/9 SUCCESS** (7 `pull_request` y 2 `push`). TypeScript estricto, suite de aplicación, ESLint, PostgreSQL desechable, cola/supervisor, inventario de video read-only, audio privado, contrato Docker estático y lockfile/npm reproducible finalizaron correctamente.
- Las matrices `API_SECURITY_MATRIX_HITO_036.md` y `API_SECURITY_MATRIX_HITO036.md` documentan que la ruta pública existente admite GET/POST y diferencian lectura pública aprobada de envío moderado.
- Sin migraciones, escrituras remotas Supabase/Storage, pruebas locales, cambios Render, despliegues, workflows manuales, dependencias, recursos ni costos. El Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: **95% → 96%**. Estimación manual de cobertura funcional, no métrica automática.


## HITO 180 — historial completo de órdenes del titular, paginado y privado (2026-12-26)

El espacio personal no debe consultar todas las órdenes del titular ni todos sus eventos de seguimiento en una única carga. El historial se presenta en páginas incrementales para mantener una entrada rápida y permitir recorrer compras antiguas sin depender del límite de respuesta del proveedor.

- La carga inicial del dashboard obtiene 50 órdenes más una fila de anticipación; el orden estable es `created_at DESC, id DESC`.
- La ruta autenticada `GET /api/dashboard/orders?offset=N` devuelve páginas de 50, metadatos `hasMore/nextOffset` y eventos de seguimiento asociados exclusivamente a los IDs de las órdenes de esa página.
- El titular se deriva de `supabase.auth.getUser()`; tanto la carga inicial como la API filtran por el `user_id` de la sesión. No se acepta ni se confía en una identidad enviada por el navegador.
- La interfaz incorpora «Cargar más órdenes», contador de órdenes cargadas, bloqueo de solicitudes concurrentes, validación de la respuesta, deduplicación de órdenes/eventos y conservación de filas visibles ante errores incrementales. El historial de cambios se mantiene asociado a su orden.
- La tarjeta resumen aclara que el indicador de pagos verificados corresponde al bloque reciente cargado, no a un total global.
- Para no degradar el acceso de historias ya existentes, el dashboard recupera de forma separada y owner-scoped las órdenes vinculadas a las primeras 50 historias; esa consulta acotada mantiene las comprobaciones de pago y elegibilidad del plan Legado sin volver a cargar todo el historial de compras.
- Ambas matrices de seguridad documentan la ruta nueva. La respuesta utiliza `private, no-store` y `Vary: Cookie`.
- No se agregan tablas, migraciones, permisos, roles, dependencias, proveedores ni recursos. No se modifican pagos, reintentos, checkout, despacho, eventos ni workers. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni pruebas locales.
- La CI automática de la implementación y del cierre documental se consignará solo después de observar sus resultados; no se inician ni reintentan workflows manualmente.
- El Prompt Maestro de Mejoras Futuras permanece sin cambios.

Progreso global estimado: **96% → 97%**. Estimación manual de cobertura funcional; no es una métrica automática.


### Aclaración de continuidad — elegibilidad al paginar la biblioteca (Hito 180)

- La paginación de `GET /api/dashboard/stories` también devuelve, para los IDs de orden vinculados a esa página y verificados bajo el mismo titular autenticado, los conjuntos `verifiedPaidOrderIds` y `capsuleEligibleOrderIds`.
- `StoryCollection` incorpora esos conjuntos de forma acumulativa y deduplicada al anexar cada página. Así, las capacidades ya existentes de placas QR y cápsulas Legado no se pierden al cargar historias antiguas que no pertenecen a las órdenes recientes.
- La consulta de elegibilidad permanece acotada a los IDs de órdenes de las historias de la página, con filtro adicional por `user_id`; no se restaura la consulta ilimitada del historial de órdenes.
- Esta precisión conserva el comportamiento previo de Hito 177 y no amplía permisos ni cambia las reglas de pago.


### Verificación de cierre — Hito 180 (2026-12-26)

- Commit funcional verificado: `beed73f25c857128ddc51f3c01fbf27014e07449`.
- CI automática: **9/9 SUCCESS** — 7 workflows `pull_request` y 2 workflows `push`. Sin iniciar ni reintentar workflows manualmente.
- Pasaron TypeScript estricto, ESLint, pruebas automatizadas de aplicación y wizard, validación de migraciones en entorno aislado, integración PostgreSQL/cola/supervisor, helpers de audio privado, inventario de video de solo lectura y contratos estáticos de Docker/npm.
- PR #1 permanece abierta, Draft y sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no fue modificado (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias o costos nuevos.



## HITO 181 — filtros server-side del historial multimedia

El panel administrativo multimedia ya pagina los trabajos de render y sincronización de YouTube en bloques de 100. El filtro de estado de render no debe aplicarse solo sobre las páginas descargadas: `GET /api/admin/videos` acepta `renderStatus` con allowlist (`pending`, `processing`, `completed`, `failed`) y aplica el filtro a `render_jobs.status` en servidor. Puede combinarse con el estado YouTube y la paginación existente, conservando orden estable, `hasMore/nextOffset`, autorización administrativa, `private, no-store` y metadatos seguros. La UI reinicia el offset al cambiar filtros y los mantiene al cargar páginas siguientes. No se cambia la política YouTube privada, el retry auditado, los workers ni las reglas de consentimiento.

Sin migraciones, permisos, dependencias o recursos nuevos; sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues. No iniciar ni reintentar workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto.

Progreso global estimado: **97% → 98%** (estimación manual).


## HITO 182 — búsqueda server-side del directorio global de usuarios (2026-12-26)

- El directorio global ya permitía recorrer páginas de 200 usuarios, pero el campo de búsqueda filtraba únicamente las páginas descargadas en el navegador. Esto podía ocultar una cuenta existente y obligar a recorrer manualmente el directorio.
- GET /api/admin/users admite ahora el parámetro opcional q, validado hasta 120 caracteres y con caracteres permitidos acotados. La consulta aplica búsqueda server-side por nombre y correo; cuando el criterio es un UUID válido, también permite coincidencia exacta por ID.
- La búsqueda conserva la paginación existente de 200 filas, el orden estable por created_at DESC, id DESC, hasMore/nextOffset y la consulta de permisos limitada a los IDs de la página actual.
- El panel global reemplaza el filtro local por un formulario explícito de búsqueda. «Cargar más» conserva el criterio aplicado, y las respuestas antiguas de búsqueda/paginación no pueden sobrescribir resultados más recientes. La selección de usuario objetivo se conserva solo si sigue perteneciendo a los resultados y nunca selecciona al administrador actual.
- El endpoint mantiene getAdminContext() con alcance global, no agrega datos de perfil ni modifica grants. No se habilitan suplantación, edición de perfiles ni cambios de contraseñas.
- Contratos añadidos a tests/admin-console.test.ts para validación, búsqueda por nombre/correo/UUID, continuidad del filtro en páginas y descarte de respuestas obsoletas. Sin pruebas locales.
- Sin migraciones, escrituras remotas Supabase/Storage, cambios Render, despliegues, dependencias, recursos o costos. No se iniciaron ni reintentaron workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto.

Progreso global estimado: **98% → 98%** (estimación manual; la mejora completa una operación administrativa de localización, pero no demuestra por sí sola que la plataforma esté operativa en producción).


### Verificación final — Hito 182
- SHA funcional/contractual final: f33062685c2cfd57e0308e840e69bb70a0c73dce.
- CI automática: 9/9 SUCCESS (7 pull_request + 2 push). TypeScript estricto, 398/398 pruebas de aplicación, ESLint y auditoría npm sin vulnerabilidades; también finalizaron correctamente los contratos de supervisor, PostgreSQL/cola, migraciones según matriz, audio privado, inventario de vídeo y Docker estático.
- La primera ejecución automática señaló dos contratos: el target TypeScript no admite el flag Unicode u de esa expresión regular y una prueba de paginación esperaba el contador de solicitudes anterior. Se corrigieron la validación a un patrón compatible y el contrato para comprobar el identificador de petición independiente de usuarios. La ejecución final indicada terminó 9/9 SUCCESS.
- No se ejecutaron pruebas locales ni workflows manuales. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni costos.

## HITO 183 — búsqueda y filtros globales de la biblioteca personal (2026-12-26)

- La biblioteca del titular ya no presenta como búsqueda global un filtro limitado a las 50 historias descargadas. La ruta autenticada existente `GET /api/dashboard/stories` aplica en servidor el criterio opcional `q`, filtros allowlisted de estado/categoría y orden solicitado.
- La búsqueda cubre nombre, slug/identificador, epitafio/dedicatoria, propósito, categoría, UUID exacto y fecha ISO exacta para fechas de nacimiento, fallecimiento y creación. Se reconocen etiquetas localizadas de categorías y propósitos.
- `q` se recorta, limita a 120 caracteres y se valida con allowlist antes de construir filtros PostgREST. Estados admitidos: activas, archivadas, borradores, publicadas, privadas y requieren revisión. Categorías admitidas: persona, mascota e histórica. Orden: más recientes, más antiguas y nombre A–Z.
- La consulta siempre deriva el titular de `supabase.auth.getUser()` y aplica `user_id = user.id`; nunca acepta identidad desde el navegador. Páginas de 50, orden estable con desempate por ID y conteo exacto owner-scoped. La cifra de estados inconsistentes se consulta aparte dentro del mismo titular y excluye archivadas.
- La elegibilidad de pago y cápsulas Legado se vuelve a calcular solo para los IDs de orden vinculados a las historias de la página devuelta. La UI reemplaza esos conjuntos al buscar y los acumula sin duplicados al paginar.
- La interfaz usa un envío explícito de búsqueda, muestra el total de coincidencias, conserva los filtros aplicados al cargar más y descarta respuestas obsoletas. No mezcla páginas de criterios diferentes ni permite paginar mientras hay criterios sin aplicar. Los errores mantienen el último conjunto visible.
- No se modifican estados, consentimiento, publicación, permisos, roles, contenido ni medios. Sin endpoints nuevos, migraciones, tablas, dependencias, escrituras remotas Supabase/Storage, cambios Render, despliegues ni pruebas locales.
- Los documentos de matrices de seguridad reflejan los nuevos parámetros y conservan `private, no-store` y `Vary: Cookie`. El Prompt Maestro de Mejoras Futuras permanece intacto.

Progreso global estimado: **98% → 98%** (estimación manual; esta mejora elimina una limitación de búsqueda en la biblioteca, pero no certifica por sí sola todos los recorridos de 1.0).

### Verificación final — Hito 183
- SHA funcional/contractual final: `5bc6d4e329ccf0fe9bf930678fb8bbe10e4f9ca9`.
- CI automática final: **9/9 SUCCESS** (2 workflows `push` y 7 `pull_request`). TypeScript estricto SUCCESS; **399/399 pruebas PASS, 0 fallos**; ESLint SUCCESS; npm audit: 0 vulnerabilidades.
- La primera ejecución funcional detectó desalineación del orden de resultados `Promise.all` en el dashboard y contratos estáticos antiguos que todavía esperaban filtros locales. Se corrigió el destructuring, se actualizaron los contratos de archivo, categoría y orden para la consulta server-side y se limitó el input a 120 caracteres. La ejecución final del SHA indicado terminó 9/9 SUCCESS.
- No se ejecutaron pruebas locales ni workflows manuales. El HEAD documental posterior tendrá su propia CI automática pendiente de consulta.


## HITO 184 — continuidad funcional del Centro de soporte

Se corrigió el parseo del offset en GET /api/support/tickets y GET /api/admin/support/tickets: ambas rutas validan ahora exclusivamente dígitos decimales (1–6), enteros seguros y límite máximo 100.000. Se conserva el tamaño de página de 50, la fila anticipada, el orden estable, hasMore/nextOffset, la titularidad derivada de Supabase Auth y el contexto administrativo vigente. La UI de titular y administración ya dispone de carga incremental y deduplicación; el defecto impedía alcanzar ese flujo desde una petición normal con offset 0. Se añadió una regresión de contrato para offsets válidos e inválidos. Sin cambios de esquema, permisos, datos, proveedores ni infraestructura.


### Verificación final — Hito 184
- SHA funcional validado: cc7c23892b33d602a2311b1e4c6926f004e60a5c.
- CI automática: **10/10 SUCCESS** (3 workflows push y 7 pull_request), sin fallos ni pendientes. TypeScript estricto SUCCESS; **400/400 pruebas PASS, 0 fallos**; ESLint SUCCESS (cinco advertencias preexistentes en componentes ajenos al cambio); npm audit: 0 vulnerabilidades.
- La suite de aplicación ejecutó y aprobó la regresión de paginación del Centro de soporte. Los contratos de migraciones/security validation, worker supervisor, audio privado, cola/PostgreSQL, inventario de vídeo read-only, Docker estático, landing/preview/portal B2B y lockfile reproducible finalizaron SUCCESS.
- PR #1 continúa abierta Draft y sin merge. main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. La rama de trabajo quedó adelantada respecto de main; no se realizó merge ni rebase.
- El Prompt Maestro de Mejoras Futuras permanece sin cambios (blob SHA bde231dd62e0f01800505d6312268b2b30caa014).
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
- Progreso global estimado: **98% → 98%** (estimación manual, no métrica automática).


## HITO 185 — consistencia de búsquedas y paginación en directorios administrativos (2026-12-26)

- El gap seleccionado fue la falta de control de concurrencia en AdminConsole.searchDirectory, loadMoreOrders y loadMoreMemorials. A diferencia de los directorios de usuarios y auditoría —que ya invalidan respuestas obsoletas—, las búsquedas administrativas de órdenes y homenajes podían terminar fuera de orden y reemplazar resultados más recientes; una página incremental antigua también podía anexarse después de cambiar filtros.
- Se incorporaron generaciones de petición independientes para órdenes y homenajes. Cada búsqueda nueva invalida las cargas incrementales anteriores de su directorio, y cada respuesta exitosa, error y finalización se aplica solo si conserva la generación vigente.
- La actualización general del panel invalida generaciones previas y no pisa un directorio cuya búsqueda más reciente comenzó durante el refresco. Los fallos de una carga antigua tampoco alteran mensajes de error ni estados de carga de la consulta vigente.
- Se separaron estados de búsqueda de órdenes y homenajes para que cada panel muestre «Buscando…» y bloquee su propio filtro/botón/paginación mientras corresponde. Los controles de paginación siguen conservando criterios aplicados y anexando sin duplicados.
- No se modificaron APIs, consultas, filtros, pagos, estados logísticos, permisos, contenido privado ni consentimientos. Sin migraciones, tablas, dependencias, escrituras remotas Supabase/Storage, cambios Render, despliegues ni pruebas locales. No se iniciaron ni reintentaron workflows.
- Se añadió un contrato automatizado en tests/admin-console.test.ts para verificar invalidación de búsquedas y paginación obsoletas en ambos directorios.
- El Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: **98% → 98%** (estimación manual; mejora la fiabilidad de la operación administrativa, pero no sustituye la comprobación E2E productiva de todos los recorridos).


### Verificación final — Hito 185
- SHA funcional/contractual final: 588c62ea08068b01f3682497a1a00886dea3e8bd.
- CI automática: **9/9 SUCCESS** (2 push + 7 pull_request), sin fallos ni pendientes.
- TypeScript estricto SUCCESS; **401/401 pruebas PASS, 0 fallos**; ESLint SUCCESS con cinco advertencias preexistentes/no bloqueantes; npm audit: 0 vulnerabilidades.
- La primera ejecución automática detectó un contrato estático antiguo que esperaba el texto de carga previo en el panel administrativo. Se actualizó para exigir los nuevos estados de búsqueda; la CI automática del SHA final terminó 9/9 SUCCESS.
- PR #1 abierta Draft, sin merge. main intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. Sin merge ni rebase.
- Prompt Maestro de Mejoras Futuras intacto (blob SHA bde231dd62e0f01800505d6312268b2b30caa014).
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
- Progreso global estimado: **98% → 98%** (estimación manual, no métrica automática).


## HITO 186 — exportación recuperable de archivos originales del titular (2026-12-26)

- Se identificó una limitación funcional en la exportación de cuenta: el JSON incluía datos estructurados y metadatos, pero no ofrecía una vía para recuperar los archivos originales de los homenajes.
- La ruta autenticada GET /api/account/export prepara enlaces firmados de descarga con vigencia de 10 minutos para fotografías listas en memorial-uploads, pistas de audio listas en memorial-audio, videos MP4 completados en memorial-videos y artefactos QR STL/SVG disponibles en el bucket privado indicado por cada placa.
- El alcance se deriva de supabase.auth.getUser() y de los homenajes cuyo user_id corresponde al titular. Las fotos y pistas de audio también exigen owner_id del titular; los videos y placas se limitan a los IDs de esos homenajes.
- El JSON incluye mediaDownloads y el plazo de expiración. La interfaz ofrece cada descarga con nombre descriptivo después de preparar la copia estructurada. Si un enlace vence, el titular puede generar una nueva exportación.
- Los enlaces se crean exclusivamente mediante createSignedUrl; no se cambia la visibilidad de los buckets ni se copian objetos. Cualquier fallo al firmar un archivo hace fallar la exportación completa para no presentar una copia parcial como completa.
- Las rutas internas se usan solo en el servidor y se eliminan de mediaMetadata, renderJobs y qrPlateArtifacts antes de serializar el JSON. No se incluyen secretos, tokens, PIN ni datos de otras cuentas.
- Se añadieron contratos estáticos para comprobar el alcance por titular, la expiración, los buckets, la disponibilidad de archivos y la sanitización de paths.
- No se agregaron migraciones, tablas, dependencias, proveedores ni servicios. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, pruebas locales ni workflows manuales.
- Progreso global estimado: **98% → 98%** (estimación manual; mejora la portabilidad de datos, pero no sustituye la validación E2E productiva ni la activación operativa autorizada).


### Precisión de privacidad — Hito 186
Los paths de Storage no se incluyen como campos de los metadatos exportados. Los enlaces de descarga son URLs firmadas temporales de Storage y, como tales, contienen la referencia al objeto junto con su firma de acceso de 10 minutos. Deben tratarse como credenciales bearer temporales: no registrarlos en logs, no compartirlos públicamente y regenerarlos mediante una nueva exportación cuando expiren. La exclusión de tokens en el JSON se refiere a tokens de sesión/proveedor y secretos persistentes, no a la firma temporal necesaria para descargar.


### Verificación final — Hito 186
- SHA funcional/contractual: 3a9f32956079f0bbc8b2faba6bc1dca30acc2d14.
- CI automática del SHA funcional: **9/9 SUCCESS** (7 pull_request + 2 push), sin workflows manuales.
- App-checks: **402/402 pruebas PASS**, TypeScript estricto SUCCESS, ESLint SUCCESS con cinco advertencias no bloqueantes y npm audit con 0 vulnerabilidades.
- La primera CI documental/funcional detectó una aserción estática del contrato Docker que prohibía cualquier mención de storage_path dentro de la ruta, incluso su uso exclusivamente servidor para firmar enlaces. Se ajustó el contrato para exigir sanitización de los metadatos y permitir la firma temporal; la CI automática final quedó 9/9 SUCCESS.
- Sin pruebas locales, Docker/containers, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.



## HITO 187 — paginación de moderación privada del libro de condolencias (2026-12-26)

- Brecha verificada: GET /api/memorials/[id]/condolences limitaba la bandeja privada del titular a 150 mensajes. El libro público ya estaba paginado, pero el titular no podía revisar/moderar mensajes anteriores al recorte.
- La ruta GET existente ahora acepta offset decimal entero no negativo, máximo 100.000, y entrega páginas de 50 más una fila de anticipación. Orden estable created_at DESC, id DESC; responde hasMore y nextOffset.
- Se conserva ownerContext: la identidad procede de supabase.auth.getUser() y el memorial debe pertenecer al titular. No se acepta user_id desde el navegador. La lectura mantiene private/no-store y Vary: Cookie.
- MemorialCondolencesManager anexa páginas, deduplica por ID, permite reintentar la siguiente página y descarta respuestas obsoletas al cambiar de memorial o iniciar una mutación. La UI aclara que el contador de pendientes corresponde a los mensajes cargados, no al total global.
- Las acciones de moderación y consentimiento continúan usando las RPC existentes; no se alteran publicación, consentimiento, moderación ni visibilidad pública.
- Se actualizan las dos matrices API y los contratos de tests/condolences.test.ts.
- Archivos: src/app/api/memorials/[id]/condolences/route.ts, src/components/memorials/MemorialCondolencesManager.tsx, tests/condolences.test.ts, docs/API_SECURITY_MATRIX_HITO_036.md, docs/API_SECURITY_MATRIX_HITO036.md.
- No se añaden rutas, tablas, migraciones, índices, dependencias, proveedores, permisos ni recursos. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, pruebas locales ni workflows manuales.
- Progreso global estimado: 98% → 98% (estimación manual; mejora la cobertura de moderación histórica, pero no certifica E2E productiva ni activación operativa).



## HITO 188 — historial incremental del Centro de soporte (2026-12-26)

- Brecha: las bandejas de soporte del titular y administración cargaban mensajes de todas las conversaciones al listar tickets. Aunque la lista de tickets ya tenía páginas de 50, una sola conversación podía hacer crecer sin límite práctico el payload conjunto.
- Las APIs de listado GET /api/support/tickets y GET /api/admin/support/tickets ahora devuelven solo metadatos de las conversaciones paginadas; no consultan support_ticket_messages.
- Se incorporó GET /api/admin/support/tickets/[ticketId] para el historial privado administrativo y se amplió GET /api/support/tickets/[ticketId]/messages para el titular. Ambos devuelven hasta 50 mensajes, con fila anticipada, offset entero validado (máximo 100.000), hasMore y nextOffset.
- Las consultas de historial filtran por ticket_id y usan orden estable created_at DESC, id DESC; cada página se invierte para presentarse cronológicamente. El titular debe estar autenticado y ser propietario del ticket; la ruta administrativa exige getAdminContext. Todas las respuestas son private/no-store y Vary: Cookie.
- SupportCenter y SupportInbox cargan mensajes únicamente al seleccionar una conversación. Se pueden solicitar mensajes anteriores incrementalmente; se deduplican por ID y se descartan respuestas obsoletas al cambiar de conversación. Se conservan las páginas de conversaciones, envío de respuestas, estados y mutaciones append-only.
- Las matrices API duplicadas y tests/support-center.test.ts documentan los contratos de acceso, paginación, privacidad y UI.
- Archivos funcionales: src/app/api/support/tickets/route.ts, src/app/api/admin/support/tickets/route.ts, src/app/api/support/tickets/[ticketId]/messages/route.ts, src/app/api/admin/support/tickets/[ticketId]/route.ts, src/components/dashboard/SupportCenter.tsx, src/components/admin/SupportInbox.tsx, tests/support-center.test.ts y ambas matrices API.
- No se agregaron tablas, migraciones, dependencias, proveedores ni recursos. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni pruebas locales. No se iniciaron ni reintentaron workflows manualmente.
- Progreso global estimado: 98% → 98% (estimación manual; reduce carga y mejora acceso al historial, pero no certifica E2E productiva ni activación operativa).


## HITO 189 — consistencia de lectura en notificaciones ( 2026-12-26 )

- Brecha: una consulta GET iniciada antes de marcar un aviso como leído podía completarse después de la mutación PATCH y reemplazar el estado actualizado con una instantánea anterior.
- Tras confirmar el PATCH, NotificationCenter incrementa requestSequence antes de aplicar la actualización local. Cualquier GET anterior (carga inicial, refresco o página incremental) queda invalidado y no puede sobrescribir el estado de lectura confirmado.
- No se cambia la API, el esquema, la titularidad, la política de lectura monotónica ni la autorización server-side. Las notificaciones siguen siendo privadas y owner-scoped.
- Se añadió un contrato que verifica que la invalidación ocurre después de confirmar la mutación y antes de modificar el estado local.
- Sin migraciones, dependencias, escrituras remotas Supabase/Storage, cambios Render, despliegues ni pruebas locales. El Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: **98% → 98%** (estimación manual; corrige una condición de carrera de interfaz, pero no certifica E2E productiva).


### Verificación de cierre — Hito 189 (2026-12-26)
- HEAD funcional y documental validado: `45638d041809f24eee8149a4c41e2bee178dd1b2`.
- CI automática completada: **10/10 SUCCESS** — 3 ejecuciones `push` y 7 `pull_request`. No se iniciaron ni reintentaron workflows manualmente.
- PR #1 permanece abierta, Draft, sin merge; HEAD de PR coincide con el commit funcional y `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- La CI aprobada valida los contratos y verificaciones automatizadas configurados en el repositorio; no equivale a una prueba E2E productiva ni acredita despliegue. No hubo pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
- Hito 189 cerrado documentalmente. Progreso global estimado: **98%** (estimación manual, no métrica automática).


## HITO 190 — trazabilidad diferida en la bandeja de privacidad (2026-12-26)

- La bandeja administrativa de solicitudes de eliminación deja de cargar de entrada eventos, verificaciones, retenciones y ejecuciones para todas las solicitudes de la página. El GET de listado devuelve únicamente las solicitudes paginadas y el estado sanitario del worker.
- La trazabilidad se consulta en el mismo handler administrativo mediante `requestId`, solo cuando un administrador global expande «Ver trazabilidad y retenciones». Se conserva `private, no-store`, validación UUID, verificación de existencia y filtros por `request_id` en las cuatro tablas de detalle.
- La UI conserva los datos existentes de auditoría, verificaciones, ejecuciones y retenciones; agrega estados de carga/error y reintento. Tras una mutación confirmada vuelve a consultar los detalles abiertos. No se cambian transiciones, consentimiento, retención, worker ni reglas de borrado.
- La consulta diferida se integra en la ruta ya inventariada `/api/admin/account-deletions`; no se agrega un handler API adicional ni se amplía el inventario de seguridad.
- Se amplía `tests/account-deletion.test.ts` para verificar que el listado no consulta las tablas históricas y que el detalle permanece bajo alcance global, privado y filtrado por solicitud.
- CI automática del HEAD funcional `7777e5dd95a417f216b0080b6ad9ddbf386ae27b`: **10/10 SUCCESS** (3 `push`, 7 `pull_request`). La primera iteración detectó una discrepancia de inventario al introducir una ruta nueva; se corrigió integrando el detalle en el handler existente y la CI del HEAD final terminó completamente verde.
- Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, nuevos recursos ni costos. `main` permanece intacta. El Prompt Maestro de Mejoras Futuras conserva su blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`.
- Progreso global estimado: **98% → 98%** (manual; mejora el rendimiento del panel de privacidad sin certificar la operatividad E2E productiva).


## HITO 191 — historial de eventos de órdenes paginado y bajo demanda (2026-12-26)

- El dashboard deja de consultar eventos de estado para todas las órdenes durante el render inicial. La API `/api/dashboard/orders` devuelve exclusivamente órdenes paginadas y metadatos; no incluye eventos.
- Cada tarjeta obtiene su historial solo cuando el titular solicita «Cargar historial de movimientos». Se consultan páginas de 50 eventos por orden; «Cargar movimientos anteriores» permite recorrerlo completo.
- El endpoint verifica sesión y titularidad mediante `orders.id + orders.user_id` antes de leer eventos. Mantiene verificación del pago, respuestas `private, no-store` y `Vary: Cookie`.
- Los eventos conservan orden cronológico ascendente estable por `occurred_at` e `id`; la UI deduplica por ID al anexar páginas.
- Contratos ampliados en `tests/order-tracking.test.ts`. Sin pruebas locales, operaciones remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. `main` no se modifica. El Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado de referencia: **90%** (manual y provisional; no métrica automática).


### Verificación final — Hito 191 (2026-12-26)
- HEAD funcional `4e8153783a16256a9c6ae9f0cddd25a1872fed2c`: CI automática **9/9 SUCCESS** (2 ejecuciones `push` y 7 `pull_request`). El commit incluye el tipado corregido y contratos actualizados para el historial bajo demanda.
- La CI confirma los checks configurados en GitHub; no representa prueba E2E productiva ni despliegue. Sin pruebas locales, operaciones remotas Supabase/Storage, migraciones remotas, cambios Render o workflows manuales.
- PR #1 permanece abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`). Progreso global estimado: **90%** (manual y provisional).


## HITO 192 — historiales B2B completos y conciliación visible para aliados (2026-12-26)

- Se cierra el truncamiento del portal de aliados: órdenes atribuidas, pedidos de mostrador y liquidaciones dejan de limitarse a los últimos 100 registros. La carga inicial presenta 50 filas y una fila de anticipación; la interfaz permite recorrer el historial completo.
- GET /api/partner/overview admite section=orders|counterIntakes|settlements y offset decimal entero entre 0 y 100.000. Devuelve páginas de 50, hasMore, nextOffset y total exacto; usa orden estable created_at DESC, id DESC.
- Cada consulta requiere sesión autenticada y relación comercial activa en partner_accounts; las tres colecciones se filtran por partner_id = auth.uid(). Las respuestas son private, no-store y Vary: Cookie. No se agrega un endpoint ni una migración.
- PartnerOrderHistory y los nuevos componentes PartnerCounterIntakeHistory y PartnerSettlementHistory incorporan carga incremental, deduplicación, estados de carga/error y conteos exactos. La búsqueda/filtro de órdenes aclara que opera sobre las páginas ya cargadas. El portal muestra ahora las liquidaciones registradas (referencia, cantidad de órdenes, importe y fecha), que antes se consultaban pero no se presentaban.
- La comisión sigue siendo informativa: el portal no liquida, transfiere dinero, cambia pagos ni crea ventas. Los pedidos de mostrador no se cuentan como venta hasta el checkout del cliente.
- Contrato agregado en tests/partner-portal.test.ts; ambas matrices de seguridad actualizan el contrato de la ruta existente. Sin cambios de roles, RLS, esquema, RPC, Storage, pagos, workers o proveedores.
- Sin pruebas locales, Docker local, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. El Prompt Maestro de Mejoras Futuras permanece intacto.
- CI automática del commit funcional 9dcdae4044b1e3b22d52155aed7340d007fbea4e: **2/2 push + 7/7 pull_request = 9/9 SUCCESS**. TypeScript estricto SUCCESS; **407/407 pruebas de aplicación PASS, 0 fallos**; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes. Las validaciones de PostgreSQL/cola, cadena de migraciones, audio privado, vídeo read-only, supervisor y Docker runtime contract también finalizaron SUCCESS.
- PR #1 permanece abierta en Draft, sin merge; main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. Prompt Maestro de Mejoras Futuras sin cambios, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.
- Progreso global estimado: **90% → 91%** (estimación manual y provisional; mejora la continuidad del portal B2B, pero no certifica el recorrido operativo con proveedores reales).


## HITO 193 — gestión administrativa auditada de relaciones comerciales B2B (2026-12-26)

- El Centro de Administración incorpora la gestión del ciclo de vida de las relaciones comerciales: vincular una cuenta Usuario existente como aliado, editar código y porcentaje de comisión, suspender y reactivar la relación.
- La gestión se presenta dentro del panel de Comisiones B2B y solo se habilita para administradores con alcance global. Los administradores de operaciones conservan la consulta y conciliación que ya tenían, sin poder crear ni modificar relaciones.
- El directorio usa la ruta existente GET /api/admin/commissions?section=accounts, con búsqueda server-side por nombre, correo o UUID, páginas de 50, conteo exacto, orden estable por created_at/id y offset acotado. Solo incluye perfiles cuyo role es user y adjunta la relación comercial existente cuando corresponde.
- El POST de la misma ruta acepta la acción explícita manage_partner_account, valida UUID, código normalizado, tasa 0–1 y estado booleano. La RPC admin_manage_partner_account vuelve a validar en PostgreSQL el grant global vigente y que el objetivo continúe siendo una cuenta Usuario.
- La migración versionada 071_admin_partner_account_management.sql realiza la modificación transaccional de partner_accounts, serializa por fila de perfil/relación, conserva idempotencia de no-op y agrega eventos append-only en admin_audit_events para altas, cambios, suspensiones y reactivaciones. La RPC es ejecutable únicamente por service_role.
- La relación B2B no cambia profiles.role, no crea un tipo de cuenta adicional y no concede permisos administrativos. El porcentaje actualizado afecta nuevas órdenes; los snapshots de comisión de órdenes anteriores permanecen inmutables.
- Una relación suspendida bloquea el acceso al portal del aliado, pero no oculta al aliado del panel administrativo ni impide conciliar y liquidar comisiones ya devengadas de órdenes con pago aprobado. La liquidación conserva las validaciones transaccionales y el ledger inmutable.
- Se actualizan las matrices API existentes; no se agrega una ruta HTTP. Los contratos cubren autorización global, cuentas destino permitidas, unicidad de códigos, límites de comisión, auditoría, grants server-only y conciliación de aliados suspendidos.
- Restricciones respetadas: sin pruebas locales, workflows manuales, despliegues, cambios Render, escrituras/migraciones remotas Supabase/Storage, dependencias, recursos ni costos. La migración queda versionada y validada solo en PostgreSQL desechable de CI; no se aplicó a Supabase remoto.
- CI automática del HEAD funcional 83f18a19ac50a1ccec99f9aab06093418a10faac: 3/3 push + 7/7 pull_request = 10/10 SUCCESS. TypeScript estricto SUCCESS; 408/408 pruebas PASS, 0 fallos; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes. La cadena PostgreSQL desechable aplicó la migración 071 y pasó los contratos específicos de gestión B2B y liquidación con relación suspendida.
- PR #1 continúa abierta en Draft y sin merge; main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. Prompt Maestro de Mejoras Futuras intacto, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.
- Progreso global estimado de referencia: 91% → 92% (manual y provisional; se completa la gestión administrativa de relaciones B2B, pero no se certifica operación productiva ni E2E con proveedores reales).

## HITO 194 — continuidad del modelo de historias de vida en la vista previa anónima (2026-12-26)

- Prioridad P0 identificada tras leer los cuatro documentos rectores y el Historial Maestro desde HEAD documental 7cf4df28cb3ba04b3ddd14993eb59c53de5acd18: el flujo gratuito sin registro ya creaba, recuperaba y vinculaba borradores privados, pero solo persistía categoría, fechas y texto. El modelo story_purpose/life_status incorporado a memorials en Hitos 094–096 no llegaba a preview_drafts; por ello, el recorrido principal gratuito no representaba de forma coherente historias de personas vivas ni perfiles de mascotas en vida.
- FreePreviewForm ahora permite elegir propósito explícito (homenaje, historia personal/perfil de mascota, álbum familiar, celebración o legado) y estado vital (viva/o, falleció o no indicar). Los textos de fechas y narración se adaptan a persona/mascota y al estado seleccionado. Si se elige estado vivo, la fecha de fallecimiento queda deshabilitada y la validación de servidor rechaza su envío.
- anonymousPreviewSchema valida enums cerrados, conserva defaults retrocompatibles memorial/not_specified para borradores/clientes anteriores y nunca infiere el estado a partir de las fechas. La ruta POST existente persiste los dos campos; GET y getOwnedPreviewDraft los recuperan con el mismo token/cookie de propiedad.
- AnonymousPreview muestra el propósito y adapta el encabezado y secciones a la historia, sin presentar todas las historias como homenajes póstumos. El borrador sigue siendo privado y temporal, con la recuperación portable de 48 horas existente.
- Nueva migración versionada 072_anonymous_preview_story_lifecycle.sql añade story_purpose y life_status a preview_drafts con defaults y CHECK constraints. Reemplaza finalize_preview_claim_transfer conservando sus validaciones de token, lease, generación, snapshot, journal, estado y grants; al completar el claim copia ambos campos a memorials dentro de la misma transacción.
- Se conserva el consentimiento separado y revocable de Hito 096 para exponer life_status en un homenaje publicado. La migración 072 no modifica vistas públicas, no concede acceso a preview_drafts y no publica ni convierte automáticamente el borrador. El claim requiere la sesión autenticada existente.
- Se amplían tests/preview-validation.test.ts para validar enums, defaults históricos, coherencia de estado vivo/fecha y continuidad de campos desde formulario hasta claim. Ambas matrices de seguridad API documentan la continuidad. El workflow PostgreSQL desechable aplica 072 y verifica columnas, constraints, grants, persistencia del claim y gate de consentimiento público.
- Commits: funcional d86d39d143ccc077e76bb081bc67411ab5b3fdf7; ajuste de contrato de test e119387583eefe451384c5a3789e71714e1dbc44.
- La primera CI detectó que un contrato de UI esperaba seis campos bloqueados; la ampliación de los campos de propósito/estado vital dejó siete bajo el mismo bloqueo de recuperación. Se actualizó la aserción y la CI del HEAD final aprobó. No se debilitó la protección ni se ejecutaron pruebas locales.
- CI automática final del HEAD funcional/contractual e119387583eefe451384c5a3789e71714e1dbc44: **2/2 push + 7/7 pull_request = 9/9 SUCCESS**. TypeScript estricto SUCCESS; **410/410 pruebas de aplicación PASS, 0 fallos**; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes. La cadena PostgreSQL aplicó y validó la migración 072; integración PostgreSQL/cola, audio privado, supervisor, vídeo read-only y Docker runtime contract también SUCCESS.
- Sin pruebas locales, workflows manuales, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, dependencias, recursos nuevos ni costos. La migración 072 queda versionada y probada solo en PostgreSQL desechable de CI.
- PR #1 continúa abierta en Draft y sin merge; main no se modifica. El Prompt Maestro de Mejoras Futuras permanece intacto (blob SHA bde231dd62e0f01800505d6312268b2b30caa014).
- Progreso global estimado: **92% → 93%** (manual y provisional; se completa la continuidad del modelo de historias de vida en el recorrido gratuito, pero no certifica despliegue ni E2E productivo).


## HITO 195 — estado vital visible en la biblioteca personal (2026-12-26)

- Prioridad P0 UI identificada después del Hito 194: la biblioteca autenticada `StoryCollection` ya recibía `life_status` desde la consulta owner-scoped de `memorials`, pero no lo representaba en la tarjeta. El titular podía conservar correctamente propósito y estado vital tras la vista previa/claim y, sin embargo, no ver el estado en «Mis historias».
- Se añade una etiqueta visible por historia: «En vida», «Falleció» o «Estado vital no indicado». La tercera opción cubre null/valores no reconocidos sin inferir nada; no se deduce fallecimiento a partir de fechas.
- La etiqueta utiliza tonos neutrales diferenciados y acompaña categoría/propósito. No altera el estado persistido, los filtros, la paginación, el orden, la publicación, el consentimiento revocable ni la privacidad. No se añade una consulta ni un campo nuevo: reutiliza el `life_status` que la biblioteca ya recibía bajo la sesión del titular.
- Se agrega un contrato en `tests/dashboard-workspace.test.ts` que exige los tres textos y la representación del campo recibido. No se cambian API, SQL, RLS, roles, pagos, Storage ni proveedores.
- Commit funcional/contractual: `02d70af2aee7d6ef086255da88635f437359d5a3`.
- CI automática: **2/2 push + 7/7 pull_request = 9/9 SUCCESS**. TypeScript estricto (`tsc --noEmit`) SUCCESS; **411/411 pruebas de aplicación PASS, 0 fallos**; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes. La suite PostgreSQL/cola y los workflows de migraciones, audio privado, vídeo read-only, supervisor y Docker runtime contract finalizaron SUCCESS. Docker runtime contract no ejecuta contenedores.
- No se ejecutaron pruebas locales ni workflows manuales. Sin migraciones/escrituras remotas Supabase/Storage, cambios Render, despliegues, nuevos recursos ni costos.
- PR #1 continúa abierta en Draft y sin merge; `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. Prompt Maestro de Mejoras Futuras intacto (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Progreso global estimado: **93% → 94%** (manual y provisional; se completa la visibilidad del estado vital en la biblioteca del titular, pero no acredita despliegue ni operación E2E productiva).


## HITO 196 — lenguaje público coherente con el propósito de cada historia (2026-12-26)

- Se corrige una discontinuidad del recorrido público: historias personales, perfiles de mascotas, álbumes y celebraciones ya se presentaban con propósito propio, pero algunos controles de compartir, etiquetas accesibles y mensajes de contingencia aún usaban lenguaje exclusivo de homenaje póstumo.
- La página pública utiliza una presentación general de historias digitales y mensajes de error neutrales. El árbol familiar identifica «Este homenaje» solo para purpose=memorial y «Esta historia» para otros propósitos. Los textos del video privado también dejan de asumir que toda página es un homenaje.
- MemorialShareActions recibe una etiqueta explícita derivada del propósito público: homenaje para memorial y historia para los demás propósitos. El botón, el nombre accesible y el campo de enlace manual siguen esa misma elección.
- shareMemorialLink adapta el título y texto de la hoja nativa: conserva «Homenaje a [nombre]» para homenajes y usa «Historia de [nombre]» para historias no memoriales. Se conserva el comportamiento de cancelación, copia al portapapeles y fallback manual.
- Se actualizan contratos de tests/public-memorial-share.test.ts y tests/memorial-publication.test.ts para comprobar lenguaje dinámico y los mensajes neutrales. La prueba de publicación continúa verificando el cierre seguro ante lecturas secundarias incompletas.
- No se modifican publicación, consentimiento, privacidad, APIs, SQL, RLS, roles, Storage, pagos ni proveedores. No se crea endpoint ni migración.
- Commit funcional y correctivo final: 70ed385b739732118f34dd7640dd37443ae6bdc1 (descendiente directo, sin rebase ni merge).
- CI automática final: 2/2 push + 7/7 pull_request = 9/9 SUCCESS. TypeScript estricto SUCCESS; 412/412 pruebas de aplicación PASS, 0 fallos; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes. PostgreSQL/cola, cadena de migraciones, audio privado, vídeo read-only, supervisor y Docker runtime contract SUCCESS.
- La primera CI del cambio detectó dos contratos obsoletos: texto de error público y título nativo del homenaje. Se corrigieron ambos en el commit final; no se omitieron ni deshabilitaron pruebas.
- Sin pruebas locales, workflows manuales, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, recursos nuevos ni costos. Las validaciones PostgreSQL se ejecutaron únicamente en entornos desechables de CI.
- PR #1 continúa abierta en Draft y sin merge; main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. Prompt Maestro de Mejoras Futuras permanece intacto (blob SHA bde231dd62e0f01800505d6312268b2b30caa014).
- Progreso global estimado: 94% → 94% (manual y provisional; se cierra una discontinuidad de presentación pública, sin que ello certifique despliegue ni operación E2E productiva).
 
## HITO 197 — continuidad de propósito y estado vital en la experiencia PWA sin conexión (2026-12-26)

- La ruta pública de verificación usada por el service worker incorpora `story_purpose` y `life_status` desde `public_memorial_profiles`. Valida el propósito contra el enum cerrado de 1.0 y el estado vital como `alive`, `deceased` o `null`.
- `life_status` procede de la proyección pública de la migración 058: permanece `null` si el titular no otorgó el consentimiento separado y vigente. El endpoint no consulta la tabla privada ni elude la vista de publicación.
- La huella `contentRevision` incluye categoría, propósito, estado vital efectivamente proyectado y los campos públicos previos. Un cambio de propósito, una modificación del estado vital consentido o la revocación del consentimiento hace que el service worker detecte la discrepancia y elimine la copia local al recuperar conexión.
- El componente de guardado, la biblioteca `/offline` y los mensajes de contingencia del service worker utilizan lenguaje neutral de «historia». El parser del título local admite los distintos títulos públicos por propósito.
- Se conserva el alcance de la copia: página pública, fotografías del bucket público y cápsulas liberadas; rutas privadas, APIs, archivos de vídeo privado y datos no consentidos siguen excluidos. Se mantienen el guardado voluntario, la vigencia de siete días, la verificación antes/después del guardado y la conservación de la copia anterior ante fallos.
- No se modifica el modelo de consentimiento ni la proyección SQL; no se añade migración ni endpoint. La prueba automatizada comprueba que el estado vital solo se acepta en la forma consentida por la vista pública y que propósito/estado forman parte de la huella.
- CI del commit correctivo final `0d62d78718ebe2b7b666177f8125d5afbb83b64b`: 2/2 `push` + 7/7 `pull_request` SUCCESS. TypeScript estricto SUCCESS; 414/414 pruebas PASS, 0 fallos; ESLint 0 errores y 5 advertencias no bloqueantes. PostgreSQL/migraciones, audio privado, vídeo read-only, cola/supervisor y Docker runtime contract SUCCESS.
- No se realizaron pruebas con usuarios: quedan expresamente aplazadas hasta que la plataforma esté funcionando. No hubo pruebas locales, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos.
- Progreso global estimado: 94% → 95% (manual y provisional; se cierra una discontinuidad de coherencia e invalidación PWA, sin certificar despliegue ni operación E2E productiva).

 
## HITO 198 — contrato automatizado de secuencia del procesador de eliminación (2026-12-26)

- La revisión P0 de privacidad confirmó que el procesador real ya está implementado en `workers/account_deletion_processor.py` y supervisado por `workers/account_deletion_worker.py`; su ejecución permanece deshabilitada salvo apertura literal de `ACCOUNT_DELETION_PROCESSOR_RELEASED=true`. No se abrió esa compuerta.
- Se identificó una brecha de verificación: existían pruebas unitarias de inventario, ownership de Storage, fallos cerrados y compuerta, además de pruebas PostgreSQL de las RPC/transacciones; faltaba un contrato que ejercitara la orquestación completa del procesador Python.
- Se agregan pruebas con dependencias simuladas que recorren el orden obligatorio: adquirir ejecución/lease, registrar y sellar manifiesto, confirmar limpieza Storage, aplicar tratamiento de datos, retirar identidad Auth y emitir las ocho verificaciones. Se comprueba que Auth se elimina solo después del tratamiento de datos y que la verificación ocurre al final.
- Una segunda prueba confirma que `manual_review_required` termina inmediatamente: no se inventaría Storage, no se trata la cuenta y no se llama a Auth.
- No se alteran las operaciones del procesador ni el modelo de privacidad; las pruebas no llaman a Supabase/Auth/Storage reales. Se conserva la prueba de compuerta cerrada con cero I/O.
- CI final del HEAD funcional `e424ecb1755af86ebb1c77723364ca494cce7365`: **3/3 push + 7/7 pull_request = 10/10 SUCCESS**. TypeScript estricto SUCCESS; **414/414 pruebas de aplicación PASS, 0 fallos**; ESLint 0 errores y 5 advertencias no bloqueantes. Suite de trabajadores: 114 pruebas PASS; suite PostgreSQL de migraciones y contratos: 34 pruebas PASS. Los dos nuevos contratos del procesador aparecen PASS en CI.
- Una primera ejecución detectó errores en las firmas y el doble de consulta simulada del test; se corrigieron los mocks en commits sucesivos. La CI del HEAD final pasó sin deshabilitar pruebas ni reducir controles.
- No se ejecutaron pruebas locales ni pruebas con usuarios. No se abrió la compuerta de eliminación, no se procesaron cuentas reales, no hubo escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos.
- La eliminación efectiva en un entorno operativo y su evidencia real siguen pendientes deliberadamente hasta disponer de plataforma funcionando y autorización operativa; la aprobación administrativa nunca equivale a borrado completado.
- PR #1 sigue abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- Progreso global estimado: **95% → 95%** (manual y provisional; mejora la cobertura del contrato de ejecución, pero no certifica tratamiento real ni operación productiva).


## HITO 199 — autorización efectiva del titular para generar su placa QR 3D (2026-12-26)

- Prioridad P0 identificada al contrastar el flujo «Mi espacio» con la migración 022: el endpoint del titular autenticaba la sesión, verificaba ownership, orden pagada y plan con placa, y guardaba `generated_by = user.id`; sin embargo, el trigger `enforce_paid_qr_plate_authorization` exigía exclusivamente una concesión administrativa. La base rechazaba la misma operación que la interfaz ofrecía al titular.
- Se incorpora la migración versionada `073_owner_qr_plate_authorization.sql`. El trigger permite dos vías: el titular exacto de la historia vinculada a la orden, o un administrador con grant vigente de alcance operations/global. Cualquier otro actor queda rechazado.
- Ambas vías siguen sujetas a la misma validación en PostgreSQL: la historia debe existir y estar ligada exactamente a `new.order_id`; la orden debe pertenecer al mismo titular; el estado debe ser elegible, `paid_at` y `mp_payment_id` deben existir, Mercado Pago debe indicar `approved`, el importe debe coincidir con el precio vigente del plan y `plaques_count` debe ser al menos 1.
- No se amplían permisos de tabla ni de Storage: `memorial_qr_plates` permanece inaccesible para anon/authenticated; solo `service_role` escribe. El bucket `memorial-plates` sigue privado y las descargas del titular se emiten como URLs firmadas de 60 segundos después de volver a verificar el artefacto y sus rutas deterministas.
- Se detectó además que tres contratos PostgreSQL de QR estaban colocados después del bloque `if __name__ == "__main__"` y no formaban parte de la clase de tests al importar el módulo. Se reubicaron dentro de la clase y ahora se ejecutan en CI: generación por titular propio permitida, titular ajeno rechazado, pago no aprobado rechazado, vínculo de orden incorrecto rechazado, acceso privado y generación administrativa conservados.
- Los workflows de migración aplican la 073 únicamente en PostgreSQL desechable de CI: `render-queue-tests.yml` después de 054 y `migration-chain-postgres.yml` después de 072. No se aplicó la migración a Supabase remoto.
- Commits funcionales/correctivos: `ac3a93faeec46d99f92ce4ed86923baf2be85f8f`, `f76b82da6ec3f6b7ab0088e15f52281633fb93a6` y HEAD funcional final `e5e6d5845cd88fb121f51fafa7e3c92c74df12c4`.
- CI automática final del HEAD funcional: **2/2 workflows push + 7/7 pull_request = 9/9 SUCCESS**. TypeScript estricto SUCCESS; **415/415 pruebas de aplicación PASS**; suite PostgreSQL full-schema/RLS **64 PASS** (4 skips preexistentes); integración de cola PostgreSQL **31 PASS**; suite workers **114 PASS**; cadena PostgreSQL/migraciones **34 PASS**. Los contratos de QR para titular y administrador aparecen PASS. Docker runtime contract SUCCESS sin ejecutar contenedores.
- La primera ejecución de los contratos PostgreSQL encontró dos comparaciones de UUID entre strings y objetos UUID de Python; se normalizaron las aserciones sin modificar la lógica de autorización. La CI final pasó.
- No se ejecutaron pruebas locales ni pruebas con usuarios. Sin escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. El endpoint no se ejecutó contra cuentas reales ni se afirma que la generación esté activa en producción.
- PR #1 continúa abierta en Draft y sin merge; `main` permanece intacta. El Prompt Maestro de Mejoras Futuras no se modificó.
- **Hito 199 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; se corrige una autorización P0 versionada y validada por CI, pero la disponibilidad efectiva sigue pendiente de la puesta en funcionamiento autorizada de la plataforma.


## HITO 200 — fencing por intento de la cola de subida privada a YouTube (2026-12-26)

- Se identificó una brecha P0 en el uploader: la recuperación de trabajos `processing` por antigüedad de `updated_at` no vinculaba las escrituras de cierre/fallo a un identificador único del intento. Un worker demorado podía intentar alterar el estado después de que otro worker recuperara la fila.
- Nueva migración versionada `074_fence_youtube_upload_attempts.sql`: agrega `youtube_upload_claim_token` y `youtube_upload_lease_expires_at`, con índice parcial para leases de trabajos processing. El lease es independiente de `updated_at` y dura 15 minutos.
- `claim_next_youtube_upload(integer)` sigue siendo atómico con `FOR UPDATE SKIP LOCKED`, rota el token en cada intento y establece el lease. La recuperación solo reclama leases vencidos; los trabajos agotados pasan a `error` sin conservar un lease activo.
- Nuevas RPC server-only: `renew_youtube_upload_lease(uuid,uuid)`, `fail_youtube_upload(uuid,uuid,text,text,timestamptz)`; `complete_youtube_upload` cambia de firma a `(uuid,text,uuid)`. La firma anterior sin token se elimina. Las tres operaciones requieren el token vigente y un lease no vencido. Un token antiguo no puede renovar, completar ni registrar fallos.
- Un trigger de base de datos protege las columnas de estado, resultado, intentos, próximo reintento, token y lease. Solo permite claim, renovación, cierre/fallo con token, la transición inicial de render completado a YouTube pending respaldada por el claim del render, y el reintento administrativo auditado. Se mantiene el control de render existente cuando la migración 043 está presente, sin que la 074 dependa de columnas introducidas exclusivamente por 043.
- `admin_retry_youtube_upload` se conserva server-only y requiere un grant administrativo activo de nivel `admin` con alcance `operations` o `global`; el reintento mantiene el MP4 y cualquier ID de YouTube existente, limpia el lease y deja que el siguiente claim genere un token nuevo. No se reintroduce Superadministrador ni Partner como tipo de cuenta.
- El worker renueva el lease antes de descargar el MP4, después de cada bloque de la subida reanudable y antes de completar. Tanto finalización como fallo pasan por RPC cercadas; si el worker descubre que su claim fue reemplazado, no escribe estado y trata el token obsoleto como una recuperación normal.
- Se conserva la privacidad `private` de YouTube, el marcador idempotente por UUID de render, la reconciliación previa a insertar, el MP4 en bucket privado y el límite de intentos/backoff. No hay fallback público/no listado ni cambios automáticos de privacidad.
- CI automática del HEAD funcional `6efbf7281cbb392d530d4d9d16bb468df9c75bca`: **3/3 workflows push SUCCESS y 7/7 pull_request SUCCESS**. TypeScript estricto y ESLint SUCCESS; PostgreSQL full-schema/RLS **64 tests OK (4 skips)**; integración de cola PostgreSQL **34/34 OK**; suite de worker lifecycle/supervisor **117/117 OK**; cadena PostgreSQL/migraciones **34/34 OK**; suite fail-closed del procesador de privacidad **10/10 OK**. Docker runtime contract SUCCESS sin ejecutar contenedores. No se llamó a YouTube ni a Supabase remoto.
- Durante las primeras ejecuciones, CI detectó y se corrigieron: la transición legítima render-completed → YouTube-pending; la dependencia indebida de columnas de migración 043 en el workflow de cadena que la excluye; el uso de un helper de fixture inexistente; y una prueba que no rotaba el token al simular un nuevo intento. La CI final del HEAD funcional quedó completamente aprobada, sin deshabilitar suites ni reducir controles.
- Actualización operativa requerida para una futura puesta en marcha: detener/drenar el uploader anterior, aplicar la migración 074 en el entorno autorizado y luego iniciar el worker nuevo. Esta secuencia está documentada pero **no se ejecutó** en este hito.
- No pruebas locales ni pruebas con usuarios. No escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. No se contactó YouTube real ni se activó el worker.
- PR #1 permanece abierta en Draft, sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- **Hito 200 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional. La brecha de concurrencia queda corregida y validada por CI, pero el uploader actualizado y la plataforma todavía no están desplegados/validados en producción.


## Hito 201 — Reconciliación de excepciones de pago posteriores a la aprobación (26-12-2026)

- Se cerró una brecha P0 del ciclo de pagos: el webhook consultaba el estado actual de Mercado Pago, pero la RPC devolvía duplicado al recibir un estado posterior del mismo pago ya aprobado. Además, la validación HTTP no admitía estados logísticos posteriores a `paid`.
- La migración versionada `075_reconcile_post_payment_exceptions.sql` amplía el journal privado de eventos con resultados `refunded`, `partially_refunded` y `charged_back`; la RPC acepta el mismo pago en los estados `paid`, `queued_render`, `ready_to_print`, `printed` y `shipped`, y registra excepciones de manera idempotente.
- La precedencia de excepción es monotónica: una notificación antigua `approved` no puede limpiar un reembolso/contracargo posterior, y un estado de menor severidad no puede reemplazar uno de mayor severidad.
- La orden conserva su estado logístico, ID de pago, fecha de pago y snapshot histórico de comisión. Las excepciones dejan de ser consideradas pagos verificados por las funciones de producto existentes y no son elegibles para nuevas liquidaciones que exigen `mp_provider_status='approved'`.
- Se incorporó en administración el filtro de excepciones y el indicador agregado, y en el estado visible al titular etiquetas explícitas de reembolso, reembolso parcial y contracargo.
- No se implementaron reembolsos automáticos, reversos contables, reversión de liquidaciones ya registradas ni despublicación/cancelación automática de productos ya entregados. Esas políticas requieren definición y revisión manual.
- La identidad del evento interno incorpora el digest del payload, de modo que cambios del mismo estado del proveedor no quedan colapsados por la clave de estado sola.
- Migración 075 agregada a las cadenas PostgreSQL desechables de CI. No se aplicó a Supabase remoto.
- Commit funcional: `61b687d047242ad9010b2de97e441699f6454083`; ajuste de pruebas: `c5c9b1390e392b3e2e1de8ee3f037f4dfbdda0ab`.
- CI final del HEAD funcional: 9/9 checks SUCCESS; TypeScript y ESLint SUCCESS; pruebas de aplicación 416/416; PostgreSQL full-schema 66 tests OK (4 skips); queue/concurrency 34 tests; worker lifecycle 117 tests; migration-chain SUCCESS.
- Sin pruebas locales ni pruebas con usuarios; sin llamadas reales a Mercado Pago; sin escrituras/migraciones remotas Supabase/Storage; sin despliegues ni cambios Render; sin workflows manuales. PR #1 sigue abierta en Draft y `main` permanece intacta.

## HITO 202 — impedir procesamiento de renders y videos con pagos excepcionales (2026-12-27)

**Prioridad P0:** el Hito 201 ya registraba reembolsos, reembolsos parciales y contracargos, pero las colas de render y YouTube aún podían reclamar trabajos asociados a esas órdenes. Un trabajo ya iniciado también necesitaba volver a verificar el pago antes de avanzar, renovar un lease o completar el render.

**Implementación:**
- Nueva migración versionada `076_fence_render_queues_on_payment_state.sql`. La función de claim de render y la cola de subida privada a YouTube solo seleccionan órdenes con estado logístico elegible, `paid_at`, `mp_payment_id` y `mp_provider_status='approved'`.
- `advance_render_progress` comprueba de nuevo el pago bajo bloqueo de la fila de orden antes de registrar progreso.
- Un trigger de PostgreSQL bloquea la transición `processing → completed` cuando el pago ya no está verificado, incluso si una ruta de finalización intenta omitir la RPC cercada.
- `fail_render_job` convierte el intento en terminal y registra `PAYMENT_REQUIRES_MANUAL_REVIEW` cuando detecta una excepción; no programa reintento automático.
- `renew_youtube_upload_lease` exige pago verificado. `fail_youtube_upload` transforma el resultado en `error` de revisión manual y elimina el próximo reintento/lease cuando el pago dejó de estar aprobado.
- Se conserva la finalización de render de la migración 050: exige intención de Storage privada verificada por el claim vigente y marca esa intención como `completed`. Los paths de un intento anterior solo se adoptan después de que el claim actual los vuelva a confirmar. No se debilita la evidencia inmutable de hash/tamaño ni se admite una ruta no verificada.
- No se modifica la orden, el estado logístico, el journal de pagos, las comisiones históricas ni los artefactos privados ya guardados. No se ejecutan reembolsos ni reversos automáticos.
- Se añaden contratos PostgreSQL para: bloqueo de nuevos claims, detención de render ya iniciado, detención de lease de YouTube y conservación del requisito de intención de Storage. Los workflows aplican 076 solo en PostgreSQL desechable de CI; no se ejecuta contra Supabase remoto.

**CI final del commit funcional `82c81362a6f4c9711ca7520c7b3660d3e0d8d2b7`:** 4/4 workflows push y 7/7 pull_request SUCCESS (11/11 checks). TypeScript estricto SUCCESS; 416/416 pruebas de aplicación PASS; ESLint SUCCESS; PostgreSQL full-schema/RLS 66 tests OK (4 skips); cola PostgreSQL 37/37 OK; worker lifecycle/supervisor 117/117 OK; validación de audio privado, inventario read-only y contrato Docker SUCCESS. La cadena de migraciones histórica 001–075 también pasó. El workflow de cola aplicó 076 después de 073–075 en PostgreSQL desechable.

**Corrección de CI:** el primer ciclo detectó que la versión inicial de 076 reemplazaba la finalización existente y omitía el control de intención verificada de Storage. Se corrigió conservando el contrato de finalización 050 y añadiendo un trigger independiente para impedir completar renders con pagos excepcionales. La prueba de recuperación de paths antiguos y la prueba de finalización sin intención verificada volvieron a pasar. No se deshabilitaron suites ni se relajaron controles.

**Límites operativos:** la migración 076 permanece versionada, no aplicada remotamente; no se inició ni modificó ningún worker. Sin pruebas locales, pruebas con usuarios, llamadas reales a Mercado Pago/YouTube, escrituras remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. La ejecución real del procesador de eliminación continúa aplazada hasta que la plataforma esté funcionando.

**Estado del repositorio:** PR #1 continúa abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).

**Hito 202 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; se cierra una brecha P0 de autorización de trabajos ante excepciones de pago, pero la migración no está aplicada y la operación productiva/validación con usuarios permanece pendiente.

## HITO 203 — verificar el pago también al confirmar la subida privada a YouTube (2026-12-27)

### Prioridad P0 y brecha comprobada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde el HEAD documental `a8c3fe049fb1f616c430b1c13fa32565cd5b491f`. CI inicial: 2/2 workflows push y 7/7 pull_request SUCCESS; rama, PR #1 y main verificados.
- Hito 202 ya comprobaba el pago al reclamar la subida privada a YouTube, renovar el lease y registrar un fallo. Sin embargo, `complete_youtube_upload` de la migración 074 solo validaba el token y lease vigentes. Si el pago pasaba a reembolso/contracargo después de la última renovación y antes de la confirmación, podía marcarse `uploaded` aunque la orden ya no tuviera pago verificado.
- No se repitió Hito 202: el alcance de este hito se limita a la última transición transaccional de YouTube, no a los claims ni al render.

### Implementación
- Nueva migración versionada `077_fence_youtube_upload_completion_on_payment.sql` redefine la RPC existente `complete_youtube_upload(uuid,text,uuid)`.
- La RPC conserva la validación de ID de video, el token de claim y el lease no vencido; bloquea primero el trabajo y después consulta `render_job_has_verified_payment`, que bloquea la orden vinculada. La verificación del pago y la escritura de `render_jobs` + `memorials` ocurren en la misma transacción.
- Si el pago ya está reembolsado, parcialmente reembolsado, contracargado o no cumple el estado aprobado, la función rechaza la finalización con `YOUTUBE_UPLOAD_PAYMENT_NOT_VERIFIED`. El worker existente envía el error a `fail_youtube_upload`, que vuelve a comprobar el pago y deja el trabajo en `error` con `PAYMENT_REQUIRES_MANUAL_REVIEW`, sin reintento ni lease activo.
- La operación válida conserva el ID/URL, marca explícitamente la privacidad `private` y actualiza job y memorial de forma atómica. No elimina ni modifica automáticamente un video que YouTube ya hubiera aceptado antes de conocerse la excepción; ese caso requiere revisión manual.
- Se agrega una prueba PostgreSQL que cambia el pago a `refunded` después del claim y antes de completar: la finalización es rechazada, el fallo queda terminal en revisión manual, no se persiste ID de video ni fecha de reintento y el memorial no recibe un video. La prueba positiva existente sigue verificando finalización atómica para pago aprobado.
- Se actualizan los dos harness PostgreSQL y el workflow de colas para aplicar 077 después de 076 únicamente en PostgreSQL desechable de CI. Sin rutas HTTP, permisos browser, roles, buckets, políticas Storage ni cambios de UI.

### CI y límites
- Commit funcional/contractual: `f17f2f79723733cb7af3e802f7f39c3ae977a81f`.
- CI automática final: **4/4 workflows push + 7/7 pull_request = 11/11 SUCCESS**. TypeScript estricto y ESLint SUCCESS; **416/416 pruebas de aplicación PASS**; PostgreSQL full-schema/RLS **66 tests OK (4 skips)**; cola PostgreSQL **38/38 OK**; worker lifecycle/supervisor **117/117 OK**; migration-chain y contratos Docker/audio/inventario SUCCESS.
- El workflow de colas aplicó migraciones 073–077 en PostgreSQL desechable. El nuevo contrato `test_youtube_completion_rechecks_payment_and_stops_exceptional_upload` figura PASS. No se ejecutaron pruebas locales ni workflows manuales.
- Migración 077 solo versionada y probada en CI; no aplicada a Supabase remoto. No se llamó a YouTube ni Mercado Pago real, no se iniciaron workers, no se modificó Render, no hubo despliegues ni costos. Las pruebas con usuarios y el procesador real de eliminación siguen aplazados hasta que la plataforma esté funcionando.
- PR #1 continúa abierta en Draft, sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- **Hito 203 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; la protección adicional está validada por CI, pero no equivale a migración aplicada, despliegue ni operación E2E productiva.

## HITO 204 — bloquear reintentos administrativos de YouTube cuando el pago exige revisión (2026-12-27)

### Prioridad P0 identificada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde HEAD documental `af03bf5a1bdeb48b8c2d957b6d3f04948885f6a2`; se verificó CI automática inicial, rama, main y PR #1.
- Los Hitos 201–203 ya reconciliaban excepciones de Mercado Pago y bloqueaban claims, progreso, leases y finalización de render/YouTube. Sin embargo, la RPC administrativa `admin_retry_youtube_upload` heredada de 046 permitía pasar una subida en estado `error` a `retry` sin comprobar el pago vinculado. La cola posterior rechazaba el claim, pero el panel podía mostrar y aceptar una acción de reintento inútil para una orden reembolsada/contracargada, dejando incoherente la revisión manual.
- El alcance es exclusivamente la operación de reintento administrativo; no repite los fences de worker ni la verificación de finalización de Hitos 202–203.

### Implementación
- Nueva migración versionada `078_fence_admin_youtube_retry_on_payment.sql` redefine `admin_retry_youtube_upload(uuid,uuid)`.
- La RPC conserva la autorización de administrador con alcance `operations` o `global`, la validación de render completado, MP4 privado disponible y estado YouTube `error`; mantiene la auditoría append-only y preserva el MP4 y cualquier ID de video ya existente.
- Antes de cambiar el estado o emitir auditoría, llama a `render_job_has_verified_payment`, que bloquea la orden vinculada y exige estado logístico elegible, fecha e ID de pago y proveedor `approved`. Si el pago está reembolsado, parcialmente reembolsado, contracargado o no verificado, rechaza con `YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED`; no cambia estado, contador ni agenda, y no escribe evento de reintento.
- La RPC conserva `SECURITY DEFINER`, `search_path=public`, revoca EXECUTE de `public`, `anon` y `authenticated`, y mantiene EXECUTE solo para `service_role`. Se conserva el protocolo transaccional del trigger de 074 mediante el flag local `inmemori.youtube_claim_operation=admin_retry`.
- La API existente traduce el error a HTTP 409 con mensaje de revisión financiera. El panel de administración muestra «Revisión financiera · reintento bloqueado» y no ofrece el botón «Reintentar subida» cuando el error es `PAYMENT_REQUIRES_MANUAL_REVIEW`. Los demás errores elegibles conservan el reintento auditado.
- Se agregan contratos PostgreSQL: el reintento para orden reembolsada falla y no cambia fila ni auditoría; el reintento con pago aprobado sigue funcionando y genera exactamente un evento. Se agrega contrato de UI/API/migración.
- El workflow de colas aplica 078 solo en PostgreSQL desechable de CI; el harness local de integración incluye la migración. No se ejecuta contra Supabase remoto.

### CI y corrección
- Primer commit de implementación: `3829618fad69f45fcc0846df7ebe069bb4a58360`. Su primera CI detectó que el update de reintento debía establecer el flag transaccional exigido por el trigger de fencing 074. Se corrigió la RPC agregando el flag local `admin_retry`, sin quitar ni relajar el trigger.
- Commit funcional final: `90bcbeb536b922ccae0092eb5f7c60cd5ffe51f8`.
- CI automática final del commit funcional: **4/4 workflows push + 7/7 pull_request = 11/11 SUCCESS**. TypeScript estricto SUCCESS; **417/417 pruebas de aplicación PASS, 0 fallos**; ESLint SUCCESS; PostgreSQL full-schema/RLS **66 tests OK (4 skips)**; cola PostgreSQL **40/40 OK**; worker lifecycle/supervisor **117/117 OK**; migration-chain **34 tests OK** y audio privado SUCCESS.
- Los dos contratos nuevos aparecen PASS en CI. Las migraciones 073–078 se aplicaron únicamente en PostgreSQL desechable de la suite de colas. No se ejecutaron pruebas locales ni workflows manuales.

### Límites operativos y estado
- La migración 078 está versionada y validada en CI, pero no aplicada a Supabase remoto. No se contactó YouTube/Mercado Pago reales ni se iniciaron workers.
- Sin pruebas con usuarios, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, costos ni recursos nuevos. La ejecución real del procesador de eliminación sigue aplazada hasta que la plataforma esté funcionando.
- PR #1 permanece abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- **Hito 204 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; la coherencia del reintento queda validada por CI, pero no hay migración remota ni operación productiva/E2E certificada.

## HITO 205 — alinear autorización de despacho con el modelo de dos tipos de cuenta (2026-12-27)

### Prioridad P0 identificada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde HEAD documental `7d037899003c04ac0ee3f96115b73b15c9ebff39`; se verificaron rama, `main`, PR #1 y CI automática inicial.
- La RPC `admin_advance_order_fulfillment`, creada antes del Hito 079 en la migración 064, conservaba la condición heredada `access_level in ('admin','superadmin')`. El modelo de cuentas actual solo permite `Usuario` y `Administrador`, y las concesiones solo admiten `admin` con alcance `operations` o `global`. La rama heredada era hoy inalcanzable por las restricciones de tabla, pero dejaba una autorización SQL residual contradictoria con el contrato P0 del proyecto.
- La API ya resolvía `getAdminContext` por sesión y grant vigente; el defecto era la falta de alineación y auto-contención de la RPC de servicio. No se reabren los hitos de conciliación de pago ni la lógica logística de despacho.

### Implementación
- Nueva migración versionada `079_lock_order_fulfillment_to_admin_account_model.sql`.
- Redefine `admin_advance_order_fulfillment` para exigir `access_level='admin'`, `scope in ('operations','global')` y `revoked_at is null`. Elimina el overload histórico de cuatro argumentos para que los parámetros opcionales de seguimiento resuelvan a una única firma.
- Conserva la validación de pago verificado (`paid_at`, `mp_payment_id`, proveedor `approved`), transiciones válidas `ready_to_print → printed` y `printed → shipped`, transportista/código/URL HTTPS, bloqueo de fila, auditoría append-only y ejecución exclusiva de `service_role`.
- Se agregó contrato PostgreSQL que confirma que un perfil con `role='admin'` pero sin grant activo no puede imprimir ni despachar, no cambia la orden y no genera evento de auditoría. Los contratos existentes conservan las transiciones válidas y los datos de seguimiento.
- Se agregó contrato de aplicación para exigir el nivel y los alcances permitidos y descartar el literal de rol heredado.
- Se alinearon los harness de PostgreSQL desechable con la migración histórica 064 de seguimiento antes de aplicar 079, de modo que el contrato pruebe la firma y columnas reales de despacho. El workflow de CI aplica 079 exclusivamente en PostgreSQL efímero.

### CI, correcciones y evidencia
- Primer commit: `74c97f77159b807e4b1b09373806d1dcde40d32d`; commits correctivos de harness/RPC: `0b8fe5bac2328f14aa593b0382592712cb8485d9`, `c018045e8135e63937712ee58a1e07076d746dd3`; ajuste final de datos de prueba: `2386776875d0737299a2f1fcf7cdd444a41209ac`.
- Las primeras ejecuciones automáticas revelaron: overload ambiguo al conservar la firma antigua, harness sin migración 064/columnas de seguimiento y una llamada de prueba sin transportista/URL requeridos. Se corrigieron explícitamente; no se deshabilitaron pruebas ni se relajó validación de despacho.
- CI automática final del commit funcional: **9/9 checks SUCCESS**, 0 fallos, 0 pendientes. Suite de aplicación **417/417 PASS**; PostgreSQL full-schema/RLS **67 tests OK (4 skips)**; PostgreSQL queue **40/40**; worker lifecycle **117/117**; migration-chain **34 tests**; audio privado, inventario read-only, supervisor, Docker runtime contract y lockfile SUCCESS.
- El nuevo contrato `test_order_fulfillment_requires_active_admin_grant_and_rejects_legacy_profile_role` figura PASS. Migración 079 y 064 se ejecutaron solo en PostgreSQL desechable de CI. No se ejecutaron pruebas locales.

### Límites operativos y estado
- Migración 079 versionada y validada por CI, no aplicada a Supabase remoto. Sin escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, pruebas con usuarios, recursos nuevos ni costos.
- La ejecución real del procesador de eliminación continúa aplazada hasta que la plataforma esté funcionando.
- PR #1 continúa abierta en Draft, sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- **Hito 205 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; el contrato de autorización queda alineado y validado en CI, pero no se afirma operación productiva ni puesta en marcha.


## HITO 206 — revisión de exportación, descargas privadas y aislamiento entre cuentas (2026-12-27)

- Se revisó desde el HEAD funcional/documental `27c12eadb09259cdafe1262dc1d249cdf191a83f`, sin repetir los recorridos ya cubiertos en las revisiones previas del Hito 206.
- La exportación `GET /api/account/export` exige sesión mediante `auth.getUser()`; consulta perfil, historias, órdenes y tickets por el ID del usuario, y limita medios/cápsulas/consentimientos a historias propias y mensajes a tickets propios. Las lecturas paginan hasta 5.000 filas y fallan cerradas ante errores o límites.
- La exportación devuelve JSON `private, no-store`, excluye rutas internas de Storage y elimina los paths de los metadatos serializados. Los binarios no se incrustan: las descargas se emiten mediante enlaces firmados de 600 segundos para fotos, audio, video y placas QR. La UI solicita la copia bajo acción del titular, valida la forma de la respuesta y comunica la caducidad.
- Se verificó la reproducción privada de video: sesión, titularidad del memorial, publicación válida, orden propia, pago y plan elegible; path del MP4 validado contra memorial/job; URL firmada de 60 segundos; respuesta no-cache y sin revelar el path.
- Se verificó audio privado: sesión, memorial propio privado, orden/pago/plan; lecturas filtradas por memorial y owner con estado `ready`; paths generados por RPC de reserva server-only; retiro por RPC y worker, sin exponer paths ni IDs internos.
- La descarga QR de la ruta propia comprueba bucket `memorial-plates` y paths deterministas derivados de orden/memorial antes de firmar STL/SVG por 60 segundos; exige titularidad, pago aprobado y entitlement.
- Observación de defensa en profundidad: la exportación usa los paths/bucket almacenados de los artefactos QR y de video para generar enlaces firmados, mientras que la ruta específica de QR aplica una validación de identidad de path más estricta. No se encontró una vía de escritura controlada por otro usuario sobre esas filas ni evidencia reproducible de que una cuenta pueda inducir la firma de un objeto ajeno; por tanto no se clasifica como P0 ni se introduce un cambio especulativo. Conviene mantener esta diferencia visible para una revisión con evidencia de escritura/alteración de metadatos.
- Las pruebas contractuales existentes de exportación cubren sesión, filtros por owner, paginación/límite, exclusión de paths/secrets, enlaces temporales y descarga iniciada por el usuario. No se ejecutaron pruebas locales ni pruebas con usuarios.
- Estado Git verificado: rama `chore/reproducible-npm-lock`, HEAD `27c12eadb09259cdafe1262dc1d249cdf191a83f`; `main` `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierta en Draft, sin merge. Compare: 2.275 commits ahead y 2 behind.
- CI automática del HEAD: 2/2 workflows de push y 7/7 de pull_request en SUCCESS. No se iniciaron/reintentaron workflows manualmente.
- No se encontró una brecha P0 demostrable en exportación, enlaces firmados, archivos privados o aislamiento entre cuentas. Sin cambios de código ni migraciones. No se modificó `main`, no hubo merge/rebase, despliegues, cambios Render, escrituras/migraciones remotas Supabase/Storage ni costos.
- El procesador real de eliminación y las pruebas con usuarios continúan aplazados hasta que la plataforma esté funcionando.
- **Hito 206 cerrado como revisión sin cambios funcionales**, sin declarar validación productiva. Progreso global estimado: **95%**, manual y provisional.


## HITO 207 — bootstrap verificable del Administrador de la plataforma (2026-12-27)

### Brecha P0 de verificación
- La identidad designada tenía dos migraciones especiales versionadas (`20261222170000_designated_platform_admin.sql` y `20261222170200_designated_admin_access_grant.sql`) que actualizan el perfil y otorgan el grant global consumido por `get_current_admin_access()`.
- La cadena PostgreSQL desechable de CI no aplicaba esas migraciones ni ejercitaba el bootstrap. La falta de cobertura podía dejar sin detectar una regresión que impidiera el acceso administrativo inicial aunque el perfil figurara como `admin`.
- No se afirmó que una cuenta real careciera del grant: no se consultó ni modificó Supabase remoto.

### Implementación de CI y contratos
- Se incorporaron ambas migraciones timestamped a `.github/workflows/migration-chain-postgres.yml`, después de las migraciones versionadas que crean el modelo unificado de cuentas y `admin_access_grants`.
- El fixture de CI crea una cuenta Auth designada antes de las migraciones, simulando una cuenta existente. Las migraciones deben completar el backfill de `profiles.role='admin'` y crear un grant activo `access_level='admin'`, `scope='global'`, `reason_code='designated_owner_bootstrap'`.
- `workers/tests/sql/designated_admin_bootstrap_assertions.sql` comprueba el backfill, la función `handle_new_user` y su trigger. Después elimina solo el fixture en PostgreSQL efímero y vuelve a crear la identidad para ejecutar el camino de registro futuro; verifica que el trigger emita el mismo grant global.
- El contrato crea además un usuario ordinario cuyo `raw_user_meta_data` intenta declararlo admin/global y verifica que el perfil permanezca `user` y no reciba ningún grant. La metadata del cliente no puede elevar privilegios.
- Se agregaron ambos paths de aserción a los filtros push/pull_request del workflow, para que futuros cambios al contrato vuelvan a ejecutar esta validación.
- No se cambiaron roles ni RPC de producción; no se habilitaron nuevas facultades ni se alteró el bootstrap remoto.

### Verificación
- HEAD funcional/contractual final: `e6df06291fc97b194bc99dcda9230bc9ffb33a12`.
- CI automática: **3/3 workflows push + 7/7 pull_request = 10/10 SUCCESS**, sin fallos ni pendientes.
- Las dos ejecuciones de `migration-chain` (push y pull_request) aplicaron ambas migraciones timestamped y terminaron SUCCESS. El paso de aserciones de bootstrap y aislamiento de metadata terminó SUCCESS.
- También finalizaron SUCCESS: TypeScript/tests/ESLint de aplicación, PostgreSQL/cola/worker, audio privado, inventario de video read-only, supervisor, Docker runtime contract (sin ejecutar contenedores) y lockfile reproducible.
- No se ejecutaron pruebas locales ni workflows manuales.

### Límites y estado
- Las migraciones se ejecutaron exclusivamente en PostgreSQL desechable de CI. No se aplicaron a Supabase remoto; no se modificó ninguna cuenta real ni se concedió/revocó acceso real.
- Sin escrituras Storage, cambios Render, despliegues, merge/rebase, modificación de `main`, recursos nuevos ni costos. PR #1 continúa abierta en Draft y sin merge.
- El Prompt Maestro de Mejoras Futuras permanece intacto.
- **Hito 207 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional. Se cierra una brecha de verificación del acceso administrativo inicial; no equivale a activar el acceso en Supabase, desplegar la plataforma ni validar producción.

## HITO 208 — completar el Centro de herramientas del Administrador de la plataforma (2026-12-27)

### Construcción UI
- Se completó el recorrido del Centro de herramientas en `src/components/admin/AdminConsole.tsx`, sin crear nuevas APIs, roles ni facultades.
- Se agregó acceso directo a Moderación de condolencias para ambos alcances administrativos.
- Se separaron correctamente «Directorio de usuarios» (`users`) y «Permisos administrativos» (`access`); antes una única tarjeta titulada «Usuarios y permisos» conducía solo al directorio.
- Se agregaron accesos globales explícitos a Auditoría, Revisión de archivos MP4 y Solicitudes de privacidad, además de conservar Planes y precios.
- Las herramientas globales se renderizan únicamente cuando `accessScope === "global"`; el alcance operations conserva solo las secciones que ya tenía autorizadas. Se mantienen los permisos efectivos del servidor y no se agregan controles simulados para integraciones, credenciales, despliegues ni cambios de infraestructura.
- Se amplió `tests/admin-console.test.ts` para comprobar los destinos de navegación y la separación de herramientas globales. La primera ejecución detectó una expectativa de texto demasiado sensible a mayúsculas en el propio test; se corrigió la aserción, sin relajar el comportamiento del producto.

### Verificación automática
- HEAD final: `5fdd9ff3d55cd5c310b81af49bb06874dac8f18d`.
- Commit funcional de UI: `a276eb9730cc2846f60292edd31c41c6082be0ce`; commits de contrato: `86dee09d49eea4cfc8fa37c35c5567d930007bf6` y `5fdd9ff3d55cd5c310b81af49bb06874dac8f18d`.
- CI automática final del HEAD: **9/9 workflows SUCCESS** (7 pull_request + 2 push). Suite de aplicación: **418/418 PASS**, TypeScript estricto SUCCESS y ESLint SUCCESS. También SUCCESS los contratos de migraciones PostgreSQL, cola/render, worker supervisor, audio privado, inventario de video read-only, Docker runtime contract (sin ejecutar contenedores) y lockfile reproducible.
- No se ejecutaron pruebas locales ni workflows manuales.

### Límites y estado
- No se modificó la lógica de autorización, APIs, base de datos ni Storage. No se consultó ni modificó Supabase remoto; no hubo cambios Render, despliegues, operaciones de proveedores ni recursos/costos nuevos.
- Rama: `chore/reproducible-npm-lock`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 sigue abierta en Draft, sin merge. Compare: 2.290 commits ahead y 2 behind.
- Prompt Maestro de Mejoras Futuras permanece sin cambios.
- **Hito 208 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional. La mejora de navegación está validada por CI, pero no acredita despliegue, activación de infraestructura ni validación productiva.

## DIRECTIVA PERMANENTE — USO INTENSIVO Y COORDINADO DE COMPLEMENTOS PARA TERMINAR INMEMORI 1.0 (2026-12-27)

### Objetivo prioritario
Acelerar de forma tangible la construcción y finalización funcional de InMemori 1.0 utilizando los complementos, conectores, herramientas especializadas y capacidades de trabajo disponibles en ChatGPT. Esta directiva es transversal y debe aplicarse desde el siguiente hito hasta completar la primera versión funcional.

### Requerimiento obligatorio de uso
- Antes de iniciar cada tarea o hito, identificar qué complementos conectados y herramientas disponibles pueden contribuir directamente al trabajo. Usar todos los que sean pertinentes para esa tarea; no limitarse por costumbre a una sola integración ni resolver manualmente tareas que un complemento conectado pueda ejecutar mejor.
- Aprovechar, según corresponda, Superpowers para planificación de ingeniería, descomposición, TDD y depuración; Context7 para documentación técnica vigente y APIs reales; Figma para diseño, revisión y especificación de interfaz; GitHub para inspección y modificación controlada del repositorio, PR y CI; y las integraciones de Supabase, Render u otros servicios cuando la tarea realmente las requiera y su uso esté autorizado.
- Descubrir y utilizar también otros complementos conectados que puedan aportar valor. No asumir que la lista anterior es exhaustiva. Consultar las instrucciones/skills obligatorias de cada complemento antes de usar sus herramientas cuando existan.
- Coordinar los complementos como un flujo de trabajo: investigación y diseño, implementación, pruebas/depuración, revisión y documentación. Ejecutar en paralelo las tareas independientes cuando sea seguro; compartir resultados entre etapas para evitar repetir búsquedas, inspecciones o trabajo ya realizado.
- Preferir acciones directas y verificables en el repositorio y en los sistemas conectados, en lugar de entregar solamente instrucciones para que el usuario haga manualmente tareas que el asistente puede completar con los permisos ya concedidos.
- No afirmar que un complemento está conectado, fue utilizado, que una acción se completó o que un resultado pasó validación si no existe evidencia verificable. Si un complemento pertinente no está conectado, no está disponible o falla, informar el bloqueo concreto y continuar con las herramientas alternativas disponibles, sin detener innecesariamente el resto del trabajo.
- No invocar complementos irrelevantes por cumplir una cuota: la obligación es aprovechar todos los complementos aplicables y disponibles, no ejecutar acciones inútiles ni duplicadas. Explicar brevemente cualquier complemento importante que no se use por no ser pertinente a ese hito.

### Velocidad y entrega
- Reducir ciclos de análisis repetitivo y auditorías sin cambios. Revisar el contexto y los hitos cerrados una sola vez, reutilizar evidencia vigente y pasar a construir el siguiente módulo funcional.
- Dividir el trabajo en entregables pequeños y verificables, priorizar los bloqueos reales de producto y completar recorridos de extremo a extremo antes de abrir frentes secundarios.
- Usar los complementos para acelerar investigación, implementación, pruebas automáticas y documentación; no convertir la conexión de complementos en una nueva fase de espera.
- Al terminar cada hito, registrar los cambios y evidencia, verificar CI automática, actualizar los documentos rectores append-only y proponer inmediatamente el siguiente hito. Mantener el porcentaje global basado en funcionalidad demostrada, no en cantidad de herramientas utilizadas ni en commits/documentación.

### Límites que permanecen obligatorios
Esta directiva no revoca ni flexibiliza ninguna restricción vigente del proyecto: costo cero; no crear recursos, servicios, repositorios o entornos nuevos que generen costos; no modificar `main`, fusionar la PR #1 ni cambiar su estado sin autorización; no iniciar, reintentar o cancelar workflows manualmente; no desplegar ni modificar Render/AutoDeploy; no realizar escrituras, migraciones ni operaciones destructivas en Supabase o Storage remotos; no ejecutar operaciones reales de proveedores, procesadores o workers que sigan bloqueados; y respetar privacidad, titularidad, consentimiento, seguridad y el modelo de dos tipos de cuenta. Los complementos se usan dentro de estos límites, no para eludirlos.

### Criterio de finalización
El objetivo no es demostrar que se conectaron complementos, sino terminar InMemori 1.0: interfaz completa, recorridos de usuario y administración funcionales, APIs y persistencia coherentes, pruebas automáticas aprobadas y puesta en marcha únicamente cuando las operaciones externas estén autorizadas. La estimación global solo aumenta ante funcionalidad nueva comprobada y evidencia suficiente.


## HITO 209 — Reconciliación operativa de audio privado (2026-12-27)

La limpieza de pistas privadas debe ejecutarse como proceso independiente del render de video y de la subida a YouTube. Se incorpora `workers/memorial_audio_cleanup_worker.py` al supervisor general, con heartbeat propio, watchdog, reinicio independiente y apagado coordinado.

- El worker reutiliza exclusivamente `cleanup_private_memorial_audio`, que reclama tombstones con lease, valida rutas inmutables del bucket privado `memorial-audio`, confirma la ausencia del objeto y conserva la reconciliación ante respuestas ambiguas.
- Cada ciclo procesa un lote máximo de 100 pistas. Intervalo predeterminado de 900 segundos; heartbeat cada 30 segundos y umbral de heartbeat obsoleto de 120 segundos.
- El proceso solo puede acceder a Supabase/Storage si están explícitamente habilitados `INMEMORI_MEMORIAL_AUDIO_STORAGE_READY=true` e `INMEMORI_MEMORIAL_AUDIO_CLEANUP_ENABLED=true`. La limpieza es independiente de `INMEMORI_MEMORIAL_AUDIO_ENABLED`: desactivar nuevas cargas no debe impedir retirar objetos ya marcados para eliminación.
- Con cualquiera de los dos flags de limpieza cerrado, el ciclo retorna como deshabilitado sin crear cliente ni efectuar lecturas/escrituras de base de datos o Storage. La URL y la clave service-role son obligatorias cuando el latch está abierto; nunca se exponen al navegador.
- La activación de nuevas cargas sigue protegida por el latch de infraestructura de `src/lib/memorial-audio-feature.ts`, que permanece cerrado hasta una liberación operativa separada. No abrirlo ni cambiar variables de Render como parte de este hito.
- El workflow automático de supervisor valida arranque, reinicio independiente, apagado, los tres caminos de latch y la ejecución acotada. No ejecutar workflows manualmente ni pruebas locales.
- Mantener las restricciones de costo cero, no despliegue, no cambios Render, no escrituras remotas Supabase/Storage y no operaciones reales mientras los flags sigan cerrados.


## HITO 210 — Exportación integral de actividad personal y consentimientos (2026-12-27)

La descarga privada de datos del titular debe incluir también los registros de actividad y consentimiento que ya forman parte del producto, no solamente historias, órdenes y archivos multimedia.

- Extender `GET /api/account/export` para incluir notificaciones internas owner-scoped (`user_notifications`), solicitudes de uso de biografía IA (`biography_ai_requests`), solicitudes de restauración fotográfica y su consentimiento explícito (`photo_restoration_requests`), y solicitudes de eliminación de cuenta con su historial de eventos (`account_deletion_requests`, `account_deletion_request_events`).
- Cada colección se consulta con la identidad derivada de `auth.getUser()`; el historial de privacidad se limita a los IDs de solicitudes obtenidos para esa misma cuenta. Nunca aceptar IDs de titular desde el cliente.
- La exportación solo incluye columnas necesarias. No exportar hash del correo de confirmación, IDs de actores administrativos, detalles internos de eventos, modelo/proveedor, payloads de proveedor, secretos, tokens ni rutas de Storage.
- Mantener paginación acotada, respuesta completa o error genérico 503, `private, no-store`, y enlaces temporales firmados de 10 minutos para binarios privados disponibles.
- Actualizar el texto de la interfaz para enumerar notificaciones, solicitudes de privacidad y registros de consentimiento. No se incorpora una nueva dependencia, migración o escritura remota.
- Validar con CI automática de aplicación, TypeScript estricto y ESLint. No ejecutar pruebas locales ni workflows manuales.


## HITO 211 — filtros server-side de notificaciones (27-12-2026)

- Se completa la bandeja de avisos con filtros «Todos» y «Sin leer» en el espacio del usuario.
- GET /api/notifications acepta status=all|unread; el filtro desconocido se rechaza con HTTP 400. En unread, la consulta del feed aplica read_at IS NULL en servidor antes de ordenar y paginar.
- El contador unreadCount permanece como total de pendientes del titular autenticado, separado del filtro visual. Todas las consultas siguen limitadas por user_id derivado de auth.getUser(); no se acepta owner id del cliente.
- La UI expone controles accesibles con aria-pressed, reinicia paginación al cambiar de filtro, mantiene el control de respuestas obsoletas y vuelve a cargar la primera página tras un PATCH confirmado en modo unread.
- Se conservan no-store, PAGE_SIZE=50, MAX_OFFSET=100000, los enlaces existentes y el modelo de dos cuentas. Sin migraciones ni cambios en RLS, triggers, proveedores o infraestructura.
- TDD comprobado en CI: el commit de contratos e8f62d92eca5a5b4b9d85f3fd78baa9067867523 falló en los dos contratos nuevos por ausencia de filtro; el commit funcional 2696d3db635640da77bac96e20459baeb087d270 pasó 421/421 pruebas, TypeScript y ESLint. Los 7 workflows PR y 3 workflows push terminaron SUCCESS.
- Sin pruebas locales, despliegues, operaciones remotas, cambios Supabase/Storage/Render ni workflows manuales. main intacta c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 permanece Draft/open/unmerged.
- Progreso global estimado se mantiene en 95%, manual y provisional: la mejora de bandeja queda verificada por CI, pero no acredita activación productiva ni cierre completo de la plataforma.


## HITO 212 — filtros de estado del Centro de soporte del titular (2026-12-27)

- La bandeja privada del titular añade filtros «Todas», «Activas», «Esperando tu respuesta» y «Resueltas».
- El GET existente acepta `status=all|active|waiting_user|resolved`; valores desconocidos se rechazan con HTTP 400.
- El servidor aplica los grupos de estados antes de ordenar y paginar: active = open/in_progress; waiting_user = waiting_user; resolved = resolved/closed. El filtro all conserva todos los estados.
- La UI mantiene la paginación de 50 conversaciones, reinicia lista/offset/selección al cambiar filtro y conserva el historial incremental, los estados de carga/error y la protección contra respuestas obsoletas.
- Las consultas siguen limitadas por `user.id` obtenido de `auth.getUser()`; no se acepta identidad de titular del cliente. Se mantienen `private, no-store`, CSRF, roles y permisos existentes.
- Sin migraciones, cambios RLS, Storage, proveedores, dependencias o infraestructura.
- CI automática del HEAD `f4b9deb5d7ace8d8989faa33f28fe9790f4cfac4`: 7/7 workflows SUCCESS; 423/423 pruebas de aplicación PASS; TypeScript SUCCESS; ESLint 0 errores y 5 advertencias preexistentes fuera de los archivos modificados.
- El test-first detectó inicialmente la ausencia de los contratos de filtro; la CI posterior del código final pasó íntegramente. Sin pruebas locales ni workflows manuales.
- No se desplegó ni se validó el servicio productivo. `main` permanece intacta; PR #1 continúa abierta en Draft y sin merge.
- Progreso global estimado: 95%, manual y provisional. Esta mejora completa una capacidad de navegación del titular, pero no acredita la puesta en marcha ni el cierre integral de 1.0.


## HITO 213 — búsqueda por asunto en la bandeja administrativa de soporte (2026-12-27)

- Se añadió búsqueda parcial e insensible a mayúsculas/minúsculas por asunto en la bandeja del Administrador de la plataforma. El campo es accesible, submit-driven y ofrece acción para limpiar la búsqueda.
- GET /api/admin/support/tickets acepta el parámetro opcional q, normaliza espacios externos, admite hasta 100 caracteres y rechaza longitudes mayores con HTTP 400 antes de consultar support_tickets.
- Los caracteres %, _ y backslash se escapan como texto literal en el patrón ILIKE. La búsqueda y el filtro de estado se aplican en la consulta del servidor antes de ordenar y paginar.
- El término q se conserva en las páginas adicionales. Al aplicar/limpiar se reinician lista, offset y selección; requestId invalida respuestas antiguas. El filtro de estado vigente se conserva.
- Se mantienen getAdminContext(), PAGE_SIZE=50, MAX_OFFSET=100000, orden estable, private/no-store, datos privados y mensajes append-only. No se modifica el Centro de soporte del titular.
- Archivos funcionales: src/lib/support/search.ts, src/app/api/admin/support/tickets/route.ts y src/components/admin/SupportInbox.tsx. Contratos: tests/support-center.test.ts. Especificación y plan: docs/superpowers/specs/2026-12-27-admin-support-subject-search-design.md y docs/superpowers/plans/2026-12-27-admin-support-subject-search.md.
- TDD/CI: el commit test-only d090a4e3ccb9c8fe40aa13f88112c9b26ce65782 falló en TypeScript porque el helper aún no existía (RED esperado). El primer ciclo de implementación tuvo un contrato estático con expectativa de llamada incorrecta; se corrigió para verificar la llamada real al builder sin debilitar el comportamiento. SHA funcional/pruebas final: ffcabb1c113881d12f03a547c105195626a337d5.
- CI automática final: 7/7 workflows pull_request y 3/3 push SUCCESS; suite de aplicación 427/427 PASS; TypeScript SUCCESS; ESLint 0 errores y 5 advertencias preexistentes fuera de los archivos modificados; npm audit 0 vulnerabilidades.
- El workflow automático de migraciones usó PostgreSQL desechable de CI y terminó SUCCESS. No se ejecutaron pruebas locales ni workflows manuales; no se accedió ni escribió en Supabase remoto o Storage.
- Sin migraciones nuevas, cambios RLS, dependencias, Render, AutoDeploy, despliegues, operaciones de proveedores, recursos ni costos. main permanece intacta y PR #1 continúa abierta, Draft y sin merge.
- Progreso global: 95%, manual y provisional. Esta mejora acelera la gestión administrativa, pero no demuestra puesta en marcha productiva ni finalización completa de 1.0.


## HITO 214 — filtro por tema en la bandeja administrativa de soporte (2026-12-27)

- La bandeja del Administrador de la plataforma incorpora un filtro por las seis categorías ya definidas en la migración 062: Cuenta, Historias, Pedidos, Pagos, Problema técnico y Otra consulta.
- El filtro se combina con el estado y la búsqueda parcial por asunto; el servidor valida la categoría cerrada y aplica la igualdad exacta antes de ordenar y paginar. Un valor desconocido devuelve HTTP 400 antes de consultar `support_tickets`.
- La UI conserva el tema en la primera página y en la carga incremental, reinicia lista/selección/offset al cambiarlo y mantiene la protección contra respuestas obsoletas. Se etiqueta también el selector de estado para accesibilidad.
- No se agregan categorías, roles, estados, tablas, migraciones, RPC, dependencias ni recursos. No se modifica el Centro de soporte del titular ni el historial append-only.
- Archivos: `src/app/api/admin/support/tickets/route.ts`, `src/components/admin/SupportInbox.tsx`, contratos en `tests/support-center.test.ts`; especificación y plan en `docs/superpowers/specs/2026-12-27-admin-support-category-filter-design.md` y `docs/superpowers/plans/2026-12-27-admin-support-category-filter.md`.
- CI: no se devolvieron ejecuciones automáticas pull_request ni push para el commit de contratos ni para el HEAD de implementación al consultar GitHub. No se iniciaron workflows manuales ni pruebas locales; por tanto, la ejecución de los nuevos contratos, TypeScript y ESLint queda **sin confirmar**.
- Sin cambios en main, Supabase/Storage remoto, Render, AutoDeploy, despliegues, proveedores o costos. PR #1 sigue abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: 95%, manual y provisional. La funcionalidad está versionada, pero no se incrementa el porcentaje sin verificación automatizada y validación productiva.


### Verificación final de Hito 214
- HEAD funcional probado: `3c7c1f20e14ecbe914ec7d5d6a08ac8c4edc2ab`. La CI automática consultada en el HEAD documental de esta etapa terminó: **7/7 workflows pull_request SUCCESS y 2/2 workflows push SUCCESS**.
- Suite de aplicación: **430/430 PASS** (incluye los tres contratos nuevos de categoría); TypeScript estricto SUCCESS; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes en otros archivos.
- También finalizaron SUCCESS los workflows de migraciones PostgreSQL desechable, integración de cola/render, supervisor, Docker runtime contract (sin ejecutar contenedores), inventario read-only de video, validadores de audio privado, landing/preview/portal comercial y lockfile reproducible.
- La prueba RED del commit test-only no quedó observada en CI: GitHub no devolvió ejecuciones para ese SHA. Los contratos se añadieron antes de la implementación y el conjunto completo pasó en el HEAD final; no se ejecutaron pruebas locales.
- Los tests de migraciones y PostgreSQL corrieron únicamente en infraestructura desechable de CI; no hubo escrituras en Supabase remoto ni Storage.


## HITO 215 — filtros por estado en Mis órdenes (2026-12-27)

- El panel autenticado «Mis órdenes» incorpora cinco vistas: Todas, Pendientes, Pago confirmado, En preparación y Despachadas.
- Los grupos se mapean únicamente a estados comerciales existentes: pending = draft/pending_payment; confirmed = paid; processing = queued_render/ready_to_print/printed; shipped = shipped. No se crearon nuevos estados.
- GET /api/dashboard/orders valida status como lista cerrada y devuelve HTTP 400 ante valores desconocidos antes de consultar. El filtro se aplica server-side antes de ordenar y paginar.
- La consulta conserva owner scope mediante auth.getUser() y user.id, private/no-store, Vary Cookie, PAGE_SIZE=50, MAX_OFFSET=100000 y orden estable created_at/id.
- La UI envía el filtro al cambiar de vista y en cada página adicional. Invalida peticiones anteriores, reinicia la lista y offset, informa carga/errores y presenta un mensaje contextual cuando el grupo no tiene órdenes.
- Archivos funcionales: src/app/api/dashboard/orders/route.ts y src/components/dashboard/OrderCollection.tsx. Contratos en tests/dashboard-workspace.test.ts. Especificación y plan en docs/superpowers/specs/2026-12-27-owner-order-status-filters-design.md y docs/superpowers/plans/2026-12-27-owner-order-status-filters.md.
- CI final del HEAD funcional/documental de esta etapa b749404b75658ffc01c9571648f382737eaf77c5: 7/7 workflows pull_request y 2/2 push SUCCESS; suite aplicación 432/432 PASS; TypeScript estricto SUCCESS; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes fuera de los archivos modificados; npm audit 0 vulnerabilidades.
- También SUCCESS: migraciones completas sobre PostgreSQL desechable, integración de cola/Render/PostgreSQL, supervisor, audio privado, inventario read-only de video y Docker runtime contract (sin ejecutar contenedores).
- TDD: contratos se versionaron antes del código, pero CI no inició para el commit test-only; no se observó RED aislado. El primer ciclo de CI detectó dos expectativas contractuales antiguas/estáticas desalineadas (ruta de paginación y forma de aria-pressed); se corrigieron las aserciones para describir el contrato real, sin debilitar el comportamiento. La CI final aprobó todos los contratos.
- Sin tests locales ni workflows manuales. PostgreSQL solo en runner desechable de CI; sin escrituras en Supabase remoto o Storage. Sin cambios en main, Render/AutoDeploy, despliegues, proveedores, roles, tablas, migraciones, dependencias, recursos o costos.
- PR #1 permanece abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras intacto.
- Progreso global estimado: 95%, manual y provisional. Se mantiene porque esta mejora de navegación está verificada, pero no acredita despliegue ni aceptación end-to-end de la plataforma completa.


## HITO 216 — filtros server-side del historial de órdenes de aliados (2026-12-27)

- El portal de aliados permite filtrar sus órdenes por Todos los estados, Borrador, Pendiente de pago, Pagada, En producción, Lista para imprimir, Impresa y Enviada.
- `GET /api/partner/overview?section=orders` acepta la lista cerrada `all|draft|pending_payment|paid|queued_render|ready_to_print|printed|shipped`; estados desconocidos devuelven HTTP 400.
- El filtro se aplica en la consulta de `orders` antes del orden estable y la paginación. La consulta conserva `partner_id = user.id` derivado de `auth.getUser()`; el cliente no puede elegir el aliado.
- La UI solicita la primera página al cambiar estado, conserva el filtro en cada página adicional, actualiza el total server-side y descarta respuestas obsoletas. La búsqueda textual por ID/plan continúa limitada a las filas cargadas y así se informa explícitamente.
- Archivos: `src/app/api/partner/overview/route.ts`, `src/components/partners/PartnerOrderHistory.tsx`, contratos en `tests/partner-portal.test.ts`; diseño y plan en `docs/superpowers/specs/2026-12-27-partner-order-status-filters-design.md` y `docs/superpowers/plans/2026-12-27-partner-order-status-filters.md`.
- GitHub Actions no devolvió ejecuciones automáticas para los commits de contratos ni para el HEAD funcional consultado. No se ejecutaron pruebas locales ni workflows manuales; por lo tanto, los contratos, TypeScript y ESLint quedan sin confirmar en CI para este hito.
- Sin migraciones, cambios de roles/RLS, Supabase o Storage remotos, Render, AutoDeploy, despliegues, proveedores, dependencias, recursos o costos. `main` permanece intacta; PR #1 sigue abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: 95%, manual y provisional. La funcionalidad está implementada en la rama, pero no se incrementa el porcentaje sin CI automatizada ni validación productiva.


### Verificación final — Hito 216
- La CI automática del HEAD funcional `9c286a37dad7da91b4e868805d9e83a7da27a492` finalizó 7/7 workflows pull_request y 2/2 workflows push en SUCCESS.
- Suite de aplicación: 433/433 PASS; TypeScript estricto SUCCESS; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes fuera de los archivos modificados; npm audit 0 vulnerabilidades.
- También SUCCESS: migraciones sobre PostgreSQL desechable, integración queue/render/PostgreSQL, supervisor, audio privado, inventario read-only de video y Docker runtime contract (sin ejecutar contenedores).
- No se observó RED aislado del commit test-only; la suite final incluyó y aprobó los contratos del hito. No se ejecutaron pruebas locales ni workflows manuales.

## Hito 217 — búsqueda global del historial de órdenes de aliados
- El endpoint GET /api/partner/overview?section=orders acepta q con máximo 100 caracteres; entradas mayores devuelven HTTP 400.
- La búsqueda encuentra órdenes por UUID completo o por coincidencia parcial, insensible a mayúsculas, del nombre del plan. Los comodines LIKE aportados por el usuario se escapan.
- Búsqueda, filtro de estado y aislamiento partner_id = user.id se aplican en servidor antes de ordenar y paginar. No se añade una consulta de búsqueda sin límite sobre todas las órdenes.
- La UI aplica una pausa breve al escribir, reinicia la página al cambiar la búsqueda, preserva q en load-more y mantiene la invalidación de respuestas obsoletas.
- Sin migraciones, tablas, roles, cambios RLS, dependencias, escrituras remotas, Storage, Render, despliegues ni workflows manuales. La búsqueda de identificador requiere el UUID completo; la búsqueda por plan admite coincidencia parcial.
- Progreso global estimado: 95%, manual y provisional; no se incrementa por este hito sin demostrar el cierre integral de v1.0.

## Cierre verificado — Hito 217
- Implementación funcional y contratos: `94c40a3b0a392a3146fdebbc2212b42479d3e75f`.
- CI automática: 7/7 workflows pull_request y 2/2 push SUCCESS. App suite 434/434; TypeScript estricto SUCCESS; ESLint 0 errores y 5 advertencias preexistentes; npm audit 0 vulnerabilidades.
- También finalizaron SUCCESS los workflows de migraciones PostgreSQL desechables, integración Render queue/supervisor/PostgreSQL, supervisor, audio privado, inventario read-only y contrato estático Docker (sin ejecutar contenedores).
- El primer ciclo de CI detectó un error de tipado por una rama de retorno `never[]` y, después de corregirlo, un contrato de estado desactualizado. Ambos quedaron corregidos; la ejecución final anterior valida el SHA funcional indicado. No se ejecutaron pruebas locales ni workflows manuales.
- Revisión final propia de API/UI/tests: aislamiento `partner_id = user.id`, búsqueda acotada, filtros antes de paginar, UUID completo para ID, búsqueda parcial por nombre de plan, debounce y control de respuestas obsoletas. No hubo revisor independiente disponible.
- HEAD documental final se registrará en el cierre de rama. `main` intacta `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue open/Draft/unmerged. Sin migraciones/escrituras remotas, Storage, Render, despliegues ni nuevos recursos/costos. Prompt de Mejoras Futuras intacto (SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Progreso global estimado: 95%, manual y provisional.

---

## RUTA RECTA DE CONSTRUCCIÓN Y CIERRE — PRIORIDAD MÁXIMA INMEMORI 1.0

**Orden permanente del usuario (2026-12-27):** mantener el enfoque en construir y terminar InMemori 1.0; dejar de repetir funcionalidades ya realizadas y evitar una sucesión de micro-hitos que no produzcan avances integrales visibles. La prioridad es llegar a una plataforma funcional y utilizable lo antes posible, con objetivo de trabajo intensivo hoy mismo. Este objetivo de urgencia no autoriza a declarar terminada una capacidad no verificada ni a saltar bloqueos de seguridad, infraestructura o autorizaciones.

### 1. Fuente de verdad y prevención de repeticiones
Antes de seleccionar trabajo:
1. Leer este Prompt Maestro, el Historial Maestro y el Prompt Maestro de Diseño UI/UX; consultar el Prompt de Mejoras Futuras únicamente para confirmar que una tarea no pertenece a su backlog, sin ejecutarlo ni modificarlo durante 1.0.
2. Revisar las últimas entradas del historial, los hitos cerrados y pendientes, los planes/especificaciones existentes y el código vigente de las rutas afectadas.
3. Contrastar el estado documental con GitHub: rama, HEAD, PR, archivos cambiados y CI. Los documentos orientan; el código y la evidencia actual determinan qué está realmente implementado.
4. Mantener una matriz breve de capacidades: **operativa verificada**, **implementada sin verificación**, **parcial**, **bloqueada por autorización/infraestructura** o **pendiente**. No reabrir una capacidad operativa verificada salvo regresión demostrada.
5. Antes de crear un hito, buscar el mismo objetivo por nombre, ruta, endpoint y comportamiento. Si ya existe, continuar desde su pendiente real o cerrarlo con evidencia; nunca volver a implementar ni volver a documentar como nuevo.

### 2. Método de construcción orientado a resultados
- Priorizar recorridos completos de extremo a extremo y bloques funcionales de alto impacto para Usuario y Administrador de la plataforma, en vez de pequeñas mejoras aisladas de filtros, etiquetas o estados.
- Ordenar el trabajo por bloqueadores reales: acceso y cuentas; creación/recuperación de historias; persistencia y medios; vista previa y publicación; órdenes/pagos; herramientas administrativas; operación y recuperación. Ajustar este orden según los documentos y el estado real del código, no asumir que un bloque sigue pendiente sin comprobarlo.
- Cada bloque debe entregar una capacidad que una persona pueda recorrer de principio a fin, con interfaz, API, persistencia, autorización, errores y pruebas coherentes. Si una dependencia impide completar el recorrido, implementar lo que sea seguro y registrar con precisión el bloqueo y quién/qué lo desbloquea.
- No crear hitos artificiales para contabilizar tareas menores. Agrupar cambios relacionados en entregas funcionales coherentes; dividir solo cuando exista una dependencia técnica, riesgo o revisión que lo justifique.
- No gastar ciclos en auditorías generales, revalidaciones repetidas ni documentación extensa que no desbloquee construcción. Hacer validaciones focalizadas y suficientes durante el trabajo; completar la verificación automatizada existente antes de declarar el resultado.
- No incrementar el porcentaje global por commits, documentos, tests estáticos aislados o mejoras de navegación. Recalcularlo solo con capacidades funcionales completas y evidencia objetiva, explicando brevemente qué cambió.

### 3. Uso obligatorio y deliberado de complementos
En cada bloque, seleccionar y utilizar los complementos instalados que aporten valor real; no afirmar que se usaron si no hay llamada y resultado verificables:
- **Superpowers:** aplicar brainstorming cuando se defina comportamiento nuevo; writing-plans/executing-plans para trabajo planificado; TDD para cambios funcionales; systematic-debugging ante fallos; verification-before-completion antes de declarar terminado. No repetir fases ya aprobadas si el diseño y plan existentes siguen vigentes.
- **Context7:** consultar documentación vigente antes de escribir o modificar código que use framework, librería, SDK, API o servicio externo. Resolver primero la librería y consultar la documentación pertinente; no hacer búsquedas genéricas sin relación con el cambio.
- **GitHub:** fuente operativa para inspeccionar archivos e historial, realizar cambios solo en la rama autorizada, revisar diffs, PR y CI automática. No iniciar, reintentar ni cancelar workflows manuales.
- **Figma:** usarlo cuando exista un rediseño de pantalla, flujo o sistema visual de alcance significativo y ayude a producir una mejora visible; no invocarlo para ajustes menores que respeten el sistema ya implementado.
- **Supabase y Render:** consultar en modo lectura cuando la tarea requiera conocer estado remoto. No realizar migraciones/escrituras remotas, cambios de Storage, configuración, recursos ni despliegues mientras sigan vigentes las restricciones del usuario.
- No sustituir el trabajo de construcción por enumerar complementos disponibles. Registrar qué herramienta se utilizó, para qué y qué resultado verificable produjo.

### 4. Restricciones no negociables
- Mantener coste cero y no crear servicios, proyectos, recursos, ramas pagas ni entornos nuevos.
- Mantener `main` intacta, PR #1 abierta en Draft y sin merge; no rebasear ni integrar ramas.
- No desplegar ni modificar Render/AutoDeploy.
- No ejecutar escrituras o migraciones en Supabase remoto ni escrituras/borrados en Storage.
- No ejecutar operaciones reales de pagos, proveedores, YouTube, workers ni acciones irreversibles.
- No ejecutar tests locales ni Docker local; usar exclusivamente CI automática ya existente, sin disparos manuales.
- Conservar únicamente los tipos de cuenta Usuario y Administrador de la plataforma. No introducir Superadministrador ni Partner como rol de autorización; aliados B2B son relaciones comerciales.
- El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones hasta que el usuario autorice iniciar una etapa posterior a 1.0.
- Si una restricción impide que la plataforma quede operativa hoy, identificarla como bloqueo explícito; nunca simular que está resuelta ni eludir la autorización.

### 5. Criterio de finalización real de InMemori 1.0
No declarar 1.0 terminada por cantidad de hitos o porcentaje. Exigir evidencia de:
1. Recorridos principales completos para Usuario y Administrador, según el alcance rector.
2. Interfaces conectadas a APIs y persistencia reales; sin mocks ni botones que aparenten acciones inexistentes.
3. Autenticación, titularidad, roles, privacidad, RLS y protección de datos coherentes en servidor y cliente.
4. Estados de carga, vacío, error, reintento y recuperación donde correspondan.
5. Medios, órdenes, pagos, publicación y procesos asíncronos con sus gates de seguridad y autorización reales.
6. CI automática relevante en verde y revisión de regresiones.
7. Estado de despliegue y operación comprobado. Si no se autoriza el despliegue, informar que el producto está construido/verificado en código pero no operativo en producción; no confundir ambos estados.

### 6. Ritmo de trabajo y comunicación
- Trabajar de forma continua sobre el bloque funcional de mayor prioridad y no detenerse a pedir aprobación para decisiones técnicas ya cubiertas por los documentos y restricciones.
- Preguntar al usuario solo ante una decisión de producto, consentimiento, costo, privacidad o autorización que no pueda inferirse de los documentos.
- Comunicar avances concretos: capacidad completada, rutas afectadas, evidencia CI, bloqueos restantes y siguiente entrega funcional. Evitar reportes repetitivos que solo enumeren commits.
- Al cerrar una entrega, actualizar append-only el Prompt Maestro V6, Historial Maestro y, cuando afecte la interfaz, el Prompt de Diseño UI/UX. No modificar el Prompt de Mejoras Futuras.
- Al final de cada etapa, incluir el botón de continuación únicamente en ChatGPT, con el siguiente bloque real y el porcentaje global estimado; nunca agregar ese botón a la plataforma.

**Meta de urgencia:** concentrar el trabajo disponible en cerrar la mayor cantidad posible de recorridos críticos de InMemori 1.0 hoy mismo. La fecha objetivo es una prioridad de ejecución, no una garantía artificial: la finalización depende de la evidencia funcional y de las autorizaciones de producción que continúen bloqueadas.


## Cierre verificado — Hito 218: búsqueda server-side en Mis órdenes (2026-12-27)
- GET `/api/dashboard/orders` admite búsqueda por UUID completo o coincidencia parcial del nombre del plan; valida y limita `q) a 100 caracteres, escapa comodines LIKE y conserva siempre el alcance del titular autenticado (`user_id = auth user.id`).
- La búsqueda por plan resuelve IDs desde el catálogo y aplica el filtro antes de ordenar y paginar. Se conserva el filtro de estado, página de 50, offset máximo 100000 y respuestas privadas `no-store` con `Vary: Cookie`.
- La UI mantiene query y estado al cargar más, reinicia resultados al cambiar criterios y descarta respuestas obsoletas; estados de carga/error/vacío permanecen visibles.
- CI final del SHA `24b45114d05f8bee6cd08806f6a636f105d4f1cc`: 7/7 workflows pull_request y 2/2 push SUCCESS. El job de aplicación/Wizard/comercial/biografía IA terminó con tests, TypeScript estricto y ESLint SUCCESS; los workflows de migraciones desechables, queue/render/PostgreSQL, supervisor, audio privado, inventario read-only y Docker runtime contract también SUCCESS.
- Un run intermedio falló por aserciones heredadas del Hito 215 que aún esperaban el nombre anterior de la variable de query. Se actualizaron solo esas aserciones al builder vigente y la CI final confirmó GREEN. No se ejecutaron pruebas locales ni workflows manuales. No se observó RED del test nuevo del Hito 218, por lo que no se afirma esa fase TDD.
- Revisión final realizada inline; no hubo revisor independiente disponible. Sin cambios de esquema/migraciones, Supabase/Storage remoto, Render, despliegues ni proveedores reales.
- `main` intacta `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras intacto. Progreso global permanece 95%, manual y provisional.


## Hito 219 — conciliación de excepciones B2B posteriores a liquidación (2026-12-27)
- Se incorpora un registro append-only de excepciones por evento de reembolso, reembolso parcial o contracargo que llega después de liquidar la comisión B2B. La migración 080 crea casos, ajustes y revisiones privados; captura el evento dentro de la transacción del journal y conserva snapshots de orden, aliado, liquidación y comisión original.
- La API privada `GET/POST /api/admin/commissions/exceptions` deriva el actor de `getAdminContext()`, pagina de a 50, valida filtros y cuerpos acotados y llama RPC server-only. Las RPC vuelven a comprobar grants admin activos operations/global, registran auditoría y serializan por orden el límite acumulado de ajustes.
- El panel administrativo de comisiones incorpora bandeja de casos pendientes/revisados, filtros, carga adicional, estados de carga/vacío/error/reintento y formulario para ajuste documentado o revisión sin ajuste.
- Política financiera explícita: un ajuste es solo un asiento interno de conciliación; no transfiere, recupera ni descuenta dinero, no modifica la liquidación histórica ni la comisión del pedido. Los importes parciales se ingresan manualmente desde evidencia externa; no se infieren del webhook.
- CI final del SHA funcional `e24e5c72fc36d40a9240e823ed0d6bf1057d15ea`: 7/7 workflows pull_request y 3/3 push SUCCESS; aplicación 440/440 PASS, TypeScript estricto y ESLint SUCCESS; integración PostgreSQL de cola/B2B, cadena de migraciones desechable, supervisor, audio privado, inventario de video y contrato Docker SUCCESS. La prueba PostgreSQL cubre captura idempotente, excepción antes de liquidación, decisiones, límites acumulados, concurrencia, autorización y append-only.
- CI detectó y permitió corregir: referencias SQL ambiguas en JOIN, firma de función de privilegios con tipo `bigint`, aserciones de inventario de 64 rutas y una expectativa de texto que no reflejaba la redacción UI. No se ejecutaron tests locales ni workflows manuales.
- No se aplicó la migración 080 en Supabase remoto; PostgreSQL fue desechable en CI. Sin escrituras Storage, Render, despliegues ni operaciones de pago/proveedor. `main` intacta `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras intacto.
- Self-review inline; no hubo revisor independiente disponible. Progreso global permanece en 95%, manual y provisional: el bloque está verificado en CI, pero no se ha desplegado ni probado contra servicios remotos reales.


## Cierre verificado — Hito 220: salud operativa individual de workers en Administración (2026-12-28)
- El Centro de Administración incorpora en Herramientas un panel de solo lectura para los cuatro workers supervisados: render, YouTube privado, tratamiento de eliminación de cuentas y limpieza de audio privado.
- Nuevo `GET /api/admin/runtime`: exige `getAdminContext()` antes de consultar loopback; fija runtime Node.js, valida el puerto configurado, usa timeout de 1,5 s y confirma la identidad `inmemori-worker-supervisor`. Proyecta una allowlist de estado, proceso vivo, edad de heartbeat, reinicios y estado funcional. No devuelve errores crudos, rutas, variables ni secretos; responde `private, no-store`.
- El panel actualiza manualmente y cada 30 segundos, protege contra respuestas obsoletas y muestra estado, heartbeat, proceso y reinicios. Los latches cerrados se presentan como función protegida/deshabilitada, no como worker caído. No ejecuta reinicios, no abre latches ni modifica servicios.
- La matriz de seguridad se actualizó de 64 a 65 rutas y las aserciones de inventario de notificaciones/soporte reflejan el nuevo endpoint.
- CI del SHA funcional `22ff0a94f631bd5f8f3c4532e80a3bf2575f2889`: 7/7 workflows pull_request y 2/2 push SUCCESS. Aplicación 442/442 PASS; TypeScript estricto y ESLint SUCCESS; Docker runtime contract, supervisor, render queue/PostgreSQL, cadena de migraciones desechable, audio privado e inventario read-only SUCCESS.
- CI detectó y permitió corregir el inventario de rutas (64→65) y dos aserciones históricas que conservaban el recuento anterior; la aserción del runtime Node se reubicó en el contrato del endpoint nuevo. La ejecución final confirma GREEN. No se ejecutaron pruebas locales ni workflows manuales.
- Sin escrituras Supabase/Storage, migraciones remotas, operaciones de cuenta, Render, deploys, pagos ni proveedores. `main` intacta `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras intacto.
- Self-review inline; no hubo revisor independiente disponible. Progreso global permanece 95%, manual y provisional: el panel de salud quedó integrado y verificado por CI, pero la plataforma aún no está desplegada ni validada contra los servicios remotos.

## Hito 221 — rediseño UI/UX implementado en portada y espacios internos (2026-12-28)
- Se traduce a código la dirección visual del archivo Figma «InMemori 1.0 — Rediseño de interfaz»: navegación pública horizontal en escritorio y navegación inferior móvil; hero editorial verde bosque con simulador QR; lenguaje life-first con accesos a Personas, Mascotas y Familias.
- El espacio de Usuario adopta navegación lateral oscura en escritorio, topbar simplificada, jerarquía editorial de bienvenida y cinco accesos móviles. Se preservan consultas owner-scoped y componentes reales de notificaciones, órdenes, creación, biblioteca, soporte, perfil, exportación y eliminación de cuenta.
- El Centro de Administración conserva el menú dinámico por permisos y los paneles operativos reales; su navegación adopta sidebar verde bosque y estados activos accesibles. No se simulan métricas ni se habilitan acciones que el backend no autoriza.
- Paleta visual: alabastro #FAF8F5, verde bosque #172B29, salvia #4A5D4E y bronce #B88655; se preservan focus-visible, responsive y prefers-reduced-motion.
- Pruebas de contrato UI añadidas en tests/dashboard-workspace.test.ts y tests/admin-console.test.ts. No se ejecutan tests locales ni workflows manuales; la validación queda a cargo de CI automática.
- Sin cambios de rutas/API/roles, migraciones, Supabase/Storage remoto, Render, AutoDeploy, despliegues, pagos ni proveedores. main debe seguir intacta; PR #1 Draft/open/unmerged.
- El mockup Figma contiene contenido demostrativo; ningún número o dato ficticio se traslada a la aplicación. Los paneles conservan datos reales del servidor y estados existentes.

### Verificación final Hito 221 — 2026-12-28
- SHA funcional verificado por CI: `b10b33064c83f03dcaf611a788aa21a9a8bc70b8`.
- GitHub Actions: 7/7 workflows `pull_request` SUCCESS y 2/2 workflows `push` SUCCESS. En `app-checks`: TypeScript estricto SUCCESS, 444/444 pruebas PASS y ESLint SUCCESS (0 errores, 5 advertencias preexistentes). Los workflows de workers, PostgreSQL/cola, migraciones desechables, audio privado, inventario read-only y contrato Docker también SUCCESS.
- CI detectó primero un error de sintaxis en las aserciones de rutas y después una expectativa visual histórica que todavía exigía el color de fondo anterior del sidebar de Administración. Ambas aserciones se corrigieron; la ejecución automática final del SHA funcional confirma GREEN. No se ejecutaron tests locales ni workflows manuales.
- main verificada intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 permanece abierta, Draft y sin merge; head `b10b33064c83f03dcaf611a788aa21a9a8bc70b8`.
- No hubo despliegues, cambios Render/AutoDeploy, escrituras Supabase/Storage, migraciones remotas, pagos ni operaciones con proveedores. La validación corresponde al código y CI; no equivale a una prueba visual en producción.
- La implementación UI queda integrada en la rama. La disponibilidad productiva y los recorridos que dependen de latches/servicios remotos siguen sujetos a sus autorizaciones y validación de lanzamiento.


## HITO 222 — exactitud del resumen de órdenes del Usuario (2026-12-28)
- El dashboard mantiene la consulta paginada de hasta 50 órdenes, pero ahora solicita también el conteo exacto owner-scoped (`count: exact`, `user_id = auth.getUser().id`).
- El indicador «Mis órdenes» presenta el total exacto; si el backend no devuelve count, usa un fallback honesto con `+` cuando hay más páginas. El texto secundario aclara que los pagos verificados se cuentan entre las primeras órdenes cargadas.
- No cambia el acceso, el pago, la paginación, el catálogo ni la persistencia. Contrato en `tests/dashboard-workspace.test.ts`; spec/plan Hito 222 en `docs/superpowers/`.

### Cierre verificado — Hito 222
- Commit funcional final: `bacaea007b31e951ec0d239c6219a520f21289db`; corrección del contrato histórico que aún esperaba el contador anterior incluida.
- CI automática en ese SHA: **7/7 workflows pull_request SUCCESS y 2/2 push SUCCESS**. `app-checks`: **445/445 pruebas PASS**, TypeScript estricto SUCCESS y ESLint SUCCESS (0 errores, 5 warnings preexistentes). Workflows de migraciones desechables, cola/Render/PostgreSQL, supervisor, audio privado, inventario read-only y contrato Docker sin ejecución de contenedores SUCCESS.
- El commit test-only no tuvo una ejecución CI observable; no se afirma RED. El primer ciclo funcional detectó una aserción histórica desactualizada; se actualizó al nuevo contrato sin relajar el control de error, y la CI final pasó.
- HEAD documental de cierre se registra en el Historial. `main` intacta; PR #1 continúa abierta, Draft y sin merge. Sin tests locales, workflows manuales, deploy, cambios Render/AutoDeploy, escrituras Supabase/Storage, migraciones remotas, pagos/proveedores ni costos.
- Figma se intentó mediante sesión de trabajo, pero el servidor MCP rechazó la lectura por límite de llamadas del plan Starter. No se modificó el archivo Figma ni se afirma validación visual. Context7 no era necesario: el cambio usa la consulta Supabase ya establecida en el código y no introduce APIs/librerías.
- Progreso global estimado: **96%**, manual y provisional; el ajuste mejora la exactitud del resumen, pero no resuelve bloqueos de lanzamiento ni valida los servicios desplegados.


## Directiva permanente — trabajar exclusivamente en los espacios reales de InMemori (2026-12-28)

Esta directiva es obligatoria y prevalece sobre cualquier sugerencia de crear demostraciones, prototipos paralelos, copias o entornos sustitutos:

1. **Un único producto y una única fuente de verdad.** El objetivo es terminar la plataforma InMemori existente en el repositorio real `mariotonygomez81-debug/InMemori`. No crear una segunda aplicación, demo, maqueta navegable, clon, fork, repositorio, rama de producto ni versión alternativa para mostrar avances.
2. **GitHub — espacio real de código.** Trabajar sobre la rama de trabajo acordada `chore/reproducible-npm-lock`, desde su HEAD real y actual, consultando primero los documentos rectores. Mantener `main` intacta y PR #1 abierta en Draft, sin merge, salvo autorización expresa posterior. Los cambios de producto deben integrarse en el código existente; no sustituirlos por capturas, simulaciones ni documentos que aparenten funcionalidad.
3. **Diseño — archivo real existente.** El espacio de diseño de referencia es el archivo existente **«InMemori 1.0 — Rediseño de interfaz»** en Figma. Editar/revisar ese archivo real cuando las herramientas y permisos lo permitan. No crear archivos Figma alternativos, duplicados o de demostración para eludir límites de acceso. Si Figma impide operar (por ejemplo, límites del plan o de llamadas MCP), informar el bloqueo con claridad; no afirmar que se editó ni validó visualmente. Penpot u otra herramienta solo podrá sustituir formalmente a Figma si el usuario decide expresamente migrar el espacio real; no crear allí una copia paralela por iniciativa propia.
4. **Render — servicio real existente.** El servicio es el ya configurado como **InMemori**, con ID `srv-dcia3jec6qcc73b60s00` y URL `https://inmemori.onrender.com`. No crear otro servicio ni otro entorno. Mantener el plan gratuito, AutoDeploy apagado y sin despliegues ni cambios de configuración mientras no exista autorización explícita. No confundir la rama de trabajo con la versión publicada: indicar siempre qué SHA/código se inspeccionó y qué commit está realmente desplegado, si se puede verificar.
5. **Supabase — proyecto real existente.** El proyecto de referencia es el ya existente (ref `sxarcjyqrvxbpudgahat`). No crear proyectos/bases alternativos. Se mantiene prohibida toda escritura remota, migración aplicada, modificación de Storage o cambio de configuración sin autorización expresa. Las inspecciones de solo lectura deben limitarse a lo necesario.
6. **Mostrar el producto real, no una representación sustitutiva.** Cuando el usuario pida ver qué se construyó, mostrar la interfaz real correspondiente al código existente o dirigir a la URL del servicio real, aclarando si esa URL no contiene los cambios de la rama de trabajo. No generar una maqueta, preview independiente, sitio temporal ni prototipo paralelo como sustituto. Si no existe una vista desplegada que refleje el HEAD de trabajo, decirlo directamente y explicar qué impide verla; no insinuar que el código no desplegado ya está disponible públicamente.
7. **No inventar integración entre herramientas.** Usar conectores reales disponibles para modificar los espacios existentes. Si una integración no está conectada o no permite la operación, declararlo. No presentar enlaces, capturas, prototipos o resultados ficticios como si procedieran del archivo real.
8. **Restricciones de operación vigentes.** Costo cero; no crear recursos, servicios, repositorios, ramas pagas ni staging; no modificar `main`, no mergear PR #1, no desplegar, no cambiar Render/AutoDeploy, no escribir/migrar Supabase remoto ni ejecutar operaciones irreversibles de pagos/proveedores/workers. No iniciar, reintentar ni cancelar workflows manuales; consultar solo CI automática existente. No realizar tests locales ni Docker local. Estas prohibiciones solo cambian mediante autorización explícita y específica del usuario.
9. **Transparencia de estado.** En cada entrega distinguir: (a) código presente en la rama de trabajo; (b) diseño presente en el archivo real de Figma; (c) funcionalidad respaldada por servicios reales; y (d) funcionalidad efectivamente desplegada y accesible al público. No declarar una pantalla, integración o flujo como operativo solo porque exista código.
10. **Continuidad y documentación.** Esta directiva forma parte del Prompt Maestro y debe releerse antes de cada bloque de construcción. Los historiales se actualizan append-only al cerrar hitos. No crear una segunda fuente rectora ni mover el proyecto a otro espacio por conveniencia técnica.

**Principio rector:** no construir otra InMemori para enseñársela al usuario; terminar y mostrar la InMemori que ya existe, trabajando en sus espacios reales y respetando los límites de autorización.
## Autorización expresa para el cierre operativo de InMemori 1.0 (2026-12-28)

El usuario autorizó expresamente realizar las acciones necesarias para entregar InMemori 1.0 completa y funcional, incluyendo sus complementos e integraciones, migraciones remotas del proyecto Supabase existente y configuración/despliegue del servicio Render existente. Esta autorización levanta las prohibiciones previas para esas acciones concretas dentro de los recursos reales ya existentes.

Límites que se mantienen:
- Trabajar en el repositorio 'mariotonygomez81-debug/InMemori', rama 'chore/reproducible-npm-lock'.
- Mantener 'main' intacta y PR #1 abierta en Draft, sin merge, según la propuesta aceptada por el usuario.
- No crear proyectos, servicios, repositorios, entornos alternativos ni recursos pagos; conservar Render Free y AutoDeploy apagado.
- No ejecutar cobros reales, liquidaciones, reembolsos ni operaciones irreversibles sobre terceros sin confirmación específica de la transacción.
- Nunca pedir ni publicar claves privadas en el chat. Las credenciales deben introducirse directamente en el panel privado del proveedor.
- Si una herramienta no permite una operación autorizada, informar el bloqueo y no simular que se ejecutó.

## HITO 223 — esquema remoto y optimización RLS (2026-12-28)

- Se aplicaron en el proyecto Supabase real 'sxarcjyqrvxbpudgahat' las migraciones pendientes '043' y '059' a '081', en secuencia compatible con las migraciones ya presentes. El historial remoto registra **84 migraciones** y el proyecto permanece 'ACTIVE_HEALTHY'.
- La migración '081_optimize_rls_policy_initplans' optimiza 15 políticas owner-scoped con '(select auth.uid())' y elimina dos políticas permisivas duplicadas cuyo efecto ya estaba cubierto por otra política más amplia. No se amplió ni redujo el acceso efectivo.
- Tras aplicar 081, el linter dejó de informar los avisos de rendimiento 'auth_rls_initplan' y 'multiple_permissive_policies'. Permanecen siete avisos sobre funciones 'SECURITY DEFINER' ejecutables por 'authenticated'; se revisaron sus definiciones y contienen controles de identidad/propiedad o consultas limitadas al grant del usuario. No revocar permisos de estas funciones sin cambiar y probar antes los flujos que las utilizan.
- Se verificaron las seis Storage buckets previstas, sus niveles público/privado y los contratos principales de tablas, columnas, RPC y RLS.
- CI automática final del HEAD de código '84d6f9f854f4500b45b10ccc3f2f8edd9de3d0ef': **7/7 workflows pull_request SUCCESS y 3/3 push SUCCESS**. La primera ejecución del nuevo contrato detectó una expectativa incorrecta (16 en lugar de 15 políticas tras quitar duplicados); se corrigió la aserción y la ejecución final pasó. No se ejecutaron tests locales ni workflows manuales.
- Render: se configuraron en el servicio existente los valores públicos de Supabase y URL de la aplicación, el correo administrador designado, secretos aleatorios de limpieza/cron y valores no sensibles de los workers. No se disparó un deploy.
- Bloqueos de activación: el servicio 'srv-dcia3jec6qcc73b60s00' sigue enlazado a 'main', AutoDeploy apagado y plan Free. El conector Render disponible permite consultar servicio y actualizar variables, pero no cambiar la rama fuente del servicio. Se debe cambiar manualmente en Render a 'chore/reproducible-npm-lock', conservando AutoDeploy apagado, y después podrá dispararse el deploy manual autorizado.
- Aún faltan credenciales privadas para 'SUPABASE_SERVICE_ROLE_KEY', 'MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET', 'YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET' y 'YOUTUBE_REFRESH_TOKEN'. 'GEMINI_API_KEY' y las credenciales/endpoint de Hugging Face habilitan capacidades de IA adicionales. Introducirlas solo en el panel privado de Render, nunca en el chat.
- La tabla 'auth.users' continúa vacía; por tanto aún no existe una cuenta administradora efectiva. El trigger 'handle_new_user' y el grant global designado ya están preparados: al registrarse con el correo administrador configurado, se asignarán 'role=admin' y el grant global.
- El archivo Figma real no se modificó: el acceso MCP sigue limitado por el plan Starter. No se creó archivo alternativo ni se declara validación visual.
- 'main' permanece en 'c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc'; PR #1 continúa abierta, Draft y sin merge. No hay evidencia de un deploy live que contenga el HEAD de trabajo.
- Progreso global estimado: **96%**, manual y provisional. No aumentarlo hasta que Render ejecute el HEAD correcto, el health check quede healthy, las credenciales requeridas estén configuradas y se verifiquen los recorridos reales.


## Corrección de directrices y estado operativo — Hito 224 (2026-12-28)

Esta sección prevalece sobre cualquier instrucción histórica contradictoria en este documento: el usuario nunca ordenó preservar `main` intacta ni mantener PR #1 sin fusionar. La instrucción vigente es trabajar sobre los espacios originales y principales. El desarrollo continúa en el repositorio principal `mariotonygomez81-debug/InMemori`, rama `main`, y en los recursos existentes de Supabase y Render. No crear entornos paralelos.

- PR #1 fue fusionada correctamente el 2026-12-28. Commit de integración en `main`: `67028107add765266f59ecc1415bbad1117e16ef`. PR ya no es Draft ni está pendiente de merge.
- CI automática del commit integrado: los tres workflows de `push` reportados por GitHub finalizaron SUCCESS: checks de vista previa/comercial/portal de aliados, tests del supervisor y contrato Docker runtime estático.
- Render principal `srv-dcia3jec6qcc73b60s00` sigue en plan Free, rama `main`, AutoDeploy OFF y health check configurado en `/api/health`.
- Se inició deploy manual autorizado sin limpiar caché: `dep-dcote4cipgvc738os1jg`, apuntando exactamente al commit `67028107add765266f59ecc1415bbad1117e16ef`.
- El build Docker completó compilación Next.js, lint/type check con advertencias no bloqueantes, generación de 13 páginas estáticas e instalación de dependencias Python del runtime. Último estado observable: `build_in_progress`, en exportación de imagen/caché. No se recibió evento `build_ended` ni `deploy_ended`; no afirmar deploy live ni health check healthy hasta nueva verificación.
- El listado de variables directas de Render no muestra las seis credenciales privadas requeridas. El usuario confirmó previamente que están configuradas directamente o mediante un grupo de entorno vinculado. El conector consultado solo expone variables directas y no permite inspeccionar grupos vinculados ni revelar secretos; por tanto, registrar la confirmación del usuario, sin afirmar verificación independiente del grupo.
- No se modificó AutoDeploy, plan, recursos ni configuración de servicio durante este paso. No se ejecutaron operaciones financieras reales.
- Hito 224 permanece abierto hasta confirmar build/deploy terminado, estado del servicio, respuesta de `/api/health`, logs de arranque y health checks. Luego completar el cierre documental append-only.


## Evidencia posterior de arranque — Hito 224 bloqueado por entorno (2026-12-28)

- Render informa `build_ended` con `buildStatus=succeeded`; la imagen se construyó y el proceso Next.js llegó a `Ready in 9.8s`.
- El supervisor inicia, pero los procesos `render` y `youtube` fallan repetidamente con `RuntimeError: Missing required environment variable`: `SUPABASE_SERVICE_ROLE_KEY` y `YOUTUBE_CLIENT_ID`, respectivamente. El supervisor reintenta ambos procesos.
- El endpoint interno del supervisor `GET /healthz` pasó inicialmente a 200 mientras los workers arrancaban, y luego respondió 503 al detectar los workers caídos. La ruta pública `/api/health` incorpora `workerHealthy` como condición obligatoria y responde HTTP 503 cuando el supervisor está degradado. No hay evidencia de health check público healthy.
- El deploy `dep-dcote4cipgvc738os1jg` permanece en `update_in_progress`; no se recibió `server_available` ni `deploy_ended`. No declarar lanzamiento exitoso.
- El listado directo de variables Render sigue sin incluir las seis credenciales privadas requeridas. Aunque el usuario indicó que se encontraban en un grupo vinculado o directamente, el runtime demuestra que al menos dos no llegan al proceso. El conector no expone lectura/gestión de grupos vinculados. Debe corregirse la vinculación del grupo o cargar las claves directamente desde el panel privado de Render: `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`. No solicitar ni publicar valores secretos en ChatGPT.
- Próximo paso: corregir variables en el servicio Render existente, revalidar solo nombres de claves (nunca valores), reiniciar/desplegar manualmente el mismo commit cuando la configuración esté correcta y comprobar que todos los workers requeridos se mantengan vivos, `/api/health` devuelva HTTP 200 y Render marque el deploy como live. AutoDeploy permanece OFF.
- Hito 224 sigue abierto. No elevar el progreso global ni declarar InMemori 1.0 terminada.


## Corrección de disponibilidad Supabase — Hito 225 (2026-12-28)
La ruta /api/health debe verificar Supabase mediante /auth/v1/health cuando usa NEXT_PUBLIC_SUPABASE_ANON_KEY. No consultar el índice OpenAPI /rest/v1/ con una clave pública: Supabase reserva ese recurso para claves secret/service-role y puede responder 401 aunque el servicio esté disponible. Mantener timeout, apikey, no-store y fallo cerrado; no sustituirlo por una comprobación superficial que oculte caídas reales. El contrato automatizado cubre URL, clave pública, respuestas no exitosas y fallos de red.


### Cierre Hito 225 — evidencia de producción (2026-12-28)
La corrección de /api/health quedó integrada en main y validada por CI automática (TypeScript, pruebas de aplicación y ESLint; contrato Docker estático). El servicio Render principal srv-dcia3jec6qcc73b60s00 completó el deploy manual dep-dcpblrss728c73bmg730 en estado live con el health check aceptado. AutoDeploy permanece OFF. La salud del supervisor se observó en HTTP 200. Una respuesta HTTP 400 de la RPC claim_paid_photo_storage_cleanup queda registrada como pendiente independiente; no se debe confundir health healthy con todos los flujos de workers funcionales ni con una validación E2E de pagos/YouTube.


## Hito 226 — RPC de limpieza de fotografías pagas

La RPC `public.claim_paid_photo_storage_cleanup(integer)` tiene una variable de salida `media_id` por su contrato `RETURNS TABLE`. No usar `ON CONFLICT (media_id)` dentro de su cuerpo PL/pgSQL: PostgreSQL puede resolverlo como referencia ambigua (SQLSTATE 42702). Usar el nombre explícito de la restricción única `paid_photo_storage_cleanup_media_id_key` con `ON CONFLICT ON CONSTRAINT`. Mantener intactos SECURITY DEFINER, `search_path=public`, control `service_role`, límite 1–500, SKIP LOCKED, lease y token de fencing. El arreglo se entrega mediante migración incremental 082 y debe validarse en CI antes de aplicarse al proyecto Supabase principal.


### Cierre técnico Hito 226 — evidencia (2026-12-29)
La migración 082 se aplicó al Supabase principal y quedó registrada como `20261228195008`. La CI dedicada PostgreSQL 17 aplicó 027+082 y ejecutó la RPC bajo el rol de servicio dentro de una transacción revertida; pasó junto con el contrato del worker. La base real verificó la definición corregida, grants exclusivos para `service_role` y ejecución con límite 1, que devolvió cero filas elegibles sin persistir cambios por el ROLLBACK. Render sigue LIVE y AutoDeploy OFF; no se necesita redeploy por tratarse de un cambio exclusivamente SQL. Registrar el próximo ciclo natural (intervalo 900 s) para observar la respuesta HTTP del worker después de la corrección.


## Hito 227 — verificación de la RPC de limpieza de fotografías pagas (2026-12-28)
La primera ejecución natural del worker después de aplicar la migración 082 respondió HTTP 200 OK a `claim_paid_photo_storage_cleanup` (19:57:31 UTC), con cero filas elegibles y sin cambios en Storage. El último HTTP 400 observado fue anterior (19:42:30 UTC). El supervisor y las RPC vecinas observadas respondieron HTTP 200. El contenedor recibió SIGTERM y apagó ordenadamente a las 20:00:16 UTC; el deploy registrado continúa live, pero no se afirma un ciclo posterior. Mantener la corrección SQL y grants exclusivos de service_role. No hace falta redeploy por esta migración. Continuar la construcción de 1.0 sobre main y recursos existentes; progreso global permanece 96% provisional.


## Hito 228 — producción sincronizada; bootstrap inicial pendiente
La producción estaba atrasada respecto de `main` porque Render tiene AutoDeploy OFF. Se desplegó manualmente el HEAD `0f1e5ca66d6b6633a1bdf1ede20a8747c71a93c7` en el servicio principal existente. Deploy `dep-dcpchqqvcj2c73b5t5og` quedó `live`; build Next.js correcto, supervisor y cuatro procesos worker iniciados. El ciclo `claim_paid_photo_storage_cleanup` respondió HTTP 200 (20:41:30 UTC), sin filas pendientes. Logs de error revisados sin coincidencias de HTTP 400, Traceback o variables requeridas ausentes. Supabase permanece ACTIVE_HEALTHY y migraciones hasta 082.

Consulta agregada de Supabase: cero filas en auth.users, profiles, grants administrativos activos, memorials y orders; hay tres planes. El trigger `handle_new_user` y la migración de grant global están preparados para el correo designado y validados por CI, pero no hay aún cuenta administradora real. No crear credenciales ni suplantar el registro del titular: el próximo bloqueo P0 es que el titular se registre con el correo designado, y después verificar perfil, grant global y acceso /admin. No afirmar recorridos autenticados E2E ni elevar progreso: **96% provisional**.
 

## Cierre Hito 229 y continuidad — 2026-12-28

- Se verificó el HEAD de `main` `e8a19fde324ea7b6e5248d2254663683a1b63549` y la CI automática push #2161: SUCCESS (workflow de vista previa/comercial/portal B2B). La suite del commit incluía TypeScript estricto, pruebas de aplicación y ESLint.
- Ajustes incrementales de experiencia: navegación móvil del Administrador más compacta, resumen de métricas en dos columnas y métricas secundarias agrupadas; espacio Usuario con dock móvil de cinco accesos, safe-area y sin navegación horizontal duplicada; foco visible y estados disabled accesibles.
- Render principal `srv-dcia3jec6qcc73b60s00`: deploy manual `dep-dcpcuq7lot8c73d3m5v0`, commit `e8a19fde324ea7b6e5248d2254663683a1b63549`, build y deploy SUCCESS, estado `live`. El servicio conserva `/api/health` como health-check path y Render aceptó el despliegue como saludable. No se obtuvo una respuesta HTTP independiente del endpoint ni métricas de solicitud en la ventana consultada; la evidencia disponible es el estado LIVE y el evento `deploy_ended/succeeded`.
- Se mantiene el alcance honesto: Hito 229 fue una mejora incremental, no un rediseño integral ni una validación visual autenticada en producción. Figma permanece View-only; no se modificó el archivo.
- No se cambiaron roles, permisos, pagos, datos, migraciones ni configuración de Supabase. Render permanece Free, una instancia y AutoDeploy OFF.
- El Hito 229 queda cerrado con esta evidencia. El desarrollo continúa sobre `main` y recursos reales existentes.

### Hito 230 — acceso administrativo móvil
- Objetivo funcional: asegurar que una cuenta con grant administrativo vigente pueda encontrar el acceso al Centro de Administración también en pantallas móviles, sin añadir roles, modificar grants ni alterar el dock principal de cinco accesos.
- Implementación inicial en `src/app/dashboard/page.tsx`: el acceso «Administración» se muestra en todos los tamaños de pantalla cuando `get_current_admin_access` devuelve un grant efectivo. Estilo, foco y tamaño táctil adaptados al header móvil.
- Prueba de regresión añadida en `tests/dashboard-workspace.test.ts`. Pendiente CI automática; no declarar el Hito 230 cerrado hasta que la ejecución finalice correctamente.


## HITO 230 — acceso móvil al Centro de Administración (28-12-2026)
- El enlace «Administración» del dashboard del titular se muestra también en viewport móvil; conserva altura táctil mínima, etiqueta accesible y foco visible.
- La visibilidad continúa condicionada a la respuesta de la RPC vigente `get_current_admin_access`. La ruta administrativa mantiene su propia comprobación server-side. No se crean roles ni grants y no se modifica el dock principal de cinco accesos.
- CI automática push #2162 (commit funcional `35da7a198cb33e96c1e66c6dc71c3f6339c9730e`) y push #2163 (regresión `ca67042e65fee51b393fd29b020499f7a2cc837f`) finalizaron SUCCESS.
- Render deploy `dep-dcpd1anb9u1s73are1c0` completó build y deploy con estado LIVE/succeeded sobre HEAD documental `2f3a9502e2905dd3f1b0fe8870fa49febbcb8d91`; `main` apunta al mismo SHA. Health check configurado: `/api/health`. No se afirma inspección visual E2E autenticada.
- Se conserva AutoDeploy OFF, plan Free, una instancia y servicio original.
- Hito 230 cerrado como implementado, cubierto por CI y desplegado. La validación visual autenticada en móvil queda como comprobación complementaria, no como prueba ya realizada.


## Hito 231 — claridad de vista previa privada y herramientas del plan (2026-12-28)
- Se aclaró en el estado de orden no pagada que el titular puede crear una vista previa privada sin pagar; el asistente completo correspondiente al plan se habilita al verificar el pago.
- El dashboard refuerza la misma distinción: vista previa privada gratuita frente a herramientas completas del plan habilitadas tras confirmar el pago. No se alteraron reglas de pago, estados comerciales ni permisos.
- Archivos: `src/components/dashboard/OrderStatusItem.tsx`, `src/app/dashboard/page.tsx`; regresiones en `tests/dashboard-workspace.test.ts`.
- Commits de implementación y cobertura: `abe3f342451bdc31e9a21f2f034a6ebeb605f2dc`, `c753b0ba7a2e9d4bd580d1694d27196c6e7d7dc0`, `0db5e3bba0dee7da8c884ec2d0900a441b9fab0e`, `9a82dedef523e7872a90ab391e3e497b6733dc22`.
- CI automática #2164, #2165 y #2166: SUCCESS. Render deploy `dep-dcpdb2lckfvc73bds4kg` sobre `9a82dedef523e7872a90ab391e3e497b6733dc22`: build y deploy succeeded; estado final `live`. Servicio principal `srv-dcia3jec6qcc73b60s00`, URL `https://inmemori.onrender.com`, health-check path configurado `/api/health`; no se afirma una petición HTTP independiente al endpoint.
- Render continúa en plan Free, una instancia y AutoDeploy OFF. No se inició un segundo deploy. No se ejecutaron tests locales ni workflows manuales. No se hicieron escrituras Supabase/Storage ni cambios de configuración.
- El Hito 231 queda cerrado como ajuste incremental de claridad de experiencia, cubierto por CI y desplegado. No equivale a una validación E2E autenticada ni a rediseño integral. Progreso global permanece en **96% provisional**.


## Hito 232 — verificación operativa del keepalive Render (2026-12-29)
- Run GitHub Actions `52421730739`, workflow Render keepalive, HEAD `8ca122d30a11b4c7dcc1641585347c7e22f393ae`: `completed/success`; job `162160505604`: `completed/success`. Los tres steps finalizaron SUCCESS.
- Logs finales recuperados: ocho peticiones reales a `https://inmemori.onrender.com/api/health`, todas HTTP 200. El fallo previo 404 al recuperar logs no representó un fallo del workflow.
- Render `srv-dcia3jec6qcc73b60s00` continúa activo, no suspendido, rama `main`, health-check `/api/health`, AutoDeploy OFF. Logs internos posteriores muestran `/healthz` y RPCs de workers con HTTP 200. Métricas consultadas: memoria aproximada 260–274 MB de 512 MB y CPU baja; series HTTP/instancias vacías, no usadas como evidencia.
- No se inició/canceló/reintentó workflow manualmente, no hubo deploy/restart/rollback ni cambios de configuración. Hito 232 cerrado como verificación de disponibilidad operativa, no como E2E autenticado ni aceptación completa de 1.0. Progreso global permanece **96% provisional**.


## Hito 233 — endurecimiento del arranque web y diagnóstico Render (2026-12-29)
- Se investigó el deploy fallido dep-dcpdic3tqb8s73agvqg0 comparando instancias 6zrw9 (saludable) y wtwgz (fallida). La instancia fallida recibió SIGTERM unos segundos después de npm run start, sin logs Next.js de bind/Starting/Ready ni excepción. No se identificó quién envió SIGTERM; no atribuirlo a workers. La causa raíz queda no demostrada.
- start.sh inicia Next.js primero, espera HTTP 200 de /api/health con timeout configurable (45 s por defecto) y solo entonces inicia workers; agrega diagnóstico de timeout/exit temprano y supervisión/apagado graceful. Corrección defensiva, aún no validada mediante deploy.
- Se añadió tests/runtime-startup-contract.test.ts con cuatro contratos y se incorporó a test:preview. Se corrigió la aserción de rutas que impedía compilar TypeScript.
- HEAD a7d1ef1cc9a5e9fd5ef377db945130aa1bf5dbf5, CI push #2181/run 52426097247, job 162173871218: SUCCESS. TypeScript strict, test:preview y ESLint: SUCCESS.
- Render principal verificado activo/no suspendido, AutoDeploy OFF (autoDeploy=no, trigger=off). No deploy/restart/rollback; Supabase y Storage sin cambios. Workflow Render keepalive separado 52426097225 estaba pendiente y no se usó como evidencia de CI de aplicación.
- Hito 233 cerrado como diagnóstico + corrección preparada + pruebas CI aprobadas. Producción no probada con esta corrección; causa raíz no confirmada. Progreso global permanece 96% provisional.
- Cierre detallado: docs/INMEMORI_HITO_233_CIERRE.md.


## DIRECTRIZ PERMANENTE — USO ACTIVO DE COMPLEMENTOS E INTEGRACIONES PARA ACELERAR INMEMORI 1.0 (28-12-2026)

### Objetivo
Aprovechar de forma proactiva y coordinada los complementos, conectores, herramientas y servicios ya disponibles en ChatGPT y en el ecosistema de InMemori para acelerar la construcción, integración, validación y terminación de InMemori 1.0. No limitar el trabajo a editar código cuando una integración disponible pueda ejecutar o verificar directamente una tarea.

### Reglas obligatorias de selección y uso
1. Antes de cada etapa, identificar qué tareas pueden resolverse mejor mediante herramientas o complementos disponibles: repositorio/código, base de datos, hosting, diseño, pruebas, archivos, documentación, medios o integraciones externas.
2. Consultar las capacidades y esquemas reales de las herramientas disponibles antes de utilizarlas. No inventar complementos, nombres de acciones, parámetros, disponibilidad, permisos ni resultados.
3. Utilizar directamente los complementos ya conectados cuando sean pertinentes y estén autorizados. Si un complemento útil no está conectado, explicar brevemente su utilidad y solicitar/esperar la conexión o autorización explícita; nunca afirmar que se instaló o conectó por cuenta del usuario.
4. Priorizar herramientas que permitan completar una tarea de extremo a extremo y verificar su resultado, evitando pasos manuales repetidos, consultas redundantes y trabajo duplicado.
5. Usar herramientas en paralelo solo cuando las operaciones sean independientes y seguras. Las escrituras sobre el mismo recurso, archivo, rama, tabla o configuración deben realizarse secuencialmente y con comprobación de versión/estado para evitar conflictos.
6. No confundir disponibilidad de una integración con autorización para ejecutar una acción. Respetar permisos, consentimiento, seguridad, privacidad, costes y restricciones operativas vigentes.
7. Para cada uso relevante, registrar en el informe de etapa: complemento/integración utilizado, objetivo, acción efectuada, resultado comprobado y cualquier bloqueo. Si no se utilizó ninguno, indicar por qué no era necesario o por qué no estaba disponible.
8. No introducir nuevas dependencias, proveedores, planes de pago, recursos paralelos ni costes sin necesidad demostrada y autorización correspondiente. Preferir los recursos principales existentes y reutilizar las integraciones ya configuradas.
9. Los complementos aceleran la ejecución, pero no sustituyen la revisión del código, las pruebas, la validación de permisos, las comprobaciones reales de funcionamiento ni la evidencia visual cuando corresponda.
10. No declarar completada una integración por haber escrito su código o por haber recibido una respuesta parcial. Confirmar el estado final en el sistema correspondiente y diferenciar claramente entre preparado, conectado, ejecutado y verificado.

### Integraciones prioritarias del proyecto
- **GitHub:** repositorio principal InMemori, rama de trabajo vigente, lectura de los documentos maestros, cambios de código/documentación, commits, pull requests cuando proceda, CI automática, inspección de logs y evidencias. Comprobar HEAD y estado real antes y después de cambios.
- **Supabase:** PostgreSQL, Auth, RLS, Storage, Realtime, migraciones, funciones/RPC y datos operativos. Utilizar el conector disponible para inspección y operaciones autorizadas; validar esquema, permisos y resultados. No exponer secretos ni datos personales. Las migraciones y escrituras remotas deben seguir la autorización y el procedimiento operativo vigente.
- **Render:** servicio principal existente, deploys, estado, logs, métricas, variables por nombre (nunca revelar valores secretos), health checks y workers. Utilizar su integración para diagnosticar y verificar el servicio. No cambiar AutoDeploy, desplegar, reiniciar ni alterar configuración fuera de la autorización específica de la etapa.
- **Figma:** aprovecharlo para consultar diseños, especificaciones, componentes y referencias visuales, y para transferir/implementar diseños cuando los permisos y herramientas disponibles lo permitan. No afirmar que un diseño fue editado o validado si el acceso es solo de lectura o la operación no se completó.
- **Complementos de desarrollo, pruebas y medios:** descubrir y utilizar las herramientas disponibles que sean adecuadas para código, documentación, automatización, generación/edición de recursos visuales, vídeo, audio, modelos 3D y pruebas. Seleccionar el proveedor/modelo por capacidad, calidad, coste, derechos de uso y compatibilidad; no agregar integraciones que no aporten valor concreto a la versión 1.0.
- **Servicios externos de producto:** integrar Mercado Pago, YouTube y otros proveedores ya previstos en el blueprint mediante sus APIs/conectores oficiales, manteniendo OAuth, secretos, idempotencia, cuotas, consentimiento, privacidad y reconciliación. Nunca realizar transacciones, publicaciones o cambios de privacidad reales sin autorización explícita.

### Secuencia de trabajo acelerada
Para cada funcionalidad pendiente:
1. Identificar el resultado funcional requerido y el sistema responsable.
2. Comprobar si ya existe código, integración o herramienta reutilizable.
3. Seleccionar el complemento más directo y consultar su esquema/capacidades reales.
4. Ejecutar el trabajo en el recurso principal existente, con cambios acotados y seguros.
5. Verificar el resultado mediante la fuente autoritativa: CI/GitHub para código; Supabase para esquema/datos; Render para runtime/deploy; proveedor correspondiente para integraciones externas; navegador/dispositivo real para validación visual.
6. Resolver fallos observados y volver a verificar; no sustituir evidencia por suposiciones.
7. Registrar el uso de complementos, resultado y estado de la funcionalidad en el informe y en el Historial Maestro cuando corresponda.

### Seguimiento de avance
- La última referencia documental disponible conserva el **96% de progreso global provisional** de InMemori 1.0 (Hitos 231–233). Mantener ese valor como referencia de continuidad hasta que una evaluación integral, basada en el estado actual de los módulos y sus evidencias, justifique actualizarlo.
- No rebajar ni elevar el porcentaje por intuición, número de commits, cantidad de hitos o uso de complementos.
- Informar por separado progreso global, módulos terminados, módulos pendientes y funcionalidades verificadas en entorno real. Distinguir código implementado, CI aprobada, integración conectada, operación ejecutada y validación visual/E2E.
- Cada informe de etapa debe enumerar los complementos utilizados y explicar de forma breve qué aceleraron o verificaron.

Esta directriz es obligatoria para las etapas restantes de InMemori 1.0 y prevalece sobre cualquier práctica de trabajo que omita deliberadamente herramientas disponibles y pertinentes. No autoriza por sí sola operaciones remotas, despliegues, gastos, publicaciones ni cambios de privacidad que requieran autorización específica.

## Hito 234 — accesibilidad de iconos decorativos del resumen (2026-12-29)
- Los iconos Heart, ShoppingBag y UserRound de las tres tarjetas de resumen del dashboard Usuario se marcan explícitamente `aria-hidden="true"`, porque el texto adyacente ya comunica su significado y no deben generar anuncios redundantes en lectores de pantalla.
- Se incorpora una prueba de regresión que verifica los tres atributos en `tests/dashboard-workspace.test.ts`.
- Implementación y prueba registradas en los commits `8bb9d34f0f16747654a51da8ce91aab67af505b8` y `a1dd40588763978eac308f351b57a9db834f5376`. CI automática pendiente de resultado.
- Cambio acotado de accesibilidad; no altera datos, permisos, navegación ni lógica de negocio. Hito 234 continúa abierto hasta evidencia visual auténtica móvil y escritorio.
- Progreso global permanece en **96% provisional**.

## Hito 234 — anuncio accesible de actualización del Centro de Administración (2026-12-29)
- El indicador de frescura del resumen administrativo comunica «Actualizando datos» o «Datos del servidor» mediante `role="status"`, `aria-live="polite"` y `aria-atomic="true"`. Los cambios de carga se anuncian sin interrumpir al usuario.
- Prueba de regresión agregada en `tests/admin-console.test.ts`.
- Commits de implementación y prueba: `12ae2b63f4586d68172bd9c7a6fde0d7c14322f1` y `ef638831f2c36b948ecf781a20f92d040e4f4adb`. CI automático pendiente.
- Sin cambios en lógica de negocio, permisos, datos o backend. Hito 234 permanece abierto por evidencia visual pendiente. Progreso global 96% provisional.


## Hito 234 — diálogo accesible para permisos administrativos (2026-12-29)
- En Centro de Administración, las acciones de conceder y revocar permisos ya no dependen de `window.prompt`/`window.alert`. Abren un diálogo integrado y adaptable a móvil/escritorio que explica el formato requerido y recoge el motivo con etiqueta accesible, patrón HTML y validación inline.
- El motivo sigue limitado a 3–40 caracteres, empieza con minúscula y admite minúsculas, números y guion bajo. El envío conserva el endpoint y los métodos existentes: POST para concesión (incluye usuario y alcance) y DELETE para revocación (incluye usuario); el motivo se sigue enviando como `reasonCode` para auditoría. No se amplían permisos ni cambia el backend.
- La operación solo se cierra al confirmar respuesta satisfactoria; los errores del servidor permanecen visibles y el formulario no se descarta ante un fallo.
- Implementación `84a7d39f2b9bfc5dc049754bec41ee05b8a11ee5`; regresión `ac1fb3e0224931695e946b6e3c6c7a58e9141485`. CI automática pendiente de resultado.
- Hito 234 sigue abierto por evidencia visual auténtica. Progreso global 96% provisional.

## HITO 234 — diálogo de permisos administrativos: cierre por teclado

El diálogo integrado de concesión/revocación de accesos administrativos debe permitir el cierre con la tecla Escape cuando no exista una operación en curso. Durante el envío, Escape no debe interrumpir la acción ni cerrar el diálogo; Cancelar y el cierre por fondo también permanecen bloqueados mientras la operación está ocupada. Mantener confirmación explícita, validación del motivo, mensaje accesible y cierre tras éxito.

 
## Continuidad operativa — Hito 235 (2026-12-29)
La implementación de accesibilidad del diálogo de permisos administrativos y la corrección de sus pruebas se documentan cronológicamente en `docs/HISTORIAL_MAESTRO_INMEMORI.md`. No declarar CI verde por pruebas parciales: el run #2221 falló (462 pass, 1 fail; ESLint omitido). El commit posterior `a90527c03e188984b2b7dba38a343802d3c7eda4` alinea las aserciones con el contrato actual (POST/DELETE y scope solo en concesión), pero debe verificarse una ejecución CI completa asociada antes de cerrar. Mantener el trabajo UI-first sobre `main`, preservar seguridad/privacidad y evitar despliegues o cambios remotos no necesarios. El Prompt Maestro de Mejoras Futuras es un backlog y no debe ejecutarse mientras se completa InMemori 1.0.


## Continuidad de construcción — Hito 236 (2026-12-29)

- Prioridad de interfaz: mantener el Centro de soporte cómodo en móvil. La lista de conversaciones y el detalle permanecen apilados en pantallas estrechas; el diseño de dos columnas se activa desde `lg`.
- La regresión correspondiente vive en `tests/dashboard-workspace.test.ts`. No ampliar alcance con propuestas del backlog: el archivo de mejoras futuras continúa bloqueado para implementación hasta autorización posterior a InMemori 1.0.
- Criterio de evidencia: CI #2222 confirmó el HEAD anterior (`a90527c03e188984b2b7dba38a343802d3c7eda4`) con TypeScript, 463/463 pruebas y ESLint sin errores; la nueva mejora responsive requiere su propia ejecución CI satisfactoria.
- Mantener diseño mobile-first, navegación accesible, contenido privado y acciones reales; no sustituir evidencia visual de la aplicación por mockups.


## Continuidad Hito 236 — accesibilidad del panel de usuario (2026-12-29)

- El dashboard incorpora un enlace de salto por teclado, visible al recibir foco, que dirige a `main#contenido-principal`. Mantenerlo en cambios futuros de encabezado y navegación para preservar accesibilidad por teclado.
- La implementación y su prueba de regresión se encuentran en `d3872a11844db12dc297344c49228d2b1248b08c` y `4a11b82eed31632c37f5f91270a7947bb8526229`. El CI del cambio debe verificarse antes de declararlo validado.


## Continuidad Hito 237 — navegación móvil del dashboard (2026-12-29)

La navegación inferior de Mi espacio debe seguir siendo usable en teléfonos estrechos: los siete destinos se presentan en una fila desplazable horizontalmente con ancho mínimo táctil/legible por acceso. No reducir las etiquetas hasta hacerlas ambiguas ni ocultar destinos; conservar desplazamiento nativo, foco visible, safe-area y el orden actual. La regresión automatizada debe verificar el contrato responsive. No cambiar rutas ni lógica de negocio para resolver el layout.


### Corrección Hito 237 — estructura JSX y layout de accesos

El enlace «Saltar al contenido principal» y el elemento `main` deben quedar agrupados dentro de un fragmento JSX para mantener un único elemento raíz del retorno. En la navegación inferior desplazable, cada enlace necesita tanto `display:flex` como su ancho mínimo flexible; la utilidad de la propiedad `flex` no sustituye la clase de display. Mantener pruebas que detecten ambas regresiones.


### Hito 238 — precisión del resumen de historias en Mi espacio

La tarjeta «Mis historias» debe mostrar el total exacto devuelto por el conteo server-side de Supabase (count: exact), en lugar de estimar el total como «51+» cuando la consulta paginada supera los 50 registros. Mantener la paginación de las colecciones y aclarar que los desgloses de borradores/publicaciones corresponden al conjunto cargado cuando no se calcula un desglose global. Si la consulta falla, conservar el estado no disponible y no mostrar un cero engañoso.


### Seguimiento CI #2230 — corrección de aserción (2026-12-29)

- CI #2230 (run `52518245765`) terminó fallido: TypeScript estricto pasó y npm audit informó cero vulnerabilidades; la suite ejecutó 466 pruebas, con 465 aprobadas y una fallida.
- La única falla fue la nueva aserción del Hito 238: la expresión regular quedó doblemente escapada y buscaba una secuencia distinta del código fuente. La implementación de `memorialsCount ?? initialStories.length` y `count: "exact"` sí está presente en `src/app/dashboard/page.tsx`.
- Se sustituye esa expresión regular frágil por una comparación literal con `includes`, conservando la comprobación de `count: "exact"`. No se cambia la lógica de producto.
- El CI automático posterior al commit debe confirmar la corrección. No se inicia ni reintenta ningún workflow manualmente; ESLint del run fallido quedó omitido porque la suite detuvo el job.
- Sin escrituras remotas en Supabase/Storage, despliegues ni cambios en Render.


### Hito 239 — desglose global exacto de historias (2026-12-29)

La tarjeta «Mis historias» del dashboard complementa el total exacto con conteos server-side exactos de borradores privados y publicaciones visibles. Los conteos usan consultas head-only y permanecen acotados al usuario autenticado y a historias no archivadas. Si un conteo auxiliar no está disponible, la interfaz conserva el fallback sobre el conjunto inicial cargado; el total principal mantiene su estado de error independiente. No se modifican permisos, RLS, rutas, publicación ni datos. Se añaden pruebas de contrato para los filtros y fallbacks. Sin escrituras remotas, dependencias, recursos nuevos ni cambios en Render.


### Hito 240 — conteo global exacto de pagos verificados en el dashboard (2026-12-29)

La tarjeta «Mis órdenes» utiliza un conteo server-side exacto y head-only, limitado al usuario autenticado, para órdenes en estados de pago/producción que además tienen paid_at, mp_payment_id y mp_provider_status = approved. Si el conteo auxiliar no está disponible, el resumen conserva el fallback sobre las primeras órdenes cargadas y comunica ese alcance. Se preservan las verificaciones de pago por orden y los gates de plan. No se modifican permisos, RLS, datos ni integraciones remotas.


## HITO 241 — Confirmación accesible al archivar borradores (2026-12-29)
La biblioteca personal sustituye la confirmación nativa del navegador por un diálogo integrado y accesible antes de archivar borradores privados. El diálogo explica que la acción no elimina la historia ni sus fotografías, permite cancelar, admite Escape, contiene el foco por teclado y lo devuelve al control de origen. La mutación conserva el endpoint autenticado existente; no cambia permisos, roles, RLS ni persistencia. La regresión se incorpora a `tests/dashboard-workspace.test.ts`. CI automático #2240 en curso al registrar esta entrada; no declarar validación hasta consultar su resultado.


### Hito 241 — cierre de validación CI
CI automático #2241 (run `52526330492`) sobre el código y pruebas del Hito 241 terminó `completed / success`: TypeScript estricto SUCCESS; suite de aplicación `468/468` pruebas aprobadas, 0 fallidas; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes; npm audit con 0 vulnerabilidades. La assertion final se alineó con la restauración de foco protegida por `isConnected`. Hito 241 validado por CI; no implica validación visual E2E ni despliegue.


## HITO 242 — Actividad reciente en conversaciones de soporte (2026-12-29)
En el Centro de Soporte del usuario, cada conversación muestra su fecha/hora real de última actividad (last_activity_at) con elemento semántico time y dateTime. El formateo usa locale es-AR y falla de forma segura ante una fecha inválida, mostrando un texto neutral en vez de romper el panel. La consulta, paginación, mensajes, envío y autorización existentes permanecen intactos. Regresión en tests/dashboard-workspace.test.ts. CI automático #2242 pendiente al registrar este cambio; no declarar validación hasta comprobar el resultado final.


### Hito 242 — cierre de validación CI #2242
CI automático #2242 (run 52527232643) terminó completed/success para el cambio funcional y su prueba. TypeScript estricto SUCCESS; suite TAP 469/469 pass, 0 fail, 0 cancelled, 0 skipped; npm audit 0 vulnerabilidades; ESLint 0 errores y 5 advertencias. Hito 242 queda validado por CI. Esta evidencia no sustituye inspección visual E2E ni despliegue.

## HITO 243 — robustez de fechas en la bandeja administrativa de soporte (2026-12-29)

La bandeja administrativa de soporte debe tolerar fechas inválidas o ausentes en la actividad de las conversaciones y en sus mensajes. El formateador debe validar el instante antes de invocar Intl.DateTimeFormat; ante datos inválidos, la interfaz muestra un texto neutral y continúa operativa. La última actividad válida se presenta con semántica HTML `time` y `dateTime`. Se preservan filtros, búsqueda, paginación, selección de conversación, historial append-only, envío de respuestas y cambios de estado. Regresión automatizada en `tests/support-center.test.ts`. Implementación: `src/components/admin/SupportInbox.tsx`; commits de implementación y regresión `1eae4c430d8f7ab3c80f9e3e7c9e2efff0a9094b` y `4268e8d0659d2d9aebee53146a0bad761a85333a`. CI automático asociado todavía no aparece en GitHub; mantener Hito 243 pendiente de validación CI hasta disponer de evidencia. No ejecutar workflows manuales ni pruebas locales. Sin cambios de APIs, SQL, RLS, roles, permisos, Supabase/Storage remoto, Render o despliegues.

### Hito 243 — cierre de validación CI #2248

La primera ejecución automática #2247 (run `52551455614`) detectó una única aserción desalineada con el renderizado condicional del elemento `time`: 469/470 pruebas; TypeScript estricto había pasado y ESLint se omitió por el fallo previo. Se corrigió únicamente la aserción en `3268e8a1fbd7c43bcce64e7e32bbe8162196397b`. CI automático #2248 (run `52551640648`) terminó `completed / success`: TypeScript estricto SUCCESS, suite TAP 470/470 pass y 0 fail, npm audit 0 vulnerabilidades, ESLint SUCCESS con 0 errores y 5 advertencias. Hito 243 queda validado por CI. Esto no acredita inspección visual E2E ni despliegue.


## Hito 244 — semántica accesible de fechas en mensajes de soporte administrativo

En la bandeja administrativa, las marcas temporales de cada mensaje deben conservar el texto localizado `es-AR` y exponerse mediante un elemento HTML `<time>` con `dateTime` igual al `created_at` original. Si el valor no se puede parsear, se conserva el fallback visible «Fecha no disponible» y no se genera una fecha artificial. No cambiar contratos API, persistencia, permisos ni orden del historial. Mantener el panel responsive y la carga paginada existente. La prueba de regresión debe comprobar el atributo `dateTime` y el fallback. No declarar validación visual E2E ni despliegue por el solo hecho de superar CI.


## Cierre Hito 244 — CI #2250

El CI automático #2250 (run `52555908963`) terminó `completed / success`. Evidencia del job `app-checks`: TypeScript estricto SUCCESS; suite TAP 471/471 pass, 0 fail, 0 cancelled, 0 skipped; `npm audit` reportó 0 vulnerabilidades; ESLint SUCCESS con 0 errores y 5 advertencias. La regresión `admin support message timestamps expose machine-readable time semantics with a safe fallback` pasó. Hito 244 queda validado por CI, sin afirmar E2E visual ni despliegue.

## Hito 245 — semántica y fallback de fechas en el Centro de Soporte del titular

Extender la misma corrección de accesibilidad y resiliencia a la conversación del Centro de Soporte del titular: renderizar cada timestamp de mensaje dentro de `<time dateTime={message.created_at}>`, conservar el formato `es-AR` y mostrar «Fecha no disponible» cuando la fecha no sea válida. Mantener el orden cronológico, el diseño existente y la carga incremental. Agregar regresión específica de titular. No alterar API, permisos ni persistencia.


## Cierre Hito 245 — CI #2251

El CI automático #2251 (run `52556357688`) terminó `completed / success`. El job `app-checks` y todos sus pasos finalizaron SUCCESS. TypeScript estricto SUCCESS; suite TAP 472/472 pass, 0 fail, 0 cancelled, 0 skipped; `npm audit` reportó 0 vulnerabilidades; ESLint SUCCESS con 0 errores y 5 advertencias. La regresión `owner support message timestamps expose machine-readable time semantics and invalid-date fallback` pasó. Hito 245 queda validado por CI, sin afirmar E2E visual ni despliegue.


## Hito 246 — fechas seguras y semánticas en Notificaciones (2026-12-29)

El Centro de Notificaciones del titular debe representar las fechas de cada aviso mediante un elemento HTML `<time>` con `dateTime` igual al `created_at` original. El texto se localiza en `es-AR`; si el timestamp es inválido, mostrar «Fecha no disponible» sin interrumpir la bandeja. Mantener filtros, paginación, lectura individual/masiva, navegación y autorización existentes. La regresión cubre el marcado semántico y el fallback. No se modifican API, persistencia, permisos ni datos remotos. No declarar E2E visual ni despliegue por superar CI.


### Cierre Hito 246 — CI #2254

La primera ejecución automática #2253 (run `52557933870`) detectó una aserción de contrato demasiado estricta en la nueva prueba; TypeScript había pasado y la suite quedó en 473/474, por lo que ESLint se omitió. Se corrigió la aserción para reflejar el encadenamiento real `}).format(parsed)`, sin modificar la implementación. La prueba nueva se incorporó explícitamente a `test:preview` para que CI la ejecute. CI automático #2254 (run `52558131492`) terminó SUCCESS: TypeScript estricto SUCCESS; suite TAP 474/474 pass y 0 fail; npm audit 0 vulnerabilidades; ESLint 0 errores y 5 advertencias. Hito 246 validado por CI. No implica E2E visual ni despliegue.


## Hito 247 — confirmación accesible de lectura de notificaciones (2026-12-29)

Cuando el titular marca una notificación individual o todas como leídas, el Centro de Notificaciones debe comunicar el resultado confirmado por el servidor mediante una región de estado accesible (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`). El mensaje debe distinguir lectura individual, cantidad de avisos actualizados y ausencia de pendientes. No anunciar éxito antes de la respuesta satisfactoria del PATCH. Mantener el estado de error en su región `alert`, el conteo de no leídas, los filtros y la invalidación de consultas antiguas. No cambiar API, autorización, persistencia ni datos remotos.


### Cierre Hito 247 — CI #2255

CI automático #2255 (run `52559028226`) terminó `completed / success`. El job `app-checks` y todos sus pasos finalizaron SUCCESS. TypeScript estricto SUCCESS; suite TAP 475/475 pass y 0 fail; `npm audit` 0 vulnerabilidades; ESLint 0 errores y 5 advertencias. La prueba de la región viva y de los tres mensajes de confirmación se ejecutó dentro de la suite. Hito 247 validado por CI. No implica inspección visual E2E ni despliegue.


## Hito 248 — anuncio accesible de filtros en Notificaciones (2026-12-29)

Al cambiar entre «Todos» y «Sin leer», el Centro de Notificaciones debe anunciar mediante la región viva existente qué filtro quedó aplicado, y solo después de recibir una respuesta válida de la primera página. La comunicación debe ser breve, localizada y no anunciar resultados antes de confirmar la carga. La bandera de anuncio se consume una sola vez para evitar mensajes falsos en refrescos, paginación o respuestas obsoletas. Mantener filtros, orden, paginación, contador, acciones de lectura, errores y autorización existentes. No cambiar API, persistencia ni datos remotos.


### Cierre Hito 248 — CI #2256

CI automático #2256 (run `52559679419`) terminó `completed / success`. Job `app-checks` y todos sus pasos SUCCESS. TypeScript estricto SUCCESS; suite TAP 476/476 pass y 0 fail; `npm audit` 0 vulnerabilidades; ESLint 0 errores y 5 advertencias. La regresión del anuncio de filtros aplicados se ejecutó dentro de la suite. Hito 248 validado por CI; no implica inspección visual E2E ni despliegue.


## HITO 249 — trazabilidad temporal accesible de solicitudes de privacidad (2026-12-29)

En «Mi cuenta», la solicitud de eliminación y su historial deben presentar fechas localizadas en es-AR, con semántica HTML `time` y `dateTime` basado en el valor original. La interfaz valida cada instante antes de formatearlo; ante fecha ausente o inválida, muestra «Fecha no disponible» sin interrumpir la consulta ni el resto del panel. Se preservan consentimiento, solicitud, cancelación, estados de tratamiento e historial existente. Regresión en `tests/account-deletion.test.ts`. CI #2257: TypeScript estricto SUCCESS; 477/477 pruebas PASS; npm audit 0 vulnerabilidades; ESLint 0 errores y 5 advertencias. No implica inspección visual E2E ni despliegue.


## HITO 250 — vencimiento visible de enlaces de exportación de datos (2026-12-29)

En «Mi cuenta», los enlaces temporales de archivos originales generados por la exportación de datos deben informar el tiempo restante y dejar de ofrecerse cuando vencen. La UI calcula el vencimiento a partir de `generatedAt` y `mediaDownloadExpiresInSeconds` que devuelve la exportación; muestra un contador accesible, etiqueta los enlaces vencidos, oculta su acción de descarga y permite preparar una nueva copia/enlaces. La descarga JSON permanece disponible y los enlaces siguen siendo firmados, privados y de diez minutos; no se amplían TTL ni permisos. Regresión en `tests/account-data-export.test.ts`. CI automático #2261 (run `52562561844`) SUCCESS: TypeScript estricto, 478/478 pruebas, npm audit 0 vulnerabilidades, ESLint 0 errores y 5 advertencias. Las ejecuciones automáticas #2258–#2260 detectaron aserciones de prueba desalineadas; se corrigieron las aserciones sin cambiar el comportamiento funcional antes del CI exitoso. No implica E2E visual ni despliegue.


## HITO 251 — pantallas independientes del espacio del Usuario (2026-12-29)

El espacio autenticado del Usuario debe comportarse como una aplicación organizada por pantallas, no como una página extensa que apila todas las herramientas. Cada destino de navegación (Resumen, Avisos, Mis órdenes, Crear historia, Mis historias, Soporte y Mi cuenta) se representa como una vista independiente seleccionada mediante una ruta/estado de navegación estable. El menú lateral persistente en escritorio y la navegación inferior móvil deben apuntar a esos destinos, indicar claramente la sección activa y mantener accesibilidad de teclado y lectores de pantalla. Conservar el acceso autenticado, consultas y acciones reales, identidad visual editorial InMemori, colores cálidos, bronce/salvia, contraste y comportamiento responsive. La navegación no debe crear nuevos roles, permisos ni endpoints. Las consultas se mantienen bajo el titular autenticado; las secciones no activas no deben mostrarse como contenido apilado. Validar cada destino mediante pruebas de contrato y CI. La aprobación de CI no sustituye la inspección visual real.


## HITO 252 — navegación por pantallas del Centro de Administración (2026-12-29)

El Centro de Administración debe mantener una arquitectura de aplicación con vistas diferenciadas, no un documento extenso que apile herramientas. Cada sección administrativa se puede abrir mediante una URL estable `/admin?section=...`, compartir y recuperar al recargar. Los controles del menú lateral desktop y selector móvil actualizan la ruta; Atrás/Adelante del navegador restaura la sección. La ruta se valida en servidor contra el alcance de acceso vigente (`operations` o `global`): las secciones de gobierno solo se habilitan al alcance global, y una sección no permitida o desconocida vuelve a Resumen. La UI conserva el menú lateral, la navegación compacta móvil, el estado activo, contraste, foco visible y paleta InMemori. No se introducen roles, permisos, endpoints ni escrituras remotas nuevas. Mantener la autorización server-side como fuente de verdad; el parámetro de URL nunca concede privilegios. Validar contratos mediante CI y no confundir CI con inspección visual autenticada.


## HITO 253 — readiness real del servicio web y separación de liveness (2026-12-29)

- El endpoint configurado en Render, `/api/health`, debe verificar la disponibilidad efectiva de Supabase, del supervisor de workers y de FFmpeg. Responde HTTP 200 únicamente cuando los tres controles están sanos; ante dependencia caída, excepción o configuración incompleta responde HTTP 503 sin filtrar errores internos.
- La comprobación de liveness del proceso Next.js queda separada en `/api/health/live`, con respuesta inmediata y sin depender de servicios externos.
- El entrypoint `start.sh` espera exclusivamente la liveness HTTP antes de iniciar los workers, evitando el ciclo imposible de esperar readiness de workers que todavía no se han iniciado. Render continúa consultando readiness por su ruta configurada `/api/health`.
- Las sondas se centralizan en `src/lib/runtime-health-dependencies.ts`; se reutilizan en `/api/health` y `/api/health/ready`.
- Regresiones actualizadas en `tests/runtime-health-http.test.ts` y `tests/runtime-startup-contract.test.ts`. CI automática pendiente; no declarar el Hito validado hasta verificar la ejecución.
- Investigación Render: el último despliegue fallido conocido informó `Port scan timeout reached, no open ports detected`. El registro no permite atribuir aún la causa interna de arranque. Este cambio mejora la separación de controles y el diagnóstico; no se afirma que resuelva por sí solo el fallo histórico de binding.
- No se modificó configuración remota de Render, variables, AutoDeploy ni despliegues. No se escribieron datos, esquema ni Storage de Supabase.
- Complementos utilizados: GitHub para leer los cuatro documentos rectores, código y pruebas, y registrar cambios; Render para inspeccionar el espacio InMemori, servicio, ruta de health check, variables (solo nombres), deploys y logs; Supabase para verificar estado del proyecto y consultar asesores de seguridad/performance; Context7 para confirmar la documentación vigente disponible de Next.js 15.5.x.
- Figma no se utilizó porque este Hito no modifica pantallas ni necesita editar diseños; fal no se utilizó porque no requiere generar recursos multimedia; Automations no se utilizó porque no hay una tarea programada o evento recurrente que ejecutar. No se inventa uso de complementos irrelevantes.
- Progreso global: mantener **96% provisional**. No incrementar por commits o pruebas estáticas; el nuevo contrato necesita CI y validación de runtime antes de computar avance funcional ponderado.


## HITO 254 — matriz explícita de avance global ponderado (2026-12-29)

La evaluación separa implementación, CI, integración conectada y validación E2E/operativa. La matriz usa dominios del alcance original V6 y pesos que suman 100%; no se pondera por cantidad de commits, hitos o pruebas aisladas.

### Regla de puntuación por dominio
- 100: recorrido completo verificado de extremo a extremo en entorno real, con evidencia reproducible.
- 85: implementación sustancial y CI de aplicación aprobada; falta verificación E2E real/autenticada o visual.
- 70: funcionalidad implementada y cubierta parcialmente, pero una dependencia real, cuenta, credencial o integración bloquea su comprobación completa.
- 65: implementación existente, con dependencia crítica aún no disponible o sin prueba real de la integración.
- Entre niveles: solo cuando evidencia adicional documentada lo justifique; todo cambio debe citar la evidencia.

### Matriz de ponderación vigente

| Dominio | Peso | Puntuación | Aporte ponderado | Evidencia y límite |
|---|---:|---:|---:|---|
| Experiencia de Usuario y recorridos UI | 15% | 85% | 12,75 | Vistas independientes de dashboard y navegación responsive; CI #2266. Sin E2E visual autenticado completo. |
| Ciclo de vida de historias/homenajes | 20% | 80% | 16,00 | Creación, borradores, edición, vista previa, publicación/retiro y panel de historias implementados en hitos anteriores; la cadena completa de una cuenta real no está verificada E2E en esta evaluación. |
| Administración de plataforma | 15% | 85% | 12,75 | Secciones con deep links y alcance autorizado por servidor; CI #2273. No hay evidencia de una cuenta administradora real completando todo el flujo. |
| Autenticación, cuentas y privacidad | 10% | 70% | 7,00 | Pantallas y controles de cuenta/privacidad implementados; el bootstrap de una cuenta administradora real y el recorrido autenticado completo siguen sin evidencia. |
| Comercio, planes y pagos | 10% | 65% | 6,50 | Planes, gates de pago y verificación de estados implementados; credenciales de Mercado Pago y transacciones E2E reales no están verificadas en la evidencia disponible. |
| Portal B2B y conciliación | 10% | 70% | 7,00 | Portal, comisiones y herramientas de conciliación presentes y con contratos automatizados; no se verificó una liquidación real de punta a punta. |
| Multimedia, almacenamiento y workers | 10% | 65% | 6,50 | Cola, supervisor, render y contratos de workers implementados; credenciales YouTube/servicios IA y subida/render real de extremo a extremo no están confirmados. |
| Infraestructura e integraciones operativas | 10% | 70% | 7,00 | Supabase ACTIVE_HEALTHY y servicio Render existente; el HEAD actual no está desplegado y el keepalive de documentación sigue separado de la CI de aplicación. |

**Cálculo:** (15×85 + 20×80 + 15×85 + 10×70 + 10×65 + 10×70 + 10×65 + 10×70) / 100 = **75,50%**.

Este 75,50% es el primer avance global ponderado bajo esta matriz, con puntuaciones conservadoras basadas en la evidencia documental y de CI disponible. Sustituye como indicador calculado al 96% manual/provisional anterior; no significa que se haya perdido código ni que el 96% anterior fuera una medición comparable. La diferencia refleja que la estimación anterior no separaba cobertura implementada de recorridos reales, credenciales, E2E y operación. Mantener la matriz fija para comparaciones futuras; modificar pesos solo mediante decisión documentada y sin ajustar retrospectivamente para inflar el resultado.

### Hito 254 — robustez temporal del Centro de Administración
- El formateador de fechas del directorio de usuarios, directorio de homenajes e historial de auditoría valida valores ausentes o inválidos y presenta «Fecha no disponible», evitando que datos corruptos rompan el render.
- Las tres fechas se exponen con semántica HTML \`time\` y \`dateTime\` basado en el timestamp original.
- Implementación: \`459b4568b097e28fc863b6738adf8521d1cc25f8\`. Regresión: \`7c0f8e4f1b215b299b34c23e11f3b3c48f91b9cc\`.
- CI de aplicación #2278/#2279 en cola al registrar; no declarar validación hasta observar su resultado. Keepalive #236/#237 no es CI de aplicación.
- Sin cambios de API, SQL, RLS, roles, pagos, Supabase remoto, Storage, Render o despliegue. El backlog de Mejoras Futuras no se ejecuta.


### Hito 254 — cierre de CI de la mejora temporal administrativa
La ejecución automática de aplicación #2279 (run \`52582977717\`), asociada al commit de pruebas \`7c0f8e4f1b215b299b34c23e11f3b3c48f91b9cc\`, finalizó SUCCESS. El job \`app-checks\` terminó correctamente, incluidos TypeScript estricto, suite de aplicación y ESLint. El cambio de fechas seguras y semántica \`time/dateTime\` queda VALIDADO POR CI. No equivale a inspección visual E2E ni a despliegue. El keepalive #237 fue cancelado y no se utiliza como evidencia de validación de aplicación.


## HITO 255 — propósito y estado vital en el asistente de órdenes pagadas (2026-12-29)

### Brecha P0 y evidencia
La inspección read-only del proyecto Supabase InMemori confirmó un usuario autenticado con perfil \`admin\`, grant \`admin/global\` activo; por tanto, no se repite el bootstrap administrativo. El proyecto está \`ACTIVE_HEALTHY\`. Los conteos actuales observados son 1 usuario Auth, 1 perfil, 1 administrador global y cero historias, órdenes y cuentas B2B. Esto no se usa como prueba de recorridos E2E.

La brecha P0 elegida fue la inconsistencia entre el editor privado (que ya admite \`story_purpose\` y \`life_status\`) y el asistente de historias vinculadas a órdenes pagadas, cuyo esquema, formulario y persistencia omitían ambos campos. Se completó el flujo sin inferir el estado vital ni publicar automáticamente.

### Entrega
- El asistente pagado incorpora selectores «Tipo de historia» y «Estado vital» en el primer paso.
- Las opciones de propósito se adaptan a persona/mascota; el cambio de categoría ajusta propósitos incompatibles.
- \`memorialWizardSchema\` valida los dos campos y conserva defaults seguros para clientes existentes: \`memorial\` y \`not_specified\`.
- El alta y la edición del borrador pagado guardan ambos campos; la lectura de la página los recupera para que el formulario se rehidrate correctamente.
- Las modificaciones de historias ya publicadas no incluyen estos campos en el payload de detalles; se preservan las rutas y consentimientos existentes para cambios de estado vital público.
- Se añadieron regresiones de schema, formulario, persistencia de alta/edición y lectura. No se cambió esquema/migraciones ni se escribieron datos remotos.

### CI y contratos
- CI aplicación #2285, run \`52587437081\`, SUCCESS sobre \`19848bbbd1d824241ca9c05aab40b98246f8858e\`: TypeScript estricto SUCCESS; 482/482 pruebas PASS; npm audit 0 vulnerabilidades; ESLint 0 errores y 5 warnings.
- El workflow de contrato Docker detectó inicialmente expectativas estáticas obsoletas desde la separación liveness/readiness del Hito 253: comando de arranque, ubicación de probes y nueva ruta \`/api/health/live\` ausente en la matriz. Se alinearon las pruebas de runtime con \`start.sh\` y \`runtime-health-dependencies.ts\`, y se añadieron la ruta liveness a las dos matrices de seguridad. CI Docker #1745, run \`52587675367\`, SUCCESS.
- No se ejecutaron workflows manuales, tests locales ni Docker local. Los workflows automáticos fallidos intermedios #1741, #1743 y #1744 fueron corregidos por ajuste de contratos/documentación; el cierre final es #1745 SUCCESS.
- Sin cambios Render, despliegue, AutoDeploy, Supabase remoto, Storage, proveedores, cobros, RLS o permisos.

### Matriz ponderada — revisión vigente
Se conserva la ponderación del Hito 254 (15/20/15/10/10/10/10/10). Solo cambia «Ciclo de vida de historias/homenajes», de 80% a 85%: el recorrido pagado ahora conserva el propósito y estado vital en creación/edición, con CI de aplicación aprobada; falta prueba E2E real de una orden pagada y cuenta titular.

| Dominio | Peso | Avance vigente | Aporte |
|---|---:|---:|---:|
| Experiencia UI | 15% | 85% | 12,75 |
| Historias y homenajes | 20% | 85% | 17,00 |
| Administración | 15% | 85% | 12,75 |
| Autenticación y privacidad | 10% | 70% | 7,00 |
| Comercio y pagos | 10% | 65% | 6,50 |
| B2B y conciliación | 10% | 70% | 7,00 |
| Multimedia y workers | 10% | 65% | 6,50 |
| Infraestructura e integraciones | 10% | 70% | 7,00 |
| **Total** | **100%** |  | **76,50%** |

Cálculo: (15×85 + 20×85 + 15×85 + 10×70 + 10×65 + 10×70 + 10×65 + 10×70) / 100 = **76,50%**. Frente a la línea base de 75,50%, el cambio es +1,00 punto porcentual. No se incrementa el avance de comercio ni infraestructura porque no se verificó una transacción real ni se desplegó el HEAD. La matriz se conserva sin cambiar pesos.



### Hito 255 — cierre final y compatibilidad retroactiva
La validación final de la aplicación #2292 (run \`52588395909\`) sobre el commit \`5edc1017c9e2cb4e985d14ac51958828b8b9e97f\` terminó SUCCESS: TypeScript estricto SUCCESS, 482/482 pruebas PASS, npm audit 0 vulnerabilidades y ESLint 0 errores/5 warnings. El contrato Docker #1747 (run \`52587981520\`) también terminó SUCCESS.

Refinamiento de compatibilidad: los campos \`story_purpose\` y \`life_status\` del schema pagado son opcionales para clientes anteriores. La creación aplica defaults en el servidor (\`memorial\` y \`not_specified\`); la edición conserva los valores existentes si una petición antigua no incluye esos campos. Así, un cliente anterior no borra silenciosamente el propósito/estado al guardar. Las matrices API de seguridad reflejan las 67 rutas, incluida \`/api/health/live\`. La puntuación vigente se mantiene en **76,50%**.


## Requisito 1.0 — Generación automática de videos de homenaje

El titular puede crear un video a partir de sus fotografías con una sola acción. InMemori propone tiempos, movimientos suaves y transiciones mediante planificación asistida por IA y genera el MP4 con FFmpeg. El planificador local mantiene el flujo cuando la IA no está disponible. La IA recibe solo cantidad y proporciones de imágenes, sin fotografías ni datos personales.

El usuario puede elegir un estilo automático, delicado, cercano o clásico, ordenar fotos y configurar narración y música autorizada. Debe poder revisar el video resultante, pedir otra versión y aprobarlo antes de enviarlo a YouTube o vincularlo al QR. Conservar originales y evitar alterar rostros. Los errores deben permitir reintentar sin perder preferencias.

La generación automática y los estilos se incorporan en Hito 270. La revisión y aprobación explícita antes del envío externo quedan pendientes de implementación y verificación. Verificar la disponibilidad de GEMINI_API_KEY en el worker y el procesamiento FFmpeg real antes de declarar el recorrido completo.

## HITO 274 — aprobación explícita del titular antes de YouTube

- Cada trabajo de render completado permanece en almacenamiento privado y no puede ser reclamado por el worker de YouTube hasta que el titular autenticado del memorial apruebe ese trabajo concreto.
- La aprobación requiere titularidad del memorial, MP4 generado disponible y pago de la orden verificado dentro de una transacción con bloqueo de la fila del trabajo. La RPC se revoca a PUBLIC/anon/authenticated y se concede únicamente a service_role; la API valida sesión y propiedad antes de invocarla.
- La función de claim, renovación de lease, finalización y reintento administrativo verifican que la aprobación exista y corresponda al titular actual. El worker añade una defensa fail-closed antes de consultar credenciales, Storage o YouTube.
- La interfaz del titular reproduce la vista previa privada y presenta «Aprobar envío a YouTube» como decisión separada; la visibilidad se explica como no listada (cualquier persona con enlace puede verla). El panel administrativo solo expone metadatos de aprobación.
- Migración versionada 20261230170000_youtube_owner_upload_approval.sql añadida al repositorio. No aplicada al proyecto Supabase conectado; sin escrituras remotas, despliegue ni cambios Render.
- CI automático pendiente al registrar este hito. No declarar generación real, aprobación operativa ni envío E2E hasta que CI pase, la migración sea autorizada/aplicada y se valide con un MP4 de prueba.

### Cierre verificable Hito 274 — 2026-12-30

- Validación automática final en main HEAD 404f20c1e95e177b585df41f48523149216ca9d9: workflow «Anonymous preview, commercial landing and partner portal checks», run 52800208260, SUCCESS. Pasaron TypeScript strict, tests de aplicación/wizard/comercial/biografía IA, ESLint y build de Next.js. El run Docker runtime contract independiente anterior #52799754729 fue SUCCESS, pero no ejecutó contenedores.
- Los intentos automáticos previos fallaron en contratos de inventario de rutas y fueron corregidos; la ejecución posterior quedó verde. Render keepalive está pendiente y no constituye un deploy.
- Supabase conectado permanece ACTIVE_HEALTHY; list_migrations confirma que 20261230170000_youtube_owner_upload_approval no está aplicada. Render InMemori se verificó en modo lectura: rama main, AutoDeploy OFF, plan Free, sin cambio ni despliegue.
- La suite verde de aplicación valida contratos estáticos y de interfaz. No se afirma que la suite Python del worker o la migración SQL se hayan ejecutado en PostgreSQL real. La migración debe revisarse y aplicarse con autorización, y luego probarse con MP4 de prueba antes de habilitar el flujo.
- Por falta de migración aplicada y prueba end-to-end real, la matriz ponderada conserva 76,50%. La categoría Multimedia/Workers se mantiene en 65/100.


## HITO 275 — claridad del estado de aprobación y subida de YouTube (2026-12-30)

- Se mejora la sección de revisión del titular para separar visualmente la aprobación persistida del estado operativo de YouTube. La confirmación ya no afirma que el envío futuro ocurrirá inmediatamente: informa si está pendiente, en curso, finalizado o requiere reintento.
- La fecha de aprobación se representa con elemento semántico `time` y conserva el timestamp original en `dateTime`. Un timestamp inválido muestra «fecha no disponible» en lugar de romper el render.
- Los mensajes de error/reintento aclaran que la aprobación se conserva y que no es necesario volver a autorizar el mismo trabajo. La visibilidad no listada se mantiene explícita.
- Se agregan pruebas de contrato UI para los estados del ciclo de vida y la tolerancia a fechas inválidas.
- Alcance exclusivamente de código y documentación en GitHub. No se modifica el worker, no se aplica la migración 20261230170000_youtube_owner_upload_approval.sql, no se escriben datos remotos y no se cambia ni despliega Render.
- CI automático pendiente tras el commit. La validación automatizada del código debe completarse antes de cerrar el hito; no se afirma prueba visual E2E ni operación real en YouTube.
- La matriz ponderada conserva **76,50%** hasta disponer de evidencia de migración aplicada y recorrido E2E real. No se altera el backlog Mejoras Futuras.

## HITO 276 — estructura única y accesible de Avisos (2026-12-30)

- Se corrige la composición del espacio autenticado: la sección Avisos tenía dos landmarks `section#avisos` anidados, un identificador duplicado y dos superficies de tarjeta superpuestas.
- El dashboard conserva un único landmark `section#avisos` con nombre accesible; `NotificationCenter` queda como contenido interno y no vuelve a declarar el mismo identificador ni una segunda tarjeta.
- Se mantienen consultas autenticadas, filtros, paginación, lectura individual/masiva, mensajes de estado y errores. No cambia la API ni la persistencia.
- Prueba de contrato ampliada para impedir la regresión de estructura duplicada.
- Cambios solo en GitHub. Sin migraciones ni escrituras remotas Supabase, sin cambios/deploy Render. CI automático pendiente.
- Matriz ponderada conservada en 76,50%: una corrección estructural sin E2E visual ni evidencia de operación no justifica elevar el avance.

## HITO 277 — corrección de cierre JSX detectado por CI (2026-12-30)

- El CI #2359 (run 52802694724) falló en TypeScript estricto: `NotificationCenter.tsx(184,7): TS17002 Expected corresponding JSX closing tag for 'div'`. El cambio de Hito 276 había sustituido el elemento raíz `section` por `div`, pero dejó el cierre `</section>`.
- Se corrigió el cierre a `</div>` en `src/components/dashboard/NotificationCenter.tsx`, commit `792367f7720f290464257ab420b206c7dbe24603` sobre main. Esperar el CI automático posterior antes de dar por cerrada la corrección.
- CI #2358 (run 52802682365) SUCCESS para el commit previo de dashboard; no sustituye la verificación del HEAD corregido. No se aplicaron migraciones, no hubo escrituras Supabase ni cambios/deploy Render.
- La matriz ponderada sigue en 76,50% hasta CI final y siguiente validación funcional.


## HITO 278 — cobertura CI de componentes del dashboard (2026-12-30)

- La investigación de Actions confirmó que el workflow `preview-tests.yml` solo se dispara en `push` a `main` cuando cambia una ruta incluida en `paths`. El commit correctivo `792367f7720f290464257ab420b206c7dbe24603` modificó únicamente `src/components/dashboard/NotificationCenter.tsx`, ruta que no estaba incluida; el commit documental posterior tampoco coincidía con los paths. Por eso no se generó CI de aplicación. No fue un fallo de ejecución ni una cancelación.
- Se amplía el filtro con `src/components/dashboard/**`, de modo que cambios de componentes del espacio de usuario (incluida la bandeja Avisos) ejecuten automáticamente TypeScript estricto, pruebas, ESLint y build mediante `preview-tests.yml`. No se habilita ni ejecuta `workflow_dispatch`.
- El cambio del filtro genera un push a main que debe disparar el CI automático; su resultado se verificará en el siguiente registro. No se declara todavía CI verde ni se inicia otra funcionalidad P0.
- No se modificó Render ni se realizó deploy; no se aplicaron migraciones ni escrituras remotas Supabase. La matriz permanece en 76,50%.


## HITO 279 — destinos funcionales desde Avisos (2026-12-30)

- CI #2360 / run `52803833024` confirmó SUCCESS para el commit `3642b40faf3eae5559ef2e1ebc2cbe460e7a93a4`: instalación, auditoría informativa, TypeScript estricto, pruebas, ESLint y build Next.js. Este run validó el arreglo JSX de Hito 277 y el nuevo filtro de rutas del workflow.
- Siguiente defecto P0 UI-first detectado en la inspección del dashboard: los avisos persistidos apuntan a `/dashboard#ordenes` y `/dashboard#soporte`, pero la pantalla se selecciona mediante `?section=`. Los anchors no cambian `selectedSection`, por lo que «Ver pedido» y «Ver conversación» podían dejar al usuario en Resumen sin mostrar el destino.
- `NotificationCenter` traduce los dos destinos persistidos a `/dashboard?section=ordenes` y `/dashboard?section=soporte` al renderizar. Se conserva el contrato de base de datos y la API; no se requiere migración ni escritura remota. Se agregaron aserciones de contrato para ambas rutas y el enlace.
- Cambios de código/pruebas en main: `8a65bc79cb1aa96d898e3936d7cede3c8ef48d04` y `40a0ec4bfa2404af246862298cc3e2e0128e9293`. CI automático posterior pendiente al cierre de este registro; no declarar validación verde de esta nueva corrección hasta comprobarlo.
- Sin cambios ni despliegue Render; sin migraciones ni escrituras remotas Supabase. Matriz ponderada conservada en 76,50% hasta CI y validación adicional.


## HITO 280 — jerarquía semántica de encabezados en el espacio del Usuario (2026-12-30)

- Verificación de Hito 279: CI #2361 / run 52804289251 y CI #2363 / run 52804326298 finalizaron SUCCESS. En ambos pasaron instalación, auditoría informativa, TypeScript estricto, pruebas de aplicación, ESLint y build Next.js.
- Hallazgo P0 UI/accesibilidad: las vistas independientes Mis órdenes, Crear una historia, Mis historias y Mi cuenta se renderizaban con encabezados de nivel h2 como título principal de pantalla, sin h1 propio. Esto debilitaba la navegación por encabezados y la identificación semántica de cada vista.
- Se corrigieron esos cuatro títulos a h1, manteniendo texto, jerarquía visual, layout, rutas y comportamiento. Resumen y Soporte ya tenían encabezado principal; Avisos conserva su h1 accesible.
- Se agregaron aserciones de regresión para exigir un h1 en cada vista y evitar que los cuatro títulos vuelvan a h2.
- Solo cambios de código, pruebas y documentación en GitHub/main. No migraciones ni escrituras remotas Supabase; no cambios ni deploy Render. CI automático de este hito pendiente de resultado.
- Matriz ponderada sin cambios: 76,50%. La mejora semántica debe validarse por CI; no equivale a auditoría de lector de pantalla ni E2E visual.


## HITO 281 — consistencia de navegación para Crear una historia (2026-12-30)

- Cierre Hito 280: CI run 52807583203 y 52807593694 finalizaron SUCCESS. En ambos aprobaron instalación, reporte de auditoría, TypeScript estricto, pruebas de aplicación, ESLint y build de producción.
- Siguiente ajuste UI-first: se unificó el nombre de la pantalla Crear una historia en el encabezado contextual superior y en la navegación lateral con el h1 de la pantalla. Se mantiene el destino /dashboard?section=crear y el acceso móvil.
- Se agregaron aserciones de regresión para impedir que reaparezca el rótulo abreviado “Crear historia”.
- CI automático de los commits nuevos pendiente de resultado. Matriz ponderada conservada en 76,50%; sin incremento por consistencia de etiquetas aislada.
- Sin migraciones Supabase, escrituras remotas, cambios/deploy Render. Mejoras Futuras no se modifica.


## HITO 282 — conservar órdenes visibles ante fallos de filtrado (2026-12-30)

- Se corrigió un defecto de resiliencia en «Mis órdenes»: al iniciar una búsqueda o cambiar el filtro, la UI vaciaba la lista anterior antes de recibir respuesta. Si la API fallaba, el titular perdía temporalmente de vista sus órdenes aunque los datos anteriores seguían siendo válidos.
- La lista y la paginación ahora se reemplazan solo después de validar una respuesta HTTP y su estructura. Durante la consulta se conserva la vista vigente; ante error, se muestra el aviso y el reintento sin descartar las órdenes previas. El filtro aplicado solo cambia cuando la nueva respuesta se confirma.
- Implementación en `src/components/dashboard/OrderCollection.tsx`; regresión en `tests/dashboard-workspace.test.ts`.
- Commits: implementación `78701067455ace297e40c2b431eb6f2608539817`; prueba `9beee0f801da6d880c4568d3e41794e9a3c76dbc`.
- CI automático del Hito 282 pendiente de resultado. No se declara prueba visual E2E ni despliegue.
- Matriz ponderada sin incremento: 76,50%. No se cambia Supabase, no se realizan escrituras remotas de datos ni migraciones; Render permanece intacto y sin deploy. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no se modifica.


### Hito 282 — precisión del reintento y regresión adicional

- El reintento conserva exactamente los filtros que fallaron, sin sustituirlos por los filtros previos que siguen aplicados visualmente. `pendingFilter` y `pendingQuery` se limpian únicamente tras validar la respuesta correcta.
- Corrección de implementación `e4174f98931d32d7764b511b4846a01de16b6b81`; prueba adicional `0477f3acd2e62fdcfd16d09db53c74af937e3382`.
- CI automático de la corrección pendiente; no se declara cierre técnico hasta verificarlo.


### Hito 282 — ajuste del contrato de regresión

- Los primeros CI de Hito 282 detectaron que una aserción histórica de Hito 215 exigía vaciar la lista (`setLoadedOrders([])`), comportamiento que justamente se eliminó para preservar las órdenes ante errores. TypeScript pasó; la suite falló por esa expectativa obsoleta, no por un fallo de compilación.
- Se actualizó la aserción histórica para exigir que la lista no se vacíe y se mantuvo una prueba separada del reintento con filtros pendientes. Commit de prueba `a3e9ab6291167d92e505bd55a4ffef4fe527f13e`.
- CI automático posterior pendiente. Sin migraciones ni escrituras remotas; Render sin cambios/deploy.


### Hito 282 — cierre CI (2026-12-30)

- CI automático run `52816545571` terminó `success` en el commit de prueba `a3e9ab6291167d92e505bd55a4ffef4fe527f13e`. Job `app-checks`: instalación, auditoría informativa, TypeScript estricto, suite de aplicación, ESLint y build Next.js, todos `success`.
- La prueba histórica obsoleta del Hito 215 quedó actualizada para validar la conservación de órdenes. Hito 282 cerrado con CI verde; no hubo despliegue ni validación visual E2E.
- La matriz permanece en 76,50%; no se incrementa por una corrección acotada de resiliencia.


## HITO 283 — conservar conversaciones de soporte ante fallos de filtro (2026-12-30)

- Se detectó el mismo patrón de pérdida temporal de contexto en «Soporte»: al seleccionar otro filtro, el cliente vaciaba inmediatamente la lista de conversaciones. Si la consulta fallaba, también se vaciaban tickets, paginación y selección, aunque la vista anterior seguía siendo válida.
- La UI conserva las conversaciones actuales mientras consulta el filtro nuevo. Solo confirma el filtro después de una respuesta válida. Ante error, restaura el filtro previamente aplicado y conserva la lista, la selección y la paginación anteriores; se evita una segunda consulta redundante al restaurar el filtro.
- Implementación en `src/components/dashboard/SupportCenter.tsx`; regresión en `tests/dashboard-workspace.test.ts`.
- Commits: implementación `439efdb9e3399919ca5658f78699c6d54d3592f9`; prueba `4ad31c9712d320f3d711e1c49b88e180fec7c419`. CI automático posterior pendiente. No declarar el hito cerrado hasta verificar el resultado final.
- Sin cambios de API, permisos o persistencia. Sin migraciones Supabase, escrituras remotas de datos, cambios ni despliegues Render. Matriz ponderada conservada en 76,50%.


### Hito 283 — diagnóstico CI y ajuste de regresión (2026-12-30)

- Runs automáticos `52822978564` y `52822984284` terminaron `failure` en el paso de pruebas; TypeScript estricto había pasado. Logs descargados de ambos jobs identificaron una aserción sobre invalidación de peticiones del Centro de Soporte (`requestId.current+=1`).
- Se contrastó el código exacto del commit `439efdb9e3399919ca5658f78699c6d54d3592f9`: el cambio de filtro invalida la petición en curso y conserva la lista anterior. Se reforzó la prueba fuente `tests/support-center.test.ts` para comprobar explícitamente invalidación, conservación de conversaciones y rollback del filtro al último estado exitoso. Commit de prueba `1dfee890226f6ce46d9c968d2a0674412d96a2f5`.
- CI automático de esta corrección pendiente. Hito 283 no cerrado hasta que app-checks pase. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render. Matriz permanece 76,50%.


### Hito 283 — trazabilidad y precisión de aserciones CI (2026-12-30)

- Se verificó el checkout exacto del run `52824063841`: SHA `1dfee890226f6ce46d9c968d2a0674412d96a2f5`. Se descargó el log completo y se inspeccionó el blob Git del test en ese SHA (`cbd4a6171f5ed300976dd0554ca47a37b387f7c7`). El mensaje del runner atribuye la expresión `api.indexOf(".range(offset,offset+PAGE_SIZE)")` a la línea 152, pero la línea 152 del blob corresponde a otra aserción del componente; la atribución de línea/nombre de subprueba no es consistente con el archivo versionado.
- Se identificaron en el mismo test las comprobaciones de orden de búsqueda por asunto y categoría contra paginación. Se sustituyeron comparaciones de índices con cadenas exactas por aserciones regex que verifican explícitamente que cada filtro se aplica a la consulta y precede a `.range(offset,offset+PAGE_SIZE)`. La comprobación mantiene la exigencia de paginación y orden; no se eliminó ni relajó la cobertura funcional. Commit: `a1d22a44afde1e28cc3b623520e96f4e41b26d4a`.
- La ruta API revisada conserva filtros server-side antes de paginar y el rango acotado. No se modificó el endpoint ni la lógica de negocio. CI automático posterior pendiente. Hito 283 continúa abierto. Matriz ponderada 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


### Hito 283 — corrección final de aserciones de consulta (2026-12-30)

- El run `52825616397` terminó `failure`: 502 de 503 pruebas pasaron; falló la prueba `owner support center exposes accessible server-side status filters for every page`. El log completo identificó que la regex introducida esperaba el texto inexistente `query=query.ilike(...)`; el endpoint usa la API fluida `query=query.ilike(...)` expresada como asignación sin el prefijo textual `query=` dentro del método: `if(search.query)query=query.ilike(...)`. La aserción también se alineó con el patrón real de `query.eq(...)` para categoría.
- Se corrigieron las dos regex para localizar directamente las llamadas `.ilike(...)` y `.eq(...)`, manteniendo las verificaciones de existencia, paginación y orden de filtros. Commit: `e8d486102a4ca89e8864a1ec62a69d82904a56d9`.
- El fallo anterior no era de la lógica UI ni del endpoint, sino de las expresiones regulares de la prueba. CI automático posterior pendiente. Hito 283 permanece abierto. Matriz 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


### Hito 283 — aserciones de filtros y paginación (2026-12-30)

- El run automático `52826423269` falló en `app-checks`: 502/503 pruebas pasaron; falló la aserción de búsqueda por asunto del inbox administrativo. TypeScript y auditoría terminaron correctamente; ESLint y build quedaron omitidos por el fallo previo.
- Se inspeccionó el log completo y el código de `main`. La prueba ya comprobaba por separado la presencia exacta de la llamada `.ilike(...)`; la búsqueda regex adicional del prefijo `query.` resultó innecesariamente frágil. Se reemplazó por `indexOf` de la llamada fluida exacta, manteniendo la comprobación de que aparece antes de `.range(...)`. Se aplicó el mismo criterio a la categoría. No se eliminó ninguna aserción funcional ni se cambió el endpoint.
- Corrección en `tests/support-center.test.ts`, commit `a037a14bce699282fc43973180a33e9187eaaab4`. Esperar y verificar CI automático de este commit antes de cerrar Hito 283. Matriz ponderada sin cambios: 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


## HITO 284 — conservar la bandeja de Avisos ante fallos de filtro (2026-12-30)

- Se identificó un defecto independiente en «Avisos»: al alternar entre «Todos» y «Sin leer», `NotificationCenter` vaciaba inmediatamente los elementos y reiniciaba el cursor antes de confirmar la consulta. Si el servidor fallaba, la bandeja anterior desaparecía y la selección quedaba en un filtro cuyos resultados no se habían cargado.
- La UI ahora conserva los avisos, el total de no leídos y la paginación anterior mientras consulta. El filtro aplicado solo se confirma tras una respuesta válida; ante error se restaura el último filtro confirmado, se mantiene la bandeja anterior y se evita una consulta redundante durante el rollback. Se informa visualmente que el filtro está actualizándose mientras los avisos permanecen visibles.
- La API, el alcance por titular, la mutación de lectura individual/masiva y el contrato de paginación permanecen sin cambios. No se modifican datos ni esquema Supabase.
- Implementación: `src/components/dashboard/NotificationCenter.tsx`, commit `6667b164e153e9d5f02ad10955b30aef46fd14dc`. Regresión: `tests/notifications.test.ts`, commit `dcf4502e78871a19af03b284f3225c3020741e64`. La prueba exige conservación de la bandeja y del cursor, rollback del filtro y feedback de carga.
- CI automático de los commits de código/prueba pendiente de resultado. No se ejecutaron ni reintentaron workflows manualmente; no se declara TypeScript, suite, ESLint ni build aprobados hasta recibir evidencia del CI automático.
- Sin migraciones ni escrituras remotas Supabase; sin cambios ni despliegues Render. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto. Matriz ponderada sin cambios: 76,50%.


## HITO 284 — seguimiento de CI automático (2026-12-30)

- Run `52853761617` (checkout exacto `6667b164e153e9d5f02ad10955b30aef46fd14dc`) terminó `failure`: TypeScript pasó; la suite tuvo 2 fallos. Uno fue una aserción antigua de `notifications.test.ts` que aún esperaba el comportamiento previo a la prueba/cambio coordinado; el segundo fue la prueba de Soporte ya conocida del Hito 283. Este run antecede al commit de la prueba nueva.
- Run `52853767240` (checkout exacto `dcf4502e78871a19af03b284f3225c3020741e64`) terminó `failure`: TypeScript pasó; suite `503 passed / 1 failed`. Las dos pruebas nuevas de Avisos —conservación y rollback del filtro y actualización posterior a lectura confirmada— pasaron. El único fallo fue `owner support center exposes accessible server-side status filters for every page`.
- En el run 52853767240, el error TAP atribuye a `tests/support-center.test.ts:152` una expresión `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')`. Sin embargo, el archivo de prueba que corresponde al SHA efectivamente ejecutado `dcf4502e...` muestra en esa línea la aserción `owner.includes(...)` dentro de la prueba de filtros del titular; las expresiones `api.indexOf` aparecen en pruebas administrativas posteriores. Esta discordancia de atribución/source maps continúa sin reproducción aislada y no demuestra por sí sola una causa del código ni autoriza a alterar o debilitar cobertura.
- Por ello, Hito 284 queda implementado y sus pruebas específicas pasan, pero el cierre global queda pendiente del desbloqueo del fallo de Hito 283. No se realizaron reintentos ni despachos manuales. No se modificó código adicional por una causa no demostrada.
- No se tocaron Supabase ni Render. Matriz ponderada sin cambio: 76,50%. 


## DECISIÓN DE CONTINUIDAD — HITO 283 POSTERGADO Y COSTO CERO (2026-12-30)

- Por instrucción expresa del usuario, el Hito 283 queda postergado hasta la etapa de comercialización. No crear Codespaces, runners, máquinas ni servicios adicionales; no contratar planes ni consumir recursos que puedan generar cargos.
- La postergación no declara resuelto el problema de atribución TAP/source maps. La evidencia conocida del run `52853767240` sigue siendo `503 passed / 1 failed`; el único fallo reportado pertenece al test de Soporte del Hito 283. Las pruebas específicas de Avisos del Hito 284 pasaron, pero no hay CI global verde para el HEAD funcional.
- No se debe debilitar, omitir ni excluir la prueba fallida para forzar CI verde. No realizar reintentos o dispatch manual. Mantener 76,50% y no contabilizar la postergación como cierre funcional.
- Antes de seleccionar una nueva funcionalidad P0, la siguiente revisión debe comprobar si existe un corte independiente que pueda validarse sin ocultar el fallo global; si no puede obtenerse evidencia fiable de CI, mantenerlo explícitamente abierto. No tocar Supabase ni Render; Mejoras Futuras permanece de solo lectura.


## HITO 285 — evaluación de corte P0 independiente (2026-12-30)

- Se revisó `main` (`d508edc6ea440a8aff1d28acae1efc519db050b1`) y los cuatro documentos rectores. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se leyó únicamente como referencia y no se modificó.
- No se encontró un corte P0 de producto que pueda declararse seguro y cerrado con la evidencia disponible: el único CI global conocido del HEAD funcional (`52853767240`, checkout `dcf4502e78871a19af03b284f3225c3020741e64`) sigue `failure` con 503 pruebas aprobadas y 1 fallida. El paso de pruebas falla antes de ESLint y build, que aparecen omitidos. La discordancia TAP/source-map del test de Soporte no tiene causa raíz reproducida.
- Los workflows separados de validación de composición audiovisual no constituyen evidencia de regresión para una funcionalidad UI/P0 distinta y no justifican introducir cambios ajenos al bloqueo. No se modifica código ni se debilita, excluye o relaja ninguna prueba.
- Decisión: no inventar ni iniciar una funcionalidad P0 hasta que exista una vía de validación independiente, gratuita y fiable que no oculte el fallo global. Hito 283 continúa postergado hasta comercialización; Hito 284 permanece implementado, pero sin cierre global de CI.
- No se dispararon ni reintentaron workflows; no se crearon recursos de ejecución ni se incurrió en costos. Sin Supabase ni Render. Matriz ponderada sin evidencia nueva: **76,50%**.


## HITO 286 — revisión de CI automático y alternativas gratuitas (2026-12-30)

- Se releen desde `main` los cuatro documentos rectores. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece de solo lectura y no se modifica.
- HEAD inicial revisado: `e73e4911513ecc0b21dd6c07d26658b2fe5f2cdd` (continuación de registros documentales del Hito 285). No se encontraron nuevos runs de aplicación posteriores que sustituyan la evidencia de `52853767240` para el código funcional del Hito 284: sigue `failure` con 503 pruebas aprobadas y una fallida.
- Se inspeccionó `.github/workflows/preview-tests.yml`: el workflow automático de aplicación ya existente corre en `ubuntu-latest` para cambios `main` que coincidan con rutas configuradas, incluye `tests/**` y ejecuta typecheck, `npm run test:preview`, lint y build. Por tanto, existe una vía de CI automática sin crear Codespaces ni infraestructura propia, pero consume la cuota/minutos de GitHub Actions disponible en la cuenta; no se garantiza costo cero si se supera la cuota incluida. No se debe crear un workflow adicional ni ejecutar `workflow_dispatch` para aislar la prueba.
- Los workflows específicos (startup, visual composition y otros) solo validan sus rutas y contratos concretos; no reemplazan la suite de aplicación ni certifican una funcionalidad UI independiente. No se encontró una vía existente que valide aisladamente el test de Soporte sin ejecutar el conjunto que contiene el fallo. No se cambia filtro de rutas, no se excluye prueba y no se debilita cobertura.
- No hay corte P0 nuevo demostrable y validable de forma independiente. Se mantiene el bloqueo de avance funcional, Hito 283 postergado hasta comercialización, Hito 284 implementado pero sin CI global verde. Sin cambios de código, sin dispatch/retry, sin Codespaces, sin costos nuevos, sin Supabase ni Render.
- Matriz ponderada sin evidencia funcional nueva: **76,50%**.


## HITO 287 — revisión de CI automático, cuota y bloqueo P0 (2026-12-30)

- Se volvió a leer el conjunto rector vigente en `main`: Prompt Maestro V6, Historial Maestro, Mejoras Futuras (solo lectura) y Diseño UI/UX V3. HEAD revisado: `810fb22ca543a18c26c41b2d75d02341478b73fe`.
- El workflow existente `.github/workflows/preview-tests.yml` se activa automáticamente en push a `main` cuando cambian rutas de aplicación, componentes, APIs, pruebas o configuración incluidas en sus filtros. Ejecuta instalación, auditoría informativa, TypeScript, `test:preview`, ESLint y build; no se creó ni despachó ningún workflow.
- El último CI funcional disponible para el commit de pruebas `dcf4502e78871a19af03b284f3225c3020741e64` es el run `52853767240`, fallido. TypeScript e instalación pasaron; la suite registró 502 aprobadas y 1 fallida; ESLint y build quedaron omitidos. La falla sigue siendo la aserción de Centro de Soporte en `tests/support-center.test.ts:152`, con discordancia entre el texto TAP y el contenido/atribución de línea observados. No hay run posterior de app-checks que demuestre recuperación. Los runs posteriores sobre HEAD de documentación son solo Render keepalive y no validan la suite de aplicación.
- Se revisó la posibilidad de consultar uso/cuota de GitHub Actions por la API disponible; el conector no expone el endpoint de facturación/uso de minutos del repositorio (respuesta 400 no permitido). Por tanto, **no se puede certificar el saldo de minutos disponibles**. El workflow automático ya existente puede consumir minutos incluidos y no se garantiza que una ejecución adicional sea gratuita si se excede el cupo. No iniciar nuevas ejecuciones deliberadamente ni crear runners/Codespaces/recursos.
- Decisión P0: no se encontró un corte funcional independiente, derivado de los cuatro documentos, que pueda implementarse y cerrarse con seguridad mientras la suite global está bloqueada por el test de Soporte y sin saldo de cuota verificable. Mantener Hito 283 postergado hasta comercialización; preservar todas las pruebas y el bloqueo explícito. Próximo desbloqueo: retomar diagnóstico reproducible de Hito 283 cuando exista capacidad de ejecución autorizada y cuota/costo confirmados; luego revaluar el siguiente P0 UI-first desde evidencia actualizada.
- No se modificó código ni pruebas; no se disparó/reintentó CI; no se tocaron Supabase ni Render; no se modificó `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md`. Matriz ponderada sin cambios: **76,50%**.


## REGLA OPERATIVA PERMANENTE — ETAPAS EN ESPERA Y CONTINUIDAD SIN CICLOS REPETITIVOS

- Si una etapa, integración, prueba, despliegue o entrega no puede concretarse por costos, falta de cuota, permisos, límites técnicos o indisponibilidad actual de GitHub, Supabase o Render, se debe marcar **EN ESPERA** con su causa concreta, dependencia requerida, evidencia disponible y condición objetiva para reanudarla. No declarar la etapa completada ni simular validación.
- La etapa bloqueada permanece pendiente hasta que se contraten, habiliten o autoricen los servicios, cuotas, permisos o recursos necesarios. No contratar planes, habilitar cargos, crear recursos pagos ni realizar escrituras/despliegues remotos sin autorización expresa del usuario.
- **La espera de una etapa no detiene la construcción de InMemori 1.0.** Continuar inmediatamente con otras tareas P0 y, cuando no haya P0 independiente, con P1 que puedan implementarse y validarse con las capacidades y recursos ya disponibles, sin depender del servicio bloqueado. Priorizar cortes funcionales reales, seguros y con evidencia verificable; mantener el trabajo UI-first cuando corresponda.
- No repetir ciclos de inspección, diagnóstico o consulta que ya produjeron la misma evidencia. Reabrir una etapa en espera únicamente cuando exista un cambio material: servicio/cuota/permisos habilitados, nueva evidencia, modificación del código o del entorno, o autorización explícita. Registrar el motivo del reintento y qué cambió desde la última revisión.
- Mantener un registro breve de bloqueos y dependencias para evitar perder contexto; no convertir el bloqueo de una integración o de un test en una pausa global del proyecto. No debilitar, omitir ni falsear pruebas para sortear una limitación.
- La matriz ponderada solo aumenta cuando exista evidencia funcional verificable. Las tareas alternativas que no dependan del bloqueo deben continuar sin demoras innecesarias y con sus propias pruebas/evidencias.

## HITO 288 — Biblioteca personal: acción de primera historia desde estado vacío (2026-12-30)

- Se leyó el conjunto de cuatro documentos rectores vigente en `main`. El documento Mejoras Futuras se mantuvo como registro de propuestas/etapas pausadas y no fue modificado en este hito.
- Corte P1 independiente de Hito 283: mejorar el primer recorrido del usuario en la biblioteca personal. Cuando la API confirma `totalCount === 0` y no hay criterios activos, el estado vacío ahora ofrece la acción **Crear mi primera historia**, que lleva a la sección existente de creación `/dashboard?section=crear`. El texto conserva la propuesta inclusiva de historias de personas y mascotas.
- Si el resultado vacío proviene de una búsqueda o filtros activos, no aparece la acción de primera historia; se conserva el mensaje específico para ajustar criterios y la opción de restablecer filtros. No se mezclan ambos escenarios.
- Implementación en `src/components/dashboard/StoryCollection.tsx`: commit `e70b818fafa710fa58bf7f1d8de4294c76ef88a2`.
- Prueba de contrato añadida en `tests/dashboard-workspace.test.ts` para comprobar el enlace de creación en biblioteca realmente vacía y preservar el mensaje de resultados filtrados: commit `762aaf98e49d9fe194f46a9b3ea7ca15d574d108`.
- Verificación disponible: revisión estática del cambio y de la separación entre biblioteca vacía y búsqueda sin resultados. La consulta de ejecuciones automáticas asociadas al commit de pruebas no devolvió runs; por tanto, **la prueba nueva no está ejecutada y CI de Hito 288 queda SIN CONFIRMAR**. No se afirma que TypeScript, suite, ESLint o build hayan pasado. Se conserva como referencia el último CI global conocido fallido del Hito 287 (502 aprobadas/1 fallida en Centro de Soporte), sin repetir el diagnóstico ni alterar esa cobertura.
- No se despachó ni reintentó workflow manualmente. No se crearon runners/Codespaces ni recursos pagos. No hubo escrituras/migraciones de Supabase ni cambios/despliegues de Render. Hito 283 y las demás etapas condicionadas permanecen **EN ESPERA**.
- La matriz ponderada no cambia: UI 85×15%=12,75; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70×10%=7,00; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total **76,50%**. No se aumenta el avance hasta contar con ejecución de pruebas y evidencia funcional suficiente.


## HITO 289 — verificación de CI 52874819228 y bloqueo reproducible pendiente (2026-12-30)

- Se consultó el resultado final del workflow automático existente `52874819228` (job `163688921075`): **failure**. Instalación, auditoría informativa y TypeScript estricto finalizaron correctamente. La suite terminó con **504 aprobadas y 1 fallida** (505 tests contabilizados); ESLint y build Next.js quedaron omitidos por el fallo previo.
- La única falla reportada es `owner support center exposes accessible server-side status filters for every page`, TAP en `tests/support-center.test.ts:142:1`, que atribuye la aserción a `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')` en línea 152.
- Se inspeccionó el log completo y se contrastó el checkout exacto del run (commit de pruebas `762aaf98e49d9fe194f46a9b3ea7ca15d574d108`) con el archivo versionado `tests/support-center.test.ts`: la prueba correspondiente contiene aserciones sobre el componente propietario `SupportCenter.tsx` y **no contiene** la expresión `api.indexOf` informada por TAP. El código del componente en ese checkout tampoco aporta evidencia de que esa aserción exista. Por tanto, el fallo vuelve a mostrar una discordancia entre la aserción ejecutada/atribuida y el source versionado; no demuestra un defecto funcional real en los filtros.
- No se cambió ni debilitó la prueba, ni se modificó la funcionalidad de Soporte: hacerlo sin reproducir la causa violaría la cobertura. La discrepancia coincide con el bloqueo de source maps/TAP ya registrado en Hito 283, que continúa **EN ESPERA** hasta comercialización y disponibilidad del runner/entorno exacto autorizado. No se reintentó ni despachó workflow.
- La prueba de Hito 288 de la biblioteca personal forma parte de la suite que reportó 504 aprobadas; el run no permite certificar ESLint ni build, porque esos pasos se omitieron. No se eleva el porcentaje ni se declara CI global verde.
- Se releen los cuatro documentos rectores en `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto y las etapas pausadas no se reabren. Sin costos/recursos nuevos, sin escrituras Supabase, migraciones, cambios ni despliegues Render.
- Matriz ponderada conservada: UI 85×15%=12,75; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70×10%=7,00; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total **76,50%**.


## HITO 290 — corte UI-first identificado y condicionado por cuota de CI (2026-12-30)

- Se consultaron los cuatro documentos rectores vigentes de `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se mantuvo en modo lectura; Hito 283 y PAU-002/PAU-003 siguen **EN ESPERA**.
- Revisión de la navegación autenticada: el menú lateral de escritorio incluye siete secciones (Resumen, Avisos, Órdenes, Crear, Historias, Cuenta y Soporte), pero la navegación fija móvil solo ofrece cinco accesos (Inicio, Historias, Órdenes, Crear y Avisos). Por ello, Cuenta y Soporte no tienen un acceso directo equivalente desde la navegación móvil. Se identifica como corte **P1 UI-first**: completar los accesos móviles a Cuenta y Soporte, conservar estados `aria-current`, objetivos táctiles y desplazamiento horizontal accesible, y ampliar `tests/dashboard-workspace.test.ts` para verificar ambos destinos y sus etiquetas.
- La implementación no se escribe todavía en `main`: el workflow automático `preview-tests.yml` incluye `src/app/dashboard/**`, `src/components/dashboard/**` y `tests/**` en sus filtros `push`. Cualquier commit que implemente el corte dispararía una suite de GitHub Actions. La disponibilidad de cuota/minutos no está verificada y el registro PAU-002 establece que no se debe iniciar trabajo que pueda generar cargos mientras ese dato siga sin confirmar. No se vuelve a consultar el endpoint ya identificado como no permitido, no se despacha ni reintenta ningún workflow y no se asume que la ejecución sea gratuita.
- Se mantiene el corte P1 documentado como **EN ESPERA por riesgo de costo de CI**, con condición de reanudación: cuota/uso de GitHub Actions verificable y suficiente, o autorización explícita del usuario sobre el presupuesto; después, implementar y ejecutar la suite existente sin reducir cobertura. Esta espera no reabre Hito 283 ni altera las demás pausas.
- Evidencia de CI disponible al iniciar el hito: run `52874819228` finalizó **failure**, con 504 pruebas aprobadas y 1 fallida por la discordancia TAP/source maps de Centro de Soporte ya registrada en Hito 289. No hubo una nueva ejecución de CI en Hito 290, porque no se realizó ningún commit de código ni se despachó workflow. ESLint/build no se consideran aprobados.
- No se hicieron escrituras ni migraciones Supabase, cambios/despliegues Render, ni operaciones que creen recursos pagos. No se modificó código de producto ni pruebas en este hito; no se atribuye una entrega funcional inexistente.
- Matriz ponderada sin cambios: UI 85×15%=12,75; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70×10%=7,00; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total **76,50%**. No se aumenta el avance por una oportunidad identificada pero no implementada.


## HITO 291 — biblioteca sin conexión: lenguaje inclusivo y avance ponderado (2026-12-30)

- Se releen los cuatro documentos rectores de `main`; Mejoras Futuras permanece como documento de planificación/etapas pausadas y no se modifica.
- Mejora UI pequeña, real y localizada en `src/app/offline/page.tsx`: se reemplaza el rótulo impropio **“Cementerio sin conexión”** por **“Historias disponibles sin conexión”**, coherente con el alcance de InMemori (personas y mascotas, vida e historias, no solo fallecimiento). La descripción aclara que las copias permanecen en el dispositivo y no modifican las historias originales.
- Commit funcional: `1839a635ca6f776284befe63814944b8a099d792`. Se conserva la lógica de `OfflineLibrary`; no se modifican datos, permisos ni almacenamiento remoto.
- Validación: comparación estática del diff y lectura de la página y del componente existente. No se ejecutó suite local ni CI de aplicación. El archivo `src/app/offline/page.tsx` no coincide con los filtros de rutas de `preview-tests.yml` ni `public-visual.yml`; por tanto, este cambio no requiere despachar esos workflows. El workflow general `render-keepalive.yml` sí se activa con cada push a `main`; se consultará su resultado, sin cambios ni despliegues Render.
- Se corrige el criterio de avance: **cada mejora funcional o de experiencia realmente implementada y respaldada por evidencia se contabiliza proporcionalmente**, aunque queden tareas pendientes. No se exige cerrar un área completa para reconocer un avance parcial. Las tareas futuras siguen registradas y se ejecutarán conforme a la autorización y al alcance del Prompt de Mejoras Futuras; su existencia no congela el porcentaje de InMemori 1.0.
- Recalculo incremental por el ajuste UI verificado: UI pasa de 85,0% a 85,1%; contribución UI = 85,1 × 15% = 12,765. Las demás contribuciones se mantienen en 63,75. Total = 76,515%, redondeado a **76,52%**. Incremento acreditado: **+0,02 puntos porcentuales** (redondeo a dos decimales).
- Hito 283 y el corte de navegación móvil de Hito 290 permanecen **EN ESPERA** por sus dependencias registradas; no bloquean otros cortes independientes. No se hicieron escrituras/migraciones Supabase, cambios/despliegues Render, ni operaciones pagas. No se despacharon workflows manualmente.


- Cierre de automatización posterior al push funcional: el único run asociado al commit `1839a635ca6f776284befe63814944b8a099d792` fue Render keepalive `52877732497` y terminó **cancelled**. No fue el workflow de pruebas de aplicación y no valida typecheck, tests, lint ni build. El commit documental `a373f559751a56a2bda7722c6250922c7fb4dc7b` no tiene runs asociados. Por ello, la mejora queda verificada por revisión estática del cambio; la suite de aplicación permanece **SIN EJECUTAR** en este hito.


## HITO 292 — recuperación de contraseña: mensajes de validación locales (2026-12-30)

- Se releen los cuatro documentos rectores de `main`. El documento `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece en solo lectura y no se modifica.
- Se detecta un defecto concreto en `src/components/auth/PasswordRecoveryForm.tsx`: las validaciones locales lanzaban mensajes específicos (correo inválido, contraseña menor a 8 caracteres, confirmación distinta), pero el bloque `catch` los descartaba y mostraba siempre un error genérico. Esto impedía que el usuario supiera qué corregir.
- Corrección implementada: se conservan y muestran únicamente esos tres mensajes locales permitidos; los errores de Supabase/enlace/servicio continúan usando el mensaje genérico para no exponer detalles internos ni facilitar enumeración de cuentas. No se alteró la solicitud de recuperación, la actualización de contraseña, el callback ni las reglas de autenticación.
- Commit funcional en `main`: `809334d6f2e763759e62549bea0bcfb1676d1d94`.
- Impacto: mejora funcional de experiencia y claridad del flujo de recuperación de cuenta. UI ponderada pasa de 85,1% a 85,2%; contribución UI = 85,2 × 15% = 12,78. Las otras contribuciones suman 63,75. Total = **76,53%** (desde 76,52%, +0,01 puntos porcentuales redondeados). La variación incremental no depende de cerrar todo el módulo de autenticación.
- Workflows revisados antes del commit: `preview-tests.yml` contempla `src/components/auth/AuthForm.tsx`, rutas login/register y `tests/**`, pero no `src/components/auth/PasswordRecoveryForm.tsx`; `public-visual.yml` tampoco incluye esta ruta. El cambio no modifica tests ni reduce cobertura. No se despachó ningún workflow manualmente.
- Validación realizada: lectura del componente antes/después y verificación del bloque `catch` integrado. No se ejecutó la suite local, TypeScript, ESLint ni build; no se declara CI verde. La consulta inicial de runs para el commit no devolvió ejecuciones asociadas; no se infiere aprobación de CI.
- No hubo escrituras/migraciones Supabase, cambios/despliegues Render, ni operaciones pagas. Hito 283 y la navegación móvil de Hito 290 permanecen **EN ESPERA** y no bloquearon este trabajo independiente.


## HITO 293 — consentimiento de estado vital: confirmación posterior y aislamiento entre historias (2026-12-30)

- Se releen los cuatro documentos rectores de `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto y en solo lectura.
- Se inspecciona el defecto real en `src/components/memorials/LifeStatusPublicationConsent.tsx` y su endpoint `src/app/api/memorials/[id]/life-status-publication/route.ts`. El servidor ya devuelve el estado confirmado al registrar/revocar el consentimiento, pero el cliente ignoraba ese resultado y llamaba a una lectura cuyo fallo se capturaba internamente; aun si la lectura fallaba, el componente mostraba “Consentimiento registrado/revocado”. Además, al cambiar `memorialId`, una respuesta tardía de la historia anterior podía actualizar el estado visual de la historia nueva.
- Corrección funcional: la mutación ahora vuelve a consultar el consentimiento y solo muestra éxito cuando la lectura posterior confirma el valor esperado. Si la confirmación no puede verificarse, se conserva un mensaje de error y no se anuncia éxito. Las respuestas tardías de otra historia se descartan mediante comparación del identificador objetivo; al cambiar de historia se limpia el estado, el aviso y el error anteriores. No se cambia el endpoint, el contrato de consentimiento, la autorización, ni la política de privacidad por defecto.
- Commit funcional en `main`: `19554c4797d6783e8a30ad76c60ab9c2a5ffdd7d`. El archivo se vuelve a leer desde `main` y se verifica el contenido integrado.
- Workflows revisados antes del commit: `.github/workflows/preview-tests.yml` no incluye `src/components/memorials/LifeStatusPublicationConsent.tsx` en sus filtros; `.github/workflows/public-visual.yml` tampoco. No se modifican pruebas ni se reduce cobertura. `render-keepalive.yml` se activa por cualquier push a `main`, pero no es una prueba de aplicación ni un despliegue. La consulta de runs del commit funcional no devolvió ejecuciones asociadas al momento de la verificación.
- Validación: inspección estática del defecto, revisión del endpoint y del componente corregido, y lectura posterior del archivo versionado. No se ejecutaron tests, TypeScript, ESLint ni build; no se declara CI verde. La suite global conserva como último antecedente el fallo de Centro de Soporte documentado en hitos anteriores; Hito 283 sigue **EN ESPERA** y no se vuelve a diagnosticar. Hito 290 continúa **EN ESPERA** por el riesgo de cuota de CI.
- Sin operaciones pagas, sin escrituras/migraciones Supabase, sin cambios ni despliegues Render y sin dispatch/retry/cancel manual de workflows.
- Recalculo ponderado proporcional al corte de privacidad/confirmación: Auth/privacidad pasa de 70,0% a 70,1%, con peso 10%; contribución = 7,01. UI 85,2×15%=12,78; Historias 85×20%=17,00; Administración 85×15%=12,75; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total = **76,54%** (desde 76,53%, +0,01 puntos porcentuales). El incremento reconoce la corrección localizada y verificada; no implica que el módulo de privacidad esté completo.


## HITO 294 — aislamiento de galerías privadas al cambiar de historia (2026-12-30)

- Se releen los cuatro documentos rectores desde `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se conserva intacto y en solo lectura.
- Defecto real inspeccionado en `src/components/memorials/PaidMemorialPhotoGallery.tsx`: al reutilizar el componente para otro `memorialId`, el estado `gallery` mantenía las fotografías privadas de la historia anterior hasta que finalizara la lectura siguiente. Además, no existía control de secuencia para lecturas concurrentes, de modo que una respuesta demorada de la historia anterior podía sobrescribir la galería actual. Las operaciones pendientes de carga, orden, eliminación y restauración también podían actualizar feedback/estado visual después de cambiar el contexto.
- Corrección: cada cambio de historia invalida lecturas y operaciones visuales anteriores, limpia inmediatamente galería, preview restaurada, consentimiento de restauración, busy y mensajes; las lecturas solo pueden aplicar resultados si conservan el identificador de solicitud vigente. Las operaciones asíncronas capturan el contexto y descartan resultados/errores tardíos de otra historia. Se conserva el comportamiento existente de mantener fotos verificadas durante fallos transitorios de refresh dentro de la misma historia; solo se limpia al cambiar de contexto o ante respuestas 401/403/404.
- No se cambió el endpoint, permisos, almacenamiento, bucket, política de fotos ni datos Supabase. No se modificaron ni eliminaron pruebas. El archivo existente `tests/paid-photo-validation.test.ts` conserva su SHA `b49f75259195fa19b958fa1cf876870126703ef2`.
- Commit funcional en `main`: `c2af618c2de49adf514acc8d57c4c478199949cd`. Lectura posterior del archivo versionado confirma los guards de solicitud/contexto, la limpieza al cambiar de historia y la revocación del preview anterior.
- Se inspeccionaron los filtros de todos los workflows de `.github/workflows/` antes del commit. La ruta `src/components/memorials/PaidMemorialPhotoGallery.tsx` está incluida en `preview-tests.yml`, por lo que se activó automáticamente el run `52881484155` (run #2383); no se despachó manualmente ni se canceló. `public-visual.yml` no incluye esta ruta. `render-keepalive.yml` se activa en cada push a `main` y solo emite tráfico HTTP de keepalive; no se cambió ni desplegó Render.
- Resultado CI run `52881484155`, job `163711041436`: TypeScript strict **SUCCESS**; suite `test:preview` **FAILURE**, 504/505 pruebas pasan y 1 falla: `owner support center exposes accessible server-side status filters for every page`, en `tests/support-center.test.ts:142`, con la discrepancia TAP/source-map `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')`. Es el fallo recurrente ya registrado, ajeno a la galería y sin evidencia de regresión causada por este cambio. ESLint y build quedaron **SKIPPED** por el fallo de la suite. No se debilitó cobertura ni se reintentó el workflow.
- Sin operaciones pagas iniciadas intencionalmente, sin escrituras/migraciones Supabase y sin cambios/despliegues Render. Hito 283 y Hito 290 siguen **EN ESPERA**.
- Recalculo ponderado: Multimedia/workers sube de 65,0% a 65,1% (peso 10%; aporte 6,51 en vez de 6,50), por corrección de aislamiento de contenido privado y respuestas asíncronas en galería. Se mantienen UI 85,2×15%=12,78; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70,1×10%=7,01; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Infraestructura 70×10%=7,00. Total = **76,55%** desde 76,54% (+0,01 puntos porcentuales). El incremento es acotado al corte funcional verificado, no certifica la finalización del módulo de multimedia.

## REQUISITO PERMANENTE — Canva como complemento de diseño y construcción de InMemori (2026-12-30)

Canva queda incorporado como herramienta complementaria obligatoria del flujo de construcción de InMemori, junto con GitHub, Render, Supabase, Figma, Context7 y los demás complementos disponibles y pertinentes.

1. **Uso proactivo y práctico:** antes de resolver tareas de identidad visual, comunicación, contenido gráfico, presentaciones, piezas de lanzamiento, material comercial, documentación visual o recursos de experiencia de usuario, evaluar y utilizar Canva cuando aporte valor real. No limitarse a mencionar que está disponible.
2. **Entregables editables:** cuando corresponda, crear o actualizar diseños editables en Canva (por ejemplo, presentaciones, piezas para redes, flyers, material comercial, guías visuales y recursos de marca), manteniendo coherencia con la identidad oficial de InMemori y sus lineamientos vigentes.
3. **Diseño de producto:** utilizar Canva como complemento para explorar y producir recursos visuales de apoyo; no sustituye la implementación funcional en el repositorio ni la validación de UI en el producto. Los diseños aprobados deben traducirse a componentes reales y accesibles en la aplicación cuando el alcance lo requiera.
4. **Identidad y consistencia:** respetar el nombre InMemori, el enfoque inclusivo de personas y mascotas, la paleta, tipografías, logotipo, tono y reglas de privacidad vigentes. No inventar métricas, testimonios, alianzas, resultados ni afirmaciones comerciales.
5. **Integración con el flujo técnico:** consultar Canva y los demás complementos conectados cuando sean pertinentes; registrar en el Historial Maestro qué se utilizó, para qué, el enlace/identificador del diseño generado o actualizado y el resultado verificable. No afirmar que se creó o modificó un diseño si la herramienta no confirmó la operación.
6. **Permisos y costos:** no comprar recursos, activar planes, publicar contenido, compartir diseños externamente ni realizar acciones con costo o impacto público sin autorización explícita. Preferir recursos incluidos y operaciones reversibles.
7. **Criterio de calidad:** Canva es un complemento de construcción, no un sustituto de investigación, pruebas, accesibilidad, responsive real, seguridad ni evidencia funcional. No aumentar el porcentaje ponderado de InMemori por crear un diseño aislado; contabilizar avances solo cuando exista mejora real integrada y verificable en el producto o en un entregable comprometido del hito.


## HITO 295 — robustez del cierre de sesión

Al implementar el cierre de sesión, contemplar tanto errores retornados por el proveedor de autenticación como rechazos de red/promesas. Todo estado de carga debe restablecerse en un bloque de finalización garantizado; los errores deben mostrarse mediante feedback accesible y sin exponer mensajes internos. La navegación posterior al cierre solo se realiza tras confirmación de éxito. Mantener las pruebas existentes y revisar los filtros de workflows antes de tocar rutas; no asumir cuota gratuita de Actions ni ejecutar workflows manualmente.


## HITO 296 — no habilitar una nueva solicitud de eliminación si no se pudo verificar el estado previo

En la interfaz de privacidad, el formulario para crear una solicitud nueva solo se muestra después de que la consulta autenticada al estado actual haya respondido correctamente. Si la consulta falla, mostrar el error, explicar que no se habilita el alta para evitar duplicados y ofrecer reintento explícito. No interpretar un error de lectura como ausencia de solicitudes. Mantener la API y sus controles de unicidad como autoridad final; no hacer escrituras remotas adicionales.


## HITO 297 — contador fiel al vencimiento de enlaces privados de exportación

Al preparar la exportación de datos, registrar `mediaDownloadLinksGeneratedAt` antes de iniciar la firma de los enlaces multimedia y calcular el vencimiento visual desde ese instante, no desde `generatedAt` posterior a la firma. El contador puede adelantarse conservadoramente unos instantes, pero nunca debe anunciar una vigencia mayor que la concedida por Storage. Mantener compatibilidad segura: si falta la marca temporal específica o no es válida, no mostrar un contador de vigencia. No cambiar el TTL, los permisos, ni las operaciones de almacenamiento.


## HITO 298 — identidad visual y portada editorial para personas y mascotas

- Se establece como dirección visual de la marca el símbolo de infinito con huella, acompañado por la palabra InMemori y la firma «Personas · Mascotas · Historias». Mantener la paleta marfil, verde salvia/bosque y bronce definida en este documento.
- La portada debe combinar una propuesta emocional con fotografías representativas tanto de personas como de mascotas, sin desplazar los CTA principales ni dificultar la lectura en móvil. Las imágenes deben tener texto alternativo descriptivo, recorte controlado, superposición suficiente para legibilidad y movimiento moderado con respeto a `prefers-reduced-motion`.
- Canva se utiliza como complemento de diseño editable y referencia visual; su entrega no sustituye la implementación, pruebas de accesibilidad, responsive ni validación de la plataforma real.


## HITO 299 — experiencia de navegación pública responsive

La portada pública debe ofrecer una navegación directa y accesible también en móvil/tablet: barra inferior fija con Inicio, Crear y Planes hasta 1023 px; estado actual semántico; safe-area inset; contenido con espacio inferior suficiente; menú completo accesible y CTA sin recortes. Reducir las alturas mínimas de escritorio heredadas en el hero móvil y adaptar botones a ancho disponible. Validar al menos 390, 625 y 1440 px con Playwright, incluyendo interacción y estado activo. Mantener identidad visual inclusiva (personas y mascotas), contraste, foco visible y `prefers-reduced-motion`. Registrar con precisión los workflows activados por filtros de rutas. No modificar Render ni desplegar sin autorización específica.


## HITO 300 — dashboard de usuario y centro de administración

- En el dashboard autenticado, identificar de forma persistente la sección activa también en móvil/tablet, con el nombre derivado de la sección validada por la ruta. No inferir estados de cuenta ni permisos.
- En el Centro de Administración, presentar título, grupo de navegación y alcance de acceso efectivo (operativo/global) en la cabecera de cada sección. Mostrar un resumen compacto de órdenes, pagos verificados, historias y usuarios usando exclusivamente métricas del endpoint administrativo existente. Durante carga o ausencia de dato, usar estado neutral; no presentar cero como resultado confirmado.
- Mantener paneles editoriales, jerarquía responsive, contraste, foco visible, objetivos táctiles y movimiento reducido. Conservar rutas, autenticación, permisos, gates y lógica de negocio existentes.
- Añadir pruebas de contrato para el contexto de sección móvil y para el alcance/indicadores administrativos. No introducir APIs, tablas, migraciones, dependencias, escrituras Supabase ni cambios Render.


### Hito 301 — navegación administrativa móvil y contratos de navegación
- En el cajón móvil de administración, mostrar de forma persistente y accesible la sección activa (etiqueta visible y `aria-live="polite"`), manteniendo `aria-current`, cierre del diálogo y foco restaurado. La selección se deriva del grupo/ítem ya autorizado; no añade permisos ni llamadas de datos.
- Corregir la prueba de contrato de encabezado administrativo para que refleje el rótulo actual «InMemori · Centro de Administración» (no el texto anterior), sin debilitar las aserciones sobre indicadores, logística, directorio, permisos y auditoría.
- Corregir el test visual de navegación pública para resolver «Planes» dentro del menú móvil cuando el viewport es menor a 1280 px; evita colisión con la navegación rápida que comparte el mismo nombre accesible.
- Evidencia CI de partida Hito 300: Preview #2386 falló en 2 tests (contrato de rótulo administrativo obsoleto y fallo con atribución TAP/source-map inconsistente: el nombre reportado no corresponde al assert de la línea 152). Public visual #25 falló por selector global ambiguo de «Planes». No reintentar manualmente.
- Sin cambios Supabase, Render ni dependencias. El incremento de progreso se calculará tras verificar el commit y los nuevos checks.


### Hito 302 — orientación de progreso en dashboard y administración
- Dashboard personal: junto al nombre de la sección validada por la ruta, indicar «Sección N de 7» y una guía visual segmentada no interactiva. La posición se deriva de la lista cerrada sectionIds; no crea navegación alternativa ni almacena estado.
- Centro de Administración: mostrar «Sección N de M» en la cabecera y en el estado contextual del menú móvil. N y M se calculan exclusivamente desde los grupos/ítems autorizados ya renderizados; no se agregan permisos, rutas ni consultas.
- Mantener accesibilidad: el texto numérico comunica el contexto; los segmentos decorativos quedan ocultos a lectores de pantalla. Mantener aria-live en la sección actual del cajón.
- Añadir pruebas de contrato para dashboard y administración. No cambiar lógica de negocio, datos, autenticación ni pagos.
- Hito 301 CI: Preview #2387 ejecutó TypeScript estricto con SUCCESS y 506/507 pruebas; un único fallo recurrente en Support Center (TAP/source-map). Public visual #26 SUCCESS. No se reintentó manualmente.
- La publicación Hito 302 fue autorizada expresamente aunque el CI automático consuma minutos y eventualmente genere cargos; no comprar planes ni contratar servicios.


### Hito 303 — acciones directas del dashboard y corrección del contrato TypeScript
- Dashboard personal: la portada incorpora una segunda acción visible «Ver mis historias» junto a «Crear una historia», enlazadas a las secciones existentes. La composición adapta el ancho en móvil/escritorio y conserva foco visible; no crea rutas, consultas ni estados nuevos.
- Calidad: se corrige el test de Hito 302 que referenciaba `adminConsole` sin declararlo. La prueba ahora lee explícitamente el componente administrativo desde el repositorio; se añade contrato para confirmar que el contador usa únicamente los grupos/ítems visibles y autorizados.
- CI de Hito 302: Preview #2388 FAILURE en TypeScript estricto por TS2304 en tests/admin-console.test.ts (variable adminConsole no declarada); tests, ESLint y build omitidos. Public visual #27 SUCCESS en navegación/contraste a tres anchos. Render keepalive #439 seguía in_progress al último sondeo; no se declara resultado.
- No se alteran roles, permisos, APIs, datos, pagos ni lógica Supabase. No hay cambios Render ni despliegue. Se revisaron los filtros: dashboard y tests activan preview-tests; dashboard activa public-visual; push a main activa keepalive HTTP. No se despachó ni reintentó ningún workflow.
- Validación local no disponible en esta sesión. El nuevo CI automático deberá verificar TypeScript, pruebas, lint y build; no se anticipan resultados.


### Hito 304 — corrección del contrato de lectura y anuncio accesible de sección activa
- Corregir exclusivamente la referencia TypeScript no definida `read()` en `tests/dashboard-workspace.test.ts`, usando `readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8")`; conservar la prueba y todas sus aserciones.
- En el contexto de sección activa del dashboard móvil, añadir `aria-live="polite"` y `aria-atomic="true"` para anunciar cambios de sección a tecnologías asistivas. Mantener la etiqueta visible, navegación existente, permisos, rutas y comportamiento de datos.
- Añadir/ajustar prueba de contrato para ambas condiciones. No reducir cobertura, cambiar lógica de negocio ni añadir dependencias.
- No modificar Supabase, Render ni desplegar. Verificar el CI automático originado por los commits; no iniciar ni reintentar workflows manualmente. El porcentaje ponderado solo cambia cuando la evidencia del cambio funcional y de calidad esté disponible.


### Hito 304 — verificación automática y condición de cierre (2026-12-31)
- La referencia TS2304 demostrada en `tests/dashboard-workspace.test.ts` fue corregida en main: la prueba lee explícitamente `src/app/dashboard/page.tsx` mediante `readFileSync(join(process.cwd(), ...), "utf8")`, sin retirar ni relajar aserciones. Preview #2390 y #2391 registran **TypeScript strict SUCCESS**.
- Mejora P0 UI-first integrada: el contexto móvil «Sección actual» del dashboard incorpora `aria-live="polite"` y `aria-atomic="true"`; el contrato conserva comprobación explícita de ambos atributos.
- Preview #2391 (run 52945412830, SHA `252a542688d98121b5d95e63e906ddef17db3df0`) terminó FAILURE en pruebas: **510 aprobadas y 1 fallida**. El log muestra una aserción estática `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')` asociada a Support Center, con atribución TAP/source-map a una línea que no coincide con el bloque de búsqueda de asuntos en el archivo fuente recuperado. No se elimina cobertura ni se declara causa raíz sin reproducción demostrable. ESLint y build quedaron omitidos por el fallo de tests.
- Preview #2390 (run 52945404177, SHA `970c3978f2e53c14e8c58880dbbea6311cef0f34`) también pasó TypeScript y falló tests (**509 aprobadas, 2 fallidas**); el nuevo commit de UI reduce a una la falla, sin que eso equivalga a suite verde.
- Public visual #29 (run 52945412893) terminó SUCCESS. Public visual #28 (run 52945184687) también SUCCESS. Render Keepalive #440 terminó CANCELLED. No se cambió Render, no se desplegó y no se modificó Supabase.
- **Cierre condicionado:** mantener Hito 304 abierto hasta aclarar/corregir la falla restante sin reducir cobertura y obtener CI completo. El porcentaje ponderado se mantiene en **76,67%**; no sumar progreso de calidad hasta que las pruebas, lint y build estén validados.


### Hito 304 — diagnóstico reproducible de la suite (2026-12-31)
- El log completo del job #2391 confirma TypeScript SUCCESS y un fallo dentro de la suite (510/511). El reporte atribuye el fallo al contrato del Centro de Soporte, pero la expresión y la línea reportadas no coinciden con el contenido versionado de `tests/support-center.test.ts` en el SHA ejecutado; el endpoint de administración en ese mismo SHA sí contiene el filtro `.ilike("subject",buildSupportSubjectPattern(search.query))` antes de `.range(...)`.
- No hay evidencia suficiente para corregir el endpoint ni para reducir aserciones. Se añade al workflow `preview-tests.yml` una ejecución focalizada `npm run test:support-center` antes de la suite completa. La prueba focalizada conserva intacto el archivo de tests y se ejecuta también la suite completa; el objetivo es separar un fallo funcional reproducible de un problema de interacción/atribución del runner.
- El siguiente CI automático sobre `main` deberá mostrar por separado el resultado focalizado y el de la suite integral. Hasta disponer de esa evidencia, Hito 304 sigue abierto y el avance ponderado permanece en **76,67%**. No se modificó Render ni Supabase y no se desplegó.


### Hito 304 — causa raíz reproducida y corrección de paginación (2026-12-31)
- La ejecución focalizada automática #2392 (run 52948238361) reprodujo el fallo en `npm run test:support-center`: 19/20 pruebas aprobadas. El log presenta una expresión `api.indexOf(...)` y una ubicación de línea que no corresponden al código fuente; al comparar el test exacto y `SupportCenter.tsx` en el SHA ejecutado, la aserción efectiva de la prueba «owner support center exposes accessible server-side status filters for every page» exigía `setNextOffset(0)` dentro de `changeFilter`, pero la implementación no reiniciaba explícitamente el cursor al cambiar el filtro.
- Causa funcional demostrada: el filtro nuevo sí solicita su primera página con `offset=0`, pero el cursor anterior permanecía en estado hasta que la respuesta llegaba. Se corrige `changeFilter` para invalidar la petición en curso y restablecer inmediatamente `nextOffset` a cero antes de aplicar el nuevo filtro. No se cambia la API, no se eliminan pruebas y no se reduce cobertura.
- El workflow mantiene la prueba focalizada antes de la suite completa. El siguiente CI automático debe confirmar el test focalizado y la suite; TypeScript había pasado en el run #2392, pero la prueba focalizada falló antes del parche, por lo que no se declara CI verde.
- Estado Hito 304: abierto hasta obtener tests completos, ESLint y build exitosos. Porcentaje ponderado: **76,67%**. No se modificó Render ni Supabase y no se desplegó.


### Hito 304 — parche de reinicio del cursor confirmado en main (2026-12-31)
- En el commit `8511b9573aa3798d4e0125f3ef938d729a7e3496` se registró el diagnóstico y la actualización documental, pero la inspección del diff posterior confirmó que el cambio de código no quedó incluido en ese commit. No atribuirle una corrección funcional que todavía no estaba presente.
- Se incorpora ahora en `SupportCenter.tsx` el reinicio explícito `setNextOffset(0)` dentro de `changeFilter`, junto con la invalidación de la solicitud en curso. Esto satisface la condición ya existente del test, mantiene el contenido anterior visible y asegura que la paginación comience desde cero al cambiar el filtro.
- El test focalizado `npm run test:support-center` debe pasar en el siguiente CI automático. No se retira ni modifica ninguna aserción. El Hito permanece abierto y el porcentaje se conserva en **76,67%** hasta verificar la suite, ESLint y build.

### Hito 304 — verificación CI y mejora P0 de estado vacío de notificaciones (2026-12-31)
- Preview #2393 (run 52948505759), sobre main 8ab4cfba751c48b4ed5cc765c7527b0548feadf8, terminó SUCCESS. TypeScript estricto, test focalizado Support Center, suite completa, ESLint y build de producción Next.js finalizaron correctamente. El reinicio explícito de nextOffset al cambiar filtro queda validado por el pipeline completo.
- Siguiente mejora P0 UI-first: cuando la bandeja de notificaciones no contiene avisos (filtro «Todos»), el estado vacío ofrece accesos directos a «Ver mis pedidos» y «Ir a soporte». Los destinos son secciones ya existentes; se conservan rutas, permisos, datos y APIs. Se añaden foco visible y prueba de contrato para ambos accesos. El filtro «Sin leer» mantiene su mensaje específico y no muestra CTAs redundantes.
- La mejora y su prueba se integran en el commit siguiente; su CI automático queda pendiente de ejecución. Por ello el porcentaje ponderado se conserva provisionalmente en 76,67% hasta validar esta mejora y revisar la matriz de pesos con evidencia.
- Sin deploy ni modificaciones de Render o Supabase. No se despachó ni reintentó ningún workflow manualmente.

### Hito 304 — CI #2394 validado, recálculo ponderado y siguiente mejora P0 (2026-12-31)
- CI automático #2394 (run 52950700715), commit 188a5dfd45b1dfb72c55588769f390afafd84fa0: SUCCESS. Job app-checks completo; TypeScript estricto, test focalizado Support Center, suite de pruebas, ESLint y build Next.js SUCCESS. Se valida la mejora de estado vacío de notificaciones y su prueba.
- Matriz ponderada de referencia (pesos existentes, suma 100%): UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. La UI sube de 85,7% a 85,8% (+0,1 en el área, +0,015 puntos ponderados) por el acceso accionable y probado desde el estado vacío de notificaciones. Total anterior 76,67%; total actualizado 76,685%, redondeado **76,69%**. No se contabiliza el cambio de paginación de Support Center como incremento adicional de UI; su valor fue corregir la condición de test ya existente.
- Nueva mejora P0 UI-first integrada en el commit siguiente: estado vacío de «Mis órdenes» ofrece el CTA «Crear mi primera historia» cuando no hay órdenes y el filtro es «Todas». Reutiliza el destino existente section=crear, conserva el comportamiento de filtros y no introduce API ni persistencia nuevas. Se añade prueba de contrato y foco visible. Su CI automático queda pendiente, por lo que todavía no se suma al porcentaje.
- Se mantiene Mejoras Futuras en solo lectura. Sin deploy ni cambios/escrituras de Render o Supabase; no se despachó ni reintentó CI manualmente.


### Hito 304 — verificación posterior de main y control de regresión UI (2026-12-31)
- Se confirma que el commit de referencia `188a5dfd45b1dfb72c55588769f390afafd84fa0` está en la historia de `main`. CI automático #2394 (run `52950700715`) terminó SUCCESS. El job `app-checks` finalizó SUCCESS en TypeScript strict, test focalizado Support Center, suite de pruebas, ESLint y build de producción Next.js.
- La siguiente propuesta P0 examinada fue añadir «Crear mi primera historia» al estado vacío de «Mis órdenes». El cambio llegó a un commit posterior, pero fue revertido en el commit `68635655127af5c5e62cf244987b9264365e720b`; por tanto no se considera funcionalidad vigente ni se suma al avance. Se conserva el acceso de notificaciones a Pedidos y Soporte, ya validado por #2394.
- CI automático #2396 (run `52951901627`) sobre la revisión posterior terminó SUCCESS; el job `app-checks` confirma TypeScript strict, pruebas focalizadas y suite, ESLint y build Next.js SUCCESS. Esta ejecución valida el estado revertido y no valida el CTA retirado.
- Matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Pesos 100%; suma ponderada 76,685%, redondeada **76,69%**. No se añade incremento por el CTA revertido ni por correcciones que solo satisfacen pruebas existentes.
- Próximo paso P0 UI-first: seleccionar una mejora distinta en una pantalla existente después de verificar el componente, su ruta de navegación y el contrato de pruebas; no reutilizar el CTA revertido ni contabilizar avances sin código vigente y CI verde. Mejoras Futuras continúa en solo lectura.
- Sin despliegue, cambios ni escrituras en Render o Supabase. No se despachó ni reintentó manualmente ningún workflow.


### Hito 305 — estado vacío contextual en Centro de Soporte (2026-12-31)
- Mejora P0 UI-first: el estado vacío del listado de conversaciones distingue entre la ausencia real de solicitudes (filtro «Todas») y la ausencia de resultados para un filtro activo. En el segundo caso ofrece «Ver todas las conversaciones», con foco visible y estado disabled durante carga/operación ocupada.
- Cambio limitado a presentación y navegación de filtro existente: no modifica tablas, datos, permisos, APIs ni persistencia. Se añade prueba de contrato para ambos mensajes, acción de retorno y foco accesible.
- La mejora queda integrada en main; CI automático pendiente de validación. No se incrementa el porcentaje ponderado hasta comprobar CI.
- Se conserva la matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- Mejoras Futuras permanece en solo lectura. Sin despliegue ni cambios/escrituras en Render o Supabase; no se despacha ningún workflow manual.

### Hito 306 — recuperación de resultados vacíos y accesibilidad de filtros de órdenes (2026-12-31)
- Mejora P0 UI-first en «Mis órdenes»: cuando una búsqueda o filtro no devuelve resultados, se ofrece «Ver todas las órdenes». La acción limpia el texto pendiente y vuelve al filtro completo mediante el flujo de consulta ya existente; no crea órdenes, no modifica pagos ni altera datos.
- Se refuerza el foco visible de teclado en los controles de búsqueda, limpieza y filtros de estado. Se mantiene la interacción táctil y los estados disabled durante la carga.
- Se incorpora prueba de contrato para el estado vacío filtrado, la acción de recuperación y el foco visible. CI #2400 terminó FAILURE por TS1508 en una expresión regular inválida; tras corregirla, CI #2402 terminó FAILURE en la suite general: 513 pruebas correctas y 1 fallida (la aserción del nuevo manejador onClick esperaba una cadena sin espacios). TypeScript y la prueba focalizada pasaron; ESLint y build quedaron omitidos. La aserción se corrigió en eb663d78edfc4937c9d86a656fd0b38ffe8af098 para reflejar el JSX real. El ajuste no elimina ni reduce cobertura.
- Porcentaje ponderado conservado provisionalmente en **76,69%**. No se suma incremento a UI ni al total hasta verificar TypeScript estricto, pruebas, ESLint y build mediante CI.
- Se mantiene la matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- Mejoras Futuras continúa en solo lectura. Sin despliegue ni cambios/escrituras en Render o Supabase. No se despachó ni reintentó manualmente ningún workflow.


### Hito 307 — accesibilidad de teclado en el Centro de Notificaciones (2026-12-31)
- Mejora P0 UI-first independiente: se agregan indicadores focus-visible y estados hover consistentes a los controles de actualizar, marcar todas como leídas, filtros Todos/Sin leer, marcar una notificación como leída y cargar más avisos.
- Se mantiene la semántica existente de aria-pressed, estados disabled, regiones de estado y flujos de lectura; no se modifican APIs, persistencia ni reglas de negocio.
- Se añade prueba de contrato que comprueba el foco visible en los controles de notificaciones y conserva cobertura de ambos filtros y de paginación.
- CI automático #2405 se ejecuta sobre 7de67471d3ab2bb12f28caccc6709179bc64a4d4, que incluye tanto la mejora Hito 307 como sus pruebas. En la última consulta TypeScript estricto, pruebas focalizadas, suite general y ESLint finalizaron SUCCESS; el build de producción Next.js seguía en ejecución. No atribuir SUCCESS al workflow completo hasta confirmar el build y la conclusión final.
- Porcentaje ponderado conservado en **76,69%**. La mejora no se suma hasta verificar el CI completo y su evidencia funcional.
- Matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md consultado en solo lectura y sin modificaciones. Sin despliegue ni cambios en Render o Supabase. No se lanzó ni reintentó manualmente ningún workflow.

### Cierre verificable Hitos 306 y 307 — CI #2405 SUCCESS (2026-12-31)
- CI automático #2405 finalizó SUCCESS sobre el commit `7de67471d3ab2bb12f28caccc6709179bc64a4d4`, incluyendo TypeScript estricto, pruebas focalizadas, suite completa, ESLint y build de producción Next.js. Las 5 verificaciones quedaron verdes.
- Hito 306: la prueba de recuperación del estado vacío de órdenes fue corregida para comprobar el JSX real; la funcionalidad y la cobertura se mantienen. Hito 307: foco de teclado y hover reforzados en acciones y filtros del Centro de Notificaciones, con prueba de contrato incluida en el mismo commit validado.
- Evidencia funcional de UI acumulada: dos recorridos de recuperación/accesibilidad en áreas distintas del espacio personal (Órdenes y Notificaciones). Se actualiza únicamente la puntuación UI de 85,8 a 86,0; las demás áreas no cambian.
- Matriz recalculada: UI 86,0×15%=12,90; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total **76,715%**, redondeado **76,72%**.
- Se conserva el carácter incremental y basado en evidencia del porcentaje. Mejoras Futuras permanece en solo lectura. No se desplegó ni modificó Render o Supabase. No se ejecutaron workflows manuales.


### Hito 308 — recuperación de búsquedas en el Directorio de usuarios (2026-12-31)
- Mejora P0 UI-first en el Centro de Administración: el Directorio de usuarios incorpora la acción «Ver todos los usuarios» cuando hay una búsqueda aplicada. La acción limpia el texto y vuelve a consultar el endpoint existente sin parámetro de búsqueda; no altera cuentas, roles, concesiones ni datos persistidos.
- Se conserva la búsqueda del lado servidor por nombre, correo o UUID y la paginación asociada. El CTA queda deshabilitado mientras se busca o carga otra página. Se incorpora anuncio accesible del recuento/resultados y foco visible en los controles de búsqueda, recuperación y paginación.
- Prueba de contrato añadida en `tests/admin-console.test.ts`, comprobando la acción de recuperación y que el flujo reutiliza la búsqueda del servidor. CI #2406 falló inicialmente por dos expresiones regulares inválidas en la nueva aserción (TS1508); se sustituyeron por comprobaciones literales equivalentes, sin retirar ni reducir cobertura. La corrección quedó en `5142c025abd0840a48a581285815d69ff7202408`.
- CI automático #2407 (run `52968906579`) terminó SUCCESS sobre `5142c025abd0840a48a581285815d69ff7202408`: TypeScript estricto, pruebas focalizadas, suite de aplicación, ESLint y build de producción Next.js, todos SUCCESS. El test visual público #30 (run `52968782068`) también terminó SUCCESS sobre el commit que contiene la mejora de interfaz `12ac5727d21616b65d48a6d633c7199bf94e2d0f`.
- Evidencia UI nueva: recuperación explícita desde una búsqueda limitada hacia el directorio completo en la consola administrativa. La puntuación UI pasa de 86,0 a 86,1; las otras siete áreas y sus puntuaciones permanecen sin cambios. Matriz ponderada: UI 86,1×15%=12,915; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Suma **76,730%**, redondeada **76,73%**. Pesos 100%.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` fue consultado en solo lectura y no se modificó. No se desplegó ni se modificó configuración, servicio o datos de Render/Supabase. Los workflows preexistentes de Render Keepalive se dispararon automáticamente por los pushes de `main`; no se despacharon manualmente ni se modificó su configuración.


### Hito 309 — búsqueda rápida de secciones del Centro de Administración (2026-12-31)
- Mejora P0 UI-first implementada en `src/components/admin/AdminNavigation.tsx`: buscador de secciones compartido entre navegación lateral de escritorio y menú móvil. Filtra etiquetas de secciones, admite coincidencias sin distinguir mayúsculas ni diacríticos, expande los grupos coincidentes, informa el número de resultados, muestra un estado vacío útil y ofrece limpieza explícita. Al seleccionar un destino limpia la consulta y mantiene el comportamiento de navegación/aria-current existente.
- Se añade `tests/admin-navigation.test.ts` con contrato de búsqueda compartida, normalización, accesibilidad, estado sin resultados y cobertura de ambos modos de navegación. No se modifican permisos, datos, APIs ni lógica de operaciones.
- Código y prueba en `f8b93932d5621675076883bd7563a17514199665`. CI automático #2410 (run `52971609089`) sobre ese SHA: TypeScript estricto, pruebas focalizadas, suite de aplicación y ESLint terminaron SUCCESS; el build de producción Next.js continuaba IN_PROGRESS en la última consulta. Por tanto el CI completo y el incremento de puntuación quedan pendientes de confirmación. La comprobación visual #32 (run `52971571088`) sobre `87a730559f5b6018ed0589c16a842ee1927d0984` había completado instalación y arranque, pero el chequeo Playwright a tres anchos seguía IN_PROGRESS en la última consulta.
- Se conserva **76,73%** y la matriz ponderada anterior sin cambios: UI 86,1×15%=12,915; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,730%, redondeado 76,73%. No se reconoce incremento hasta que el CI completo confirme el build.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` consultado en solo lectura y sin cambios. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente con los pushes de `main`; no se despacharon manualmente ni se alteró su configuración.


### Cierre verificable Hito 309 — CI #2410 y visual #32 SUCCESS (2026-12-31)
- CI automático #2410 (run `52971609089`) terminó SUCCESS sobre el commit `f8b93932d5621675076883bd7563a17514199665`. Confirmados SUCCESS: TypeScript estricto, pruebas focalizadas, suite de aplicación, ESLint y build de producción Next.js.
- Comprobación visual #32 (run `52971571088`) terminó SUCCESS sobre `87a730559f5b6018ed0589c16a842ee1927d0984`, validando navegación y contraste en tres anchos. El SHA visual contiene la implementación de búsqueda; el SHA del CI final incorpora además la prueba de contrato corregida.
- La nueva búsqueda compartida para el menú administrativo de escritorio y móvil queda validada por CI y Playwright. Se eleva UI de 86,1 a 86,2; las otras áreas se mantienen. Matriz: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **76,745%**, redondeado **76,75%**. Pesos 100%.
- Esta anotación sustituye el estado provisional de CI pendiente que se registró inmediatamente después de implementar Hito 309. No se eliminó ni redujo cobertura de pruebas.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece solo lectura y sin cambios. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente por pushes de `main`; no se despacharon manualmente ni se alteró su configuración.


### Hito 310 — accesos directos de gobierno global en el resumen administrativo (2026-12-31)
- Mejora P0 UI-first en src/components/admin/AdminConsole.tsx: el resumen del Centro de Administración incorpora un bloque visual «Gobierno y confianza» con accesos directos a Usuarios, Permisos, Auditoría, Privacidad, Planes y revisión de archivos MP4. Se muestra exclusivamente cuando accessScope === "global"; los accesos operativos y sus permisos no cambian.
- Los seis accesos navegan mediante el selector de sección ya existente, conservan el control de pestañas autorizadas y ofrecen nombres accesibles descriptivos y foco visible. No se agregan endpoints, operaciones administrativas, escrituras de datos ni permisos nuevos.
- Se agrega prueba de contrato en tests/admin-console.test.ts para verificar el guard de alcance global, los seis destinos, el uso del selector existente, los nombres accesibles y el foco de teclado. La primera ejecución CI #2411 detectó una aserción de prueba cuyo recorte terminaba antes de leer los accesos; se corrigió el límite sin retirar cobertura en 2a0905c29d6b6bcbf082c450f5c5e73eb6974ebb.
- Implementación UI en ac7632ed22a682b70751dcc96bbeb4a1f2f1cc27; corrección de prueba en 2a0905c29d6b6bcbf082c450f5c5e73eb6974ebb. CI automático #2412 (run 52976195406) finalizó SUCCESS sobre el segundo SHA: instalación, auditoría informativa, TypeScript estricto, pruebas focalizadas, suite completa, ESLint y build de producción Next.js, todos SUCCESS. Verificación visual #33 (run 52976038392) finalizó SUCCESS sobre el SHA de implementación ac7632ed22a682b70751dcc96bbeb4a1f2f1cc27, comprobando navegación y contraste a tres anchos.
- Evidencia funcional nueva: la consola de gobierno global permite llegar directamente a seis áreas de control desde el resumen, sin atravesar el catálogo de herramientas. Se actualiza únicamente Administración de 85,1 a 85,2; UI y las otras seis áreas se mantienen.
- Matriz ponderada (pesos 100%): UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **76,760%**, redondeado **76,76%**.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md permanece en solo lectura y sin modificaciones. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente por los pushes a main; no se despacharon manualmente ni se alteró su configuración.


### Hito 311 — panel de revisión prioritaria con navegación contextual (2026-12-31)
- En el resumen del Centro de Administración se incorpora el bloque **«Revisión prioritaria»**, construido con indicadores ya servidos por /api/admin/overview: pagos con excepción, estados públicos inconsistentes y renders con error. No introduce consultas, escrituras, endpoints ni permisos nuevos.
- Cada incidencia muestra su contador, explicación y acción directa hacia Órdenes, Homenajes o Herramientas. Cuando los indicadores aún cargan, no están disponibles o no presentan incidencias, se comunica explícitamente el estado; no se interpreta la falta de datos como cero. El bloque conserva diseño adaptable, etiquetas semánticas, anuncio de estado, nombres accesibles y foco visible.
- Archivos: src/components/admin/AdminConsole.tsx y tests/admin-console.test.ts. Se añade cobertura de contrato para las tres señales, su destino, estados de carga/sin datos/sin incidencias, y accesibilidad de los enlaces de revisión. No se elimina ni sustituye cobertura previa.
- Commits de implementación y prueba: b80a941a5df78f9a3388a9776a1a51c8a161a456 y 2fa0ab2d46cc42ceb86de158853de4458aaff0ea. La ejecución automática #2413 (run 52978731796) se observó iniciada para el commit de implementación; como la prueba se incorporó en el commit posterior, su resultado no valida por sí solo el SHA final. La comprobación visual #34 (run 52978731596) también estaba en cola al consultar. El CI completo de la revisión final queda pendiente de confirmar; no se registra incremento de porcentaje en esta fase.
- Se conserva la matriz validada de Hito 310: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Pesos 100%; total **76,760%**, redondeado **76,76%**. El incremento solo se evaluará con CI completo y evidencia funcional confirmada.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md fue consultado en solo lectura y no se modificó. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes se activaron automáticamente por los pushes; no se despacharon manualmente ni se cambió su configuración.


#### Seguimiento Hito 311 — corrección de contrato y CI final pendiente (2026-12-31)
- El CI automático #2414 (run 52978740061) sobre 2fa0ab2d46cc42ceb86de158853de4458aaff0ea detectó 1 fallo de contrato: la prueba buscaba las definiciones de los destinos en el fragmento JSX del resumen, pero la lista tipada priorityItems está derivada fuera de ese fragmento. Los otros 517 subtests pasaron; TypeScript estricto y el test focalizado de soporte terminaron SUCCESS. ESLint y build se omitieron por el fallo de la suite.
- Se corrigió la aserción sin retirar cobertura: ahora comprueba las tres rutas en la declaración de priorityItems y mantiene las aserciones de estados, acciones, accesibilidad y foco. Commit correctivo: 6bfc4890303a0e56574104d85081e2c1307721b6. Se añadió además aria-atomic="true" al bloque de estado para anunciar la actualización completa como una unidad; commit cde234df505396eaedc1ca210f58167f912c034a.
- Validación automática de la versión corregida en curso: CI #2415 (run 52978897498) para el commit de corrección, CI #2416 (run 52978917955) para el commit posterior con mejora aria-atomic, y visual #35 (run 52978918009) para el mismo commit cde234d. En la última consulta estaban IN_PROGRESS; no se consideran SUCCESS ni permiten aumentar el porcentaje todavía. La comprobación visual #34 (run 52978731596) también seguía IN_PROGRESS sobre el primer commit de interfaz.
- Se mantiene el porcentaje **76,76%** y la matriz de Hito 310 hasta que el CI completo y la comprobación visual terminen satisfactoriamente. No se desplegó ni se modificó Render o Supabase; Mejoras Futuras permanece sin cambios.


## Continuidad de implementación — Hito 312
El resumen del Centro de Administración mantiene los cuatro indicadores principales como accesos de navegación reales: Órdenes y Pagos verificados abren Órdenes; Homenajes abre el directorio; Usuarios abre el directorio solo con alcance global y, para alcance operativo, conserva un destino seguro sin prometer permisos inexistentes. Los accesos son botones semánticos, utilizables por teclado, con foco visible y nombre accesible. No modifican datos ni permisos. Validación CI automática pendiente al registrar este cambio; no declarar verificado hasta obtener TypeScript, pruebas, ESLint, build y chequeos visuales verdes.


#### Hito 313 — corrección de aserción del Hito 312 y validación pendiente (2026-12-31)
- La verificación definitiva de Hito 312 confirmó CI #2417 SUCCESS (TypeScript estricto, suite de pruebas, ESLint y build de producción) y Visual #36 SUCCESS (navegación/contraste a tres anchos). CI #2418 terminó FAILURE por una única aserción en `tests/admin-console.test.ts`: el patrón no contemplaba las llaves JSX del atributo `onClick`. Los otros 518 tests pasaron; TypeScript pasó, mientras ESLint y build quedaron omitidos por el fallo de la suite.
- Corrección de la aserción, sin retirar cobertura: `onClick=\{\(\)=>selectTab\(target\)\}`. Se conservan comprobaciones de destinos, permisos por alcance, nombres accesibles, foco visible y botones semánticos. Commit correctivo `410f6abfd8d29b6f6208db958edbc855e5f11e91`.
- CI automático posterior #2419 (run `52990088478`) está QUEUED sobre el commit correctivo; todavía no hay resultado definitivo. No se declara cerrado Hito 312 ni se aumenta el porcentaje hasta que el CI completo posterior y la comprobación visual aplicable estén verdes. Matriz base conservada: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,760%, redondeado **76,76%**.
- Los cuatro documentos maestros se consultaron desde `main`; Mejoras Futuras continúa solo lectura y no se modificó. No se desplegó ni se modificó Render o Supabase. La siguiente mejora P0 UI-first independiente queda pendiente de la validación verde del commit correctivo.


#### Hito 313 — relato visual editorial en portada (2026-12-31)
- Se implementó en `src/components/marketing/ModernLandingShell.tsx` una sección narrativa visual accesible que presenta historias de personas y mascotas mediante fotografía editorial, texto emocional y una cita de marca. La composición mantiene el contenido existente y los recorridos de navegación/creación sin alterar permisos, APIs, datos ni pagos.
- Se añadieron estilos responsive, tratamiento fotográfico con degradado para legibilidad, movimiento sutil condicionado a preferencias de movimiento reducido y carga diferida de imágenes en `src/app/globals.css`.
- Se amplió `tests/dashboard-workspace.test.ts` para cubrir el relato visual, las categorías Personas/Mascotas, carga diferida y reglas responsive/accesibles. Commits: `889082f155dc27fd831c16ce0ae2c5082a838a24`, `f75b2f0a1e82d5b7872f2e4e167d8472ff3319b7`, `c3186b395f480d875f15fc70cba7503d0d47b09c`.
- CI #2419 SUCCESS valida la corrección previa. Para esta implementación, CI #2421 y #2422 y Visual #38 estaban en ejecución al registrar esta nota; el porcentaje ponderado permanece en 76,76% hasta contar con evidencia final verde. No se desplegó ni se modificó Render o Supabase.


#### Hito 314 — experiencias de creación como capítulos editoriales (2026-12-31)
- Se transformaron los tres accesos existentes de Personas, Mascotas y Familias en experiencias visuales editoriales con fotografía protagonista, microcopy orientado al valor emocional y llamadas a la acción. Se conservaron destinos funcionales: Personas abre el recorrido de creación, Mascotas mantiene `/mascotas` y Familias mantiene `/historias-en-vida`.
- Se implementaron tarjetas accesibles con estructura semántica, textos alternativos, carga diferida, foco visible, adaptación responsive (tres columnas en escritorio, dos en tablet y una en móvil) y movimiento sutil respetando `prefers-reduced-motion`.
- Commits: `9bc24832f9571e2051112270a86fd3f708b59954` (componente), `0bd59bb98ffdcc55c3ca0edeb1c27cb36b8c64a9` (estilos), `03e4d61b6a58d628003cb8a4a52416af71e1cb06` (pruebas).
- Hito 313 validado: CI #2421 SUCCESS, CI #2422 SUCCESS, Visual #37 SUCCESS y Visual #38 SUCCESS. Hito 314: CI #2423 y Visual #39 en ejecución; CI #2424 en cola al registrar esta nota. Se conserva 76,76% hasta resultado definitivo y evidencia visual. No desplegar ni modificar Render o Supabase; Mejoras Futuras solo lectura.


#### Hito 315 — recorrido de creación premium y orientado a la confianza (2026-12-31)
- Se elevó `src/components/memorials/MemorialPlanWorkspace.tsx` con una estructura editorial de dos áreas: navegación lateral de etapas en verde profundo/marfil y panel de trabajo con cabecera cálida, tipografía de marca, progreso visual y controles de navegación coherentes.
- El indicador comunica posición recorrida (paso actual / total), no etapas completadas ni guardado; usa `role=progressbar` y valores accesibles. Se mantiene navegación por etapas, controles de foco y el mensaje explícito de que cambiar de etapa no publica ni comparte contenido.
- Prueba de contrato añadida en `tests/dashboard-workspace.test.ts`. Commits: `06fce7552972127bb5dbd02243a2236d33071e2a` (workspace) y `d02355eeb1cf79f7f5cb5b2348bbec0a7dbce09a` (prueba).
- Cierre Hito 314: CI #2423, #2424, #2425 y Visual #39/#40 SUCCESS. Hito 315: CI #2426 queued al registrar. Se conserva 76,76% hasta evidencia automática y visual final. No desplegar ni modificar Render/Supabase; Mejoras Futuras solo lectura.


#### Hito 316 — validación y corrección de contrato visual del Hito 315 (2026-12-31)
- Lectura inicial de los cuatro documentos rectores en `main` completada. Mejoras Futuras permanece en solo lectura.
- CI #2426 (run `53000418278`) terminó FAILURE: TypeScript estricto y pruebas focalizadas pasaron; la suite amplia reportó 521/522 aprobadas y una sola falla en el contrato Hito 315. La aserción buscaba un gradiente CSS sin considerar que el componente usa la clase Tailwind arbitraria `bg-[linear-gradient(135deg,#FBF8F1_0%,#F2EEE5_100%)]`; no se detectó fallo funcional del componente.
- Corregida únicamente la expresión regular de la prueba, sin quitar ni debilitar cobertura. Commit `7bfc6aaf583a95ca0b954dd0c133355ea52891ca`. La ejecución automática posterior y Visual #41 deben verificarse antes de cerrar el hito.
- Se conserva la matriz ponderada y el **76,76%** hasta evidencia funcional y visual definitiva. No desplegar ni modificar Render/Supabase.


#### Hito 316 — verificación de CI corregido (2026-12-31)
- CI #2427 (run `53002907110`) finalizó **SUCCESS**. Job `app-checks` completó correctamente: TypeScript estricto, pruebas focalizadas, pruebas de aplicación/wizard/comercial/biografía IA, ESLint y build de producción Next.js.
- La corrección del contrato de gradiente quedó validada. La evidencia Visual #41 no pudo localizarse en los resultados accesibles de GitHub (sin issue, artefacto o registro identificable); por tanto no se declara validación visual completa.
- Mantener el porcentaje ponderado en **76,76%**. No iniciar otra mejora P0 hasta recuperar/verificar Visual #41, según el criterio de cierre del hito. Sin despliegue ni cambios en Render/Supabase; Mejoras Futuras solo lectura.


### Hito 317 — prioridad visual móvil para la portada (2026-12-31)
- Se atiende el defecto observado en la captura móvil: la composición mostraba todo el bloque de texto y CTA antes de las imágenes, de modo que la primera pantalla no comunicaba visualmente el universo de InMemori.
- En anchos inferiores a 1024 px, el hero cambia a una composición vertical que coloca primero la imagen editorial doble de Personas y Mascotas, con alturas fluidas; el texto y los CTA conservan su contenido, orden semántico y navegación. En escritorio se mantiene la composición de dos columnas.
- Se agrega prueba contractual para el orden visual responsive, proporciones fluidas y presencia de las dos categorías. No se cambian rutas, datos, permisos, pagos, APIs ni contenido publicado.
- Dirección visual de referencia: diseño Canva de InMemori creado para portada móvil/escritorio, selector de creación, dashboard y sistema visual. Figma se mantiene pendiente de acceso de edición: la conexión disponible indica asiento View Starter y no se crea un archivo alternativo.
- CI automático pendiente de la ejecución sobre el commit de este hito. No se despliega ni se modifica Render/Supabase; Mejoras Futuras permanece solo lectura. Porcentaje sin incremento hasta CI completo y evidencia visual comprobada.


### Hito 318 — corrección CI y compacidad del hero móvil (2026-12-31)
- Evidencia recuperada del Hito 317: Visual #41 (run 53007822669) SUCCESS, con artefacto public-visual (15 capturas: inicio, creación, cómo funciona, planes y panel de administración en 390/625/1440). Se inspeccionaron home-390.png y home-1440.png: la composición actual de main ya muestra Personas y Mascotas como narrativa visual y conserva el hero editorial de escritorio.
- CI #2428 (run 53007822701) FAILURE por dos regex del test Hito 317 que usaban el flag /s, no admitido por el target TypeScript del repositorio. No fue un fallo de aplicación. Se corrigieron las expresiones a patrones compatibles [\s\S] y se reforzó el test para leer ModernLandingShell.tsx en lugar de inferir el contenido desde el landing anterior.
- Mejora P0 Hito 318: compactar el demo interactivo QR dentro del hero móvil (menos padding, placa y código proporcionados, estado y CTA más compactos), reduciendo el espacio vertical antes del titular/acciones sin eliminar el demo ni alterar su comportamiento. Desktop permanece sin cambios.
- Commit Hito 318: 6e87c09cf698f8d88ab5fc563a3ef46c20ac71df. CI automático posterior pendiente; no se atribuye éxito hasta verificar todos los jobs y nuevas capturas.
- Canva: referencia visual existente Dirección visual InMemori (diseño DAHfUfO9cb0, https://www.canva.com/d/s4Plo9s1Dj4ENTx). Se conserva también Dashboard web de InMemori; no se crea archivo alternativo. Figma: cuenta conectada con asiento View Starter, sin permiso de edición confirmado; no se intenta modificar el archivo.
- Matriz ponderada se conserva en 76,76% hasta que el CI de este commit esté verde y la evidencia visual móvil/escritorio confirme el resultado. Sin despliegue ni cambios en Render/Supabase; Mejoras Futuras permanece solo lectura.


#### Cierre Hito 318 — CI y evidencia visual completos (2026-12-31)
- CI #2429 (run 53027210382) SUCCESS para el commit de implementación 6e87c09cf698f8d88ab5fc563a3ef46c20ac71df. TypeScript estricto, pruebas focalizadas, suite de aplicación/wizard/comercial/biografía IA, ESLint y build de producción Next.js terminaron correctamente. La corrección del Hito 317 queda validada sin reducir cobertura.
- Visual #42 (run 53027210256) SUCCESS. Artefacto public-visual 18354858632 incluye 15 capturas para 390, 625 y 1440 px. Se revisaron directamente home-390.png y home-1440.png: Personas/Mascotas se presentan antes del copy en móvil; el QR demo conserva la interacción en un bloque más compacto; la composición de escritorio conserva su estructura editorial.
- Se recalibra únicamente UI de 86,2 a 87,0 por la mejora responsive y la validación visual reproducible. Matriz vigente: UI 87,0×15%=13,050; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **76,880%**, redondeado **76,88%**.
- Canva: se revisó la referencia existente Dirección visual InMemori (6 láminas, selector Personas/Mascotas/Familias, dashboard privado y sistema visual). Figma fue consultado: asiento View Starter, sin capacidad de edición; se mantiene pendiente sin crear archivo paralelo.
- Se actualizan los tres documentos permitidos; Mejoras Futuras se mantiene solo lectura. No se desplegó ni se modificó Render/Supabase. El commit de código y la evidencia de CI no equivalen a despliegue; Render no contiene estos cambios hasta una autorización separada.


### Hito 319 — selector editorial de historias para Personas, Mascotas y Familias (2026-12-31)
- Lectura de los cuatro documentos maestros desde main completada. PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md consultado en modo solo lectura; no se modifica.
- Se conserva como base el porcentaje ponderado validado de 76,88% y la matriz: UI 87,0×15%=13,050; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,880%.
- Mejora P0 UI-first: el formulario real de vista previa reemplaza el selector desplegable inicial por tres tarjetas editoriales accesibles: Personas, Mascotas y Familias. Las tarjetas reflejan el selector del diseño Canva aprobado. Familia se mapea al modelo ya existente category=person + story_purpose=family_album; no se inventa una nueva categoría ni se modifica API, base de datos, roles, privacidad, cobros o persistencia. Persona y Mascota mantienen sus categorías y propósitos existentes.
- Estado seleccionado expuesto con aria-pressed, controles deshabilitados mientras se recupera/continúa un borrador, foco visible, diseño de una columna en móvil, y respeto de prefers-reduced-motion. Al cambiar una tarjeta se actualizan los mismos estados ya usados en el submit y el borrador.
- Archivos: src/components/memorials/FreePreviewForm.tsx, src/app/globals.css, tests/dashboard-workspace.test.ts. Prueba contractual nueva cubre las tres selecciones, mapeo al propósito familiar, persistencia del payload existente, bloqueo durante recuperación y criterios responsive/accesibles.
- Commit de implementación: 5ee557af38222dc546815a19483bfcf192670b64.
- CI automático #2430 (run 53030917524) y Visual #43 (run 53030917625) se iniciaron automáticamente para el SHA de implementación; ambos IN_PROGRESS al registrar esta nota. No se declara SUCCESS ni se aumenta porcentaje hasta revisar jobs y artefactos.
- Canva: se localizó y leyó la referencia existente Dirección visual InMemori (DAHfUfO9cb0), que especifica selector Personas/Mascotas/Familias, superficies marfil, acentos cálidos y tipografía editorial. Se reutiliza el diseño; no se crea copia. Figma whoami confirma asiento View Starter, por lo que no hay permiso de edición; no se fuerza escritura ni se crea un archivo paralelo.
- No se desplegó ni se modificó Render o Supabase. El workflow automático preexistente Render keepalive también se activó por push; no se despachó manualmente ni se modificó su configuración.


### Cierre Hito 319 y avance Hito 320 — 2026-12-31
- Hito 319: CI #2430 (run 53030917524) y Visual #43 (run 53030917625) finalizados SUCCESS sobre 5ee557af38222dc546815a19483bfcf192670b64. El job de aplicación validó TypeScript estricto, pruebas focalizadas, suites de aplicación/wizard/comercial/biografía IA, ESLint y build Next.js. El job visual verificó navegación y contraste a 390, 625 y 1440 px y produjo el artefacto public-visual 18357276338 con 15 capturas. Se inspeccionaron 390-Crear-homenaje.png y 1440-Crear-homenaje.png además de confirmar el resto de capturas del paquete.
- El selector Personas/Mascotas/Familias queda cerrado con evidencia completa. Matriz recalculada por la mejora UI ya validada: UI 87,5×15%=13,125; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,955%, redondeado **76,96%**.
- Hito 320 implementado en src/components/memorials/FreePreviewForm.tsx: formulario real organizado en cuatro etapas visuales semánticas (datos principales, momentos, palabras y recuerdos, galería), con encabezados aria-labelledby, descripciones, superficies editoriales y estilos responsive/focus. Se conservan nombres de estado, campos, payload, lógica de borrador, subida y orden de fotos; no se modifican API ni persistencia.
- Prueba contractual añadida en tests/dashboard-workspace.test.ts, cubriendo los cuatro grupos semánticos, textos y continuidad de los campos/payload/organizador de fotografías. CSS de Hito 320 en src/app/globals.css.
- Commit de implementación Hito 320: 7151b9e6b810aa06d833a34e938478756fc2e597. CI y Visual de Hito 320 aún no aparecen en la lista de ejecuciones al registrar esta nota; se debe verificar su disparo/resultado antes de declarar validación. Porcentaje se mantiene en **76,96%** hasta evidencia verde de Hito 320.
- Canva: referencia existente Dirección visual InMemori (DAHfUfO9cb0) y Dashboard web de InMemori (DAHfQ3wFY7Q) localizadas/revisadas como referencias, sin crear copias. Figma whoami confirma asiento View Starter: sin permiso de edición; se mantiene pendiente, sin archivo paralelo.
- No se desplegó Render ni se modificó Render/Supabase. El workflow preexistente Render keepalive se activó automáticamente tras un push anterior; no se despachó manualmente ni se tocó su configuración. Mejoras Futuras continúa en solo lectura.


### Hito 320 verificado / Hito 321 implementado — 2026-12-31
- Se leyeron los cuatro documentos maestros vigentes desde main; Mejoras Futuras se consultó exclusivamente en modo lectura y no se modifica.
- Hito 320: CI run 53032164399 y Visual run 53032164406 SUCCESS sobre SHA 7151b9e6b810aa06d833a34e938478756fc2e597. El artefacto public-visual ID 18356338567 contiene 15 PNG. Se inspeccionaron directamente las capturas de Crear homenaje a 390, 625 y 1440 px. La estructura de cuatro etapas y el selector están presentes; se detectaron superposición del header sticky con el contenido de formulario en la captura 1440 y superposición del bottom nav fijo durante la captura larga en móvil. La navegación inferior es intencionalmente fija, por lo que se conserva; se añade margen de desplazamiento seguro al formulario. El header se pasa a flujo normal para eliminar solapamiento de escritorio.
- Hito 320 se considera funcionalmente validado, pero la evidencia visual de las correcciones de solapamiento queda integrada en el ciclo Hito 321 y debe pasar el nuevo Visual antes del cierre visual definitivo.
- Hito 321 P0 UI-first: navegación interna accesible a las cuatro etapas del formulario (Datos principales, Momentos, Recuerdos, Galería), con anclas nativas, objetivos táctiles, foco visible, 4 columnas escritorio/2 columnas móvil, más corrección de header público no-sticky y scroll-margin para formulario/secciones. No se altera payload, API, borradores, validaciones, pagos ni persistencia.
- Archivos Hito 321: src/components/memorials/FreePreviewForm.tsx, src/components/marketing/ModernLandingShell.tsx, src/app/globals.css y tests/dashboard-workspace.test.ts. Se agregó prueba contractual de cuatro enlaces/targets, layout responsive, foco, ausencia de sticky y preservación de payload. Commit a91e65ce63efa9e8b0f02ac2c41b943e8688172f.
- CI Hito 321: app run 53033300555 (queued al registrar) y Visual run 53033300634 (in_progress al registrar). No se despacharon manualmente; verificar resultados definitivos y artefacto nuevo. El workflow Render keepalive automático preexistente también se encoló por el push; no se lanzó manualmente ni se cambiaron settings.
- Matriz ponderada conservada en 76,96% hasta CI y evidencia visual final del Hito 321. Matriz base: UI 87,5×15%=13,125; Historias 85×20%=17; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65×10%=6,500; B2B 70×10%=7; Multimedia/workers 65,1×10%=6,510; Infraestructura 70×10%=7; total 76,955% = 76,96%. Solo recalcular incremento con evidencia completa.
- Canva: referencia Dirección visual InMemori DAHfUfO9cb0 leída; refuerza navegación accesible, tipografía editorial, superficies marfil y consistencia personas/mascotas. Figma whoami confirma asiento View Starter, no habilita escritura; no se edita ni crea archivo paralelo.
- No se desplegó ni modificó Render o Supabase. Mejoras Futuras permanece intacto.


### Cierre definitivo Hito 320 y Hito 321 — 2026-12-31
- Se verificaron cuatro documentos maestros vigentes desde main; Mejoras Futuras se mantuvo en solo lectura y sin cambios.
- Hito 320 cerrado: CI run 53032164399 SUCCESS y Visual run 53032164406 SUCCESS sobre SHA 7151b9e6b810aa06d833a34e938478756fc2e597. Artefacto public-visual ID 18356338567, 15 capturas; inspeccionadas capturas Crear homenaje 390/625/1440. La agrupación de cuatro etapas y la preservación de payload quedan validadas.
- La inspección detectó superposición del header sticky en escritorio. Hito 321 corrigió el header público a flujo normal; la barra inferior fija móvil se conserva por ser navegación principal, con margen seguro de desplazamiento en formulario/secciones.
- Hito 321 cerrado: commit de código a91e65ce63efa9e8b0f02ac2c41b943e8688172f. CI run 53033300555 SUCCESS y Visual run 53033300634 SUCCESS sobre el mismo SHA. TypeScript, pruebas funcionales, ESLint, build y Playwright visual verdes. Artefacto public-visual ID 18357218237 con 15 capturas; inspeccionadas 390, 625 y 1440. Se confirma header sin solapamiento en escritorio y navegación interna visible, con 2 columnas móvil y 4 escritorio.
- Mejora Hito 321: navegación nativa accesible por anclas a Datos principales, Momentos, Recuerdos y Galería; foco visible, targets táctiles, layout responsive, scroll-margin y no-sticky header. Sin cambios de API, modelo, campos, payload, borradores, privacidad, pagos ni persistencia.
- Matriz ponderada actualizada solo tras evidencia verde de Hito 320/321: UI 88,5×15%=13,275; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 77,105%, redondeado **77,11%**.
- Canva: se leyó Dirección visual InMemori DAHfUfO9cb0; mantiene tipografía editorial, superficies marfil, acento bronce y navegación inclusiva. Figma whoami confirma asiento View Starter, no hay permiso de edición; no se creó archivo paralelo.
- No se desplegó ni modificó Render/Supabase. El workflow Render keepalive automático preexistente se disparó por push; no se lanzó manualmente ni se alteró su configuración.


### Hito 322 — dashboard personal con recorridos prioritarios — 2026-12-31
- Se leyeron los cuatro documentos maestros vigentes desde main. El documento Mejoras Futuras se consultó solo en lectura y no fue modificado.
- Mejora P0 UI-first independiente: el resumen del dashboard personal ahora incluye «¿Qué te gustaría hacer hoy?» y tres accesos visuales directos a Crear una historia, Volver a tus historias y Seguir tus órdenes. Se extrajo a componente reutilizable `src/components/dashboard/WorkspaceQuickActions.tsx`, integrado en `src/app/dashboard/page.tsx`.
- Dirección visual: se consultó en Canva el diseño existente Dirección visual InMemori (DAHfUfO9cb0) y el Dashboard web de InMemori (DAHfQ3wFY7Q), sin crear archivos alternativos. Se respetaron superficies marfil, acento bronce, tinta verde profunda, tipografía editorial y claridad de navegación. Figma whoami confirma asiento View Starter (no edición); no se modifica el archivo ni se crea uno paralelo.
- Responsive: 3 columnas a 1440, 2 a 625, 1 a 390; tarjetas enlazan a rutas existentes; iconos decorativos ocultos a lectores, enlaces con foco visible, hover sobrio y reduced-motion. No se modificaron consultas, roles, permisos, datos, pagos ni persistencia.
- Archivos de código: `src/app/dashboard/page.tsx`, `src/components/dashboard/WorkspaceQuickActions.tsx`, `src/app/globals.css`. Pruebas contractuales en `tests/dashboard-workspace.test.ts`; visual reproducible en `tests/visual/public-navigation.mjs` genera capturas enfocadas del componente real a 390/625/1440 y comprueba destinos, columnas y ausencia de overflow.
- Validación final: CI app-checks run 53035463424 SUCCESS sobre SHA `baf74b2768cb44ebf26f76c5c09312cd3cbb8e04`: TypeScript, 21 pruebas focalizadas, suite completa 529/529, ESLint y Next.js build verdes. Visual run 53035285218 SUCCESS sobre SHA `9b3f2847b1e4a90c9e08eab6151953af2a5a1065`; artefacto public-visual 18357524763 (18 PNG). La revisión visual directa confirma tres tarjetas sin desbordamiento a 390, 625 y 1440. El commit final posterior solo ajusta el contrato de prueba para apuntar al componente extraído; no altera el código productivo ni el visual ya validado.
- Se corrigió una primera aserción de prueba que seguía buscando markup dentro de page.tsx después de extraer el componente. No se redujo cobertura: la aserción ahora verifica el componente, los tres href y los criterios responsive; la suite final es 529/529.
- Matriz ponderada recalculada con evidencia verde: UI 89,0×15%=13,350; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **77,180% = 77,18%** (base previa 77,11%; +0,075 puntos ponderados).
- No se desplegó ni modificó Render o Supabase. El workflow keepalive automático preexistente se disparó por los pushes a main; no se inició manualmente ni se cambió configuración. Mejoras Futuras permanece intacto.


### Hito 323 — selector editorial visual para el inicio de creación — 2026-12-31
- Se leyeron los cuatro documentos maestros vigentes desde main. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se mantuvo exclusivamente en lectura y sin modificaciones.
- Mejora P0 UI-first independiente: el selector de tipo de historia de la vista previa gratuita ahora usa tarjetas editoriales con fotografía, numeración, etiqueta, descripción, indicador de selección y llamada a la acción para Personas, Mascotas y Familias. Se extrajo a `src/components/memorials/PreviewCategorySelector.tsx` y se integró en `src/components/memorials/FreePreviewForm.tsx`.
- Preservación funcional: las selecciones siguen estableciendo los pares category/story_purpose originales (person/memorial, pet/pet_profile, person/family_album); la selección visual también representa correctamente personal_story, celebration y legacy para personas y otros propósitos de mascota. No cambia el payload, API, validaciones, borradores, privacidad, pagos, persistencia ni reglas de negocio. El selector mantiene el bloqueo durante borrador iniciado, recuperación y error de recuperación.
- Diseño: tarjetas fotográficas con tratamiento editorial, contraste, foco visible, aria-pressed, iconos decorativos ocultos a lectores, layout responsive y reduced-motion. 390 px: columna única y tercera tarjeta horizontal; 625 px: una columna por breakpoint; 1440 px: tres columnas. Sin overflow.
- Canva: se consultaron las referencias existentes Dirección visual InMemori DAHfUfO9cb0 (6 páginas, sistema de identidad, selector Personas/Mascotas/Familias, tipografía editorial y fotografías auténticas) y Dashboard web de InMemori DAHfQ3wFY7Q. No se crearon duplicados ni se guardaron cambios. Figma whoami confirmó asiento View Starter (sin permiso de edición); no se intentó editar ni se creó archivo alternativo.
- Archivos: `src/components/memorials/PreviewCategorySelector.tsx` (nuevo), `src/components/memorials/FreePreviewForm.tsx`, `src/app/globals.css`, `tests/dashboard-workspace.test.ts`, `tests/visual/public-navigation.mjs`.
- Pruebas: se añadió prueba contractual y visual interactiva; CI final run 53037593975 SUCCESS sobre SHA `02e69752135b0e0a00d9a1355cc2bd2636f916cb`. TypeScript, 21 pruebas focalizadas, suite completa 530/530, ESLint y Next.js production build SUCCESS. Dos primeras ejecuciones revelaron aserciones heredadas que seguían apuntando al markup previo al componente y una expresión CSS más estricta que el selector real; se actualizaron las aserciones sin retirar ni reducir cobertura. El último CI quedó 530/530.
- Visual Playwright run 53037398723 SUCCESS sobre SHA `bc7f604d333d08d9809aa4836b422434d144caca`, artefacto public-visual ID 18359982157 con 21 PNG. Se inspeccionaron capturas reales `story-path-selector-390.png`, `-625.png` y `-1440.png`; el componente productivo es idéntico en el commit final posterior, que solo ajustó el regex de una prueba contractual. Interacciones verificadas: selección Personas, Mascotas y Familias, y preservación del estado de historia personal.
- Matriz ponderada recalculada con evidencia verde: UI 89,5×15%=13,425; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 77,255% = **77,26%** (base 77,18%; +0,075 puntos ponderados).
- No se desplegó ni modificó Render o Supabase. El workflow automático Render keepalive preexistente fue disparado por el push y cancelado automáticamente; no se lanzó manualmente ni se modificó su configuración. Mejoras Futuras permanece intacto.


### Hito 324 — bandeja de soporte con navegación master-detail responsive — 2026-12-31
- Se leyeron los cuatro documentos maestros vigentes desde main. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se mantuvo exclusivamente en lectura y sin modificaciones.
- Mejora P0 UI-first independiente en Centro de Administración: la bandeja de soporte usa navegación master-detail en móvil/tablet. Antes, lista e hilo quedaban apilados y obligaban a recorrer la bandeja para responder; ahora, seleccionar una solicitud muestra la conversación y el formulario en una vista enfocada, con «Volver a solicitudes». En escritorio (>=1024 px) lista e hilo permanecen visibles en dos columnas.
- La mejora conserva filtros por estado y tema, búsqueda, actualización, paginación, selección de tickets, historial de mensajes incremental, respuesta, estado destino y modelo append-only. Sin cambios en endpoints, payloads, base de datos, permisos, políticas de privacidad ni lógica de negocio.
- Archivos: `src/components/admin/SupportInbox.tsx`, `tests/support-center.test.ts`, `tests/visual/admin-navigation.mjs`, `.github/workflows/public-visual.yml` (añade SupportInbox al filtro de rutas visuales).
- Validación CI final run 53040894045 SUCCESS sobre SHA `cfe5b59bb85a9df12aadd4b238116a33d6b48018`: TypeScript strict, pruebas focalizadas Support Center 22/22, suite funcional completa 531/531, ESLint y Next.js production build SUCCESS. No se redujo cobertura.
- Visual Playwright run 53040894066 SUCCESS sobre el mismo SHA; artefacto public-visual 18359868853. Se inspeccionaron capturas reales `admin-support-master-detail-390.png`, `-625.png`, `-1440.png`. 390/625 muestran detalle enfocado con regreso a solicitudes; 1440 muestra lista y conversación simultáneas, con el ancho completo correctamente distribuido. El test valida el estado inicial, selección, regreso y dimensiones del panel a los tres breakpoints.
- Canva: se consultaron las referencias existentes Dirección visual InMemori (DAHfUfO9cb0, seis páginas) y Dashboard web de InMemori (DAHfQ3wFY7Q). Se mantuvo paleta marfil/verde profundo/bronce, tipografía editorial y superficies claras; no se creó un diseño duplicado ni se guardaron cambios. Figma whoami confirma asiento View Starter, rol admin pero sin permiso de edición; no se intentó modificar el archivo ni crear uno paralelo.
- Matriz ponderada actualizada desde 77,255% (77,26%): UI 89,5×15%=13,425; Historias 85,0×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 77,285% = **77,29%** (+0,03 puntos ponderados).
- No se desplegó ni modificó Render o Supabase. Los workflows automáticos preexistentes se activaron por los pushes; no se despacharon manualmente. Mejoras Futuras permanece intacto.


### Hito 325 — equilibrio visual de tarjetas y ajuste editorial de portada (en validación)
- Se trabaja desde `main` y se mantienen como referencia los cuatro documentos maestros vigentes. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece solo lectura y sin modificaciones.
- En `src/app/globals.css` se igualó la altura y el ancho de las tarjetas Personas/Mascotas del hero (incluido móvil), se centró el encabezado editorial y la firma «InMemori · Personas y mascotas», y se reestructuró la nota verde para evitar texto comprimido y desbordamientos.
- Prueba visual ampliada en `tests/visual/public-navigation.mjs`: verifica igualdad de dimensiones de tarjetas, centrado del título y firma y ausencia de overflow del bloque editorial en 390, 625 y 1440 px.
- Commits: `aefce00968e0fdd851d1530756b9d1030fcad2d2` (CSS) y `508aa94ab668abd8df51739eb246101172c961fd` (prueba visual).
- CI automático en curso: app-checks run `53044962843`; public-visual run `53044962820`. No registrar incremento ponderado hasta que ambos finalicen SUCCESS y se inspeccionen las capturas reales.
- Matriz conservada provisionalmente en **77,29%**; no hay incremento atribuido antes de la evidencia completa.
- Canva: se consultaron los diseños existentes Dirección visual InMemori `DAHfUfO9cb0` y Dashboard web `DAHfQ3wFY7Q`, sin editarlos ni duplicarlos. Figma confirma asiento View Starter, sin permiso de edición; no se alteró ni duplicó el archivo. No se modificó Render ni Supabase; no se desplegó.


## Continuidad de construcción — Hitos 325 y 326 — 2026-12-31
- Hito 325 cerrado con evidencia: CI app-checks run 53044962843 (#2445) SUCCESS y visual run 53044962820 (#55) SUCCESS sobre SHA 508aa94ab668abd8df51739eb246101172c961fd. Capturas Playwright reales de 390, 625 y 1440 px descargadas e inspeccionadas; tarjetas de Personas/Mascotas equilibradas, jerarquía editorial centrada y sin overflow detectado por las aserciones.
- Matriz ponderada recalculada con evidencia: UI 89,6×15%=13,440; Historias 85,0×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **77,300% = 77,30%**.
- Hito 326 iniciado sobre main: las tarjetas de acciones rápidas del dashboard personal migran de anchors nativos a next/link, manteniendo destinos y contenido, para navegación interna de Next.js y continuidad app-like. Prueba de contrato añadida en tests/dashboard-workspace.test.ts. Commits: 821dc90721e27d0dbce7943e4e13e6903bf455e3 y e2f39310eb0f98f23cce58717b1022d4238d01aa.
- Validación automática de Hito 326 pendiente al registrar: app-checks runs 53045540802 y 53045550802 estaban queued. No atribuir incremento hasta SUCCESS y evidencia suficiente.
- No desplegar ni modificar Render/Supabase sin autorización. No ejecutar workflows manualmente.

## Hito 326 — cierre y Hito 327 — jerarquía de estados de historias — 2026-12-31
- Hito 326 cerrado: app-checks runs 53045540802 (#2446, SHA 821dc90721e27d0dbce7943e4e13e6903bf455e3) y 53045550802 (#2447, SHA e2f39310eb0f98f23cce58717b1022d4238d01aa) finalizaron SUCCESS. TypeScript estricto, pruebas focalizadas, suite de aplicación, ESLint y build Next.js de producción completados correctamente en ambos.
- Hito 327 elegido como mejora P0 UI-first: hacer que el estado de publicación de cada historia y su explicación formen un único grupo visual responsive, evitando que la explicación quede como elemento flex independiente en la cabecera de la tarjeta.
- Implementación en `src/components/dashboard/StoryCollection.tsx`: grupo de estado con ancho completo en móvil, ancho máximo controlado y alineación a la derecha en escritorio. Se conservan etiquetas, contenido, estados, permisos y acciones existentes.
- Prueba contractual añadida en `tests/dashboard-workspace.test.ts`. Commits: `5ea46706265074d1e13bf9bf8ac6c45c65597409` y `5661510f5e458650003248c19d7b38ccc7224be7`. CI automático de Hito 327 pendiente de resultado; no aumentar porcentaje.
- Matriz ponderada conservada: **77,30%**. Mejoras Futuras permanece solo lectura. Sin despliegue ni cambios de Render/Supabase; no se iniciaron workflows manualmente.

- Nota de validación Hito 327: el primer run de test `53046239131` falló en TypeScript por escapes duplicados de una expresión regular del test contractual (no por el componente). Se corrigió sin retirar ni debilitar aserciones; commits correctivos `36bfdcceb66e6c8112f066e6f49f4e4b77284039` y `e21c6ba297132025811af2509e13542f758567e7`. Nueva ejecución automática `53046359448` en curso; el run `53046228236` de la implementación ya superó TypeScript, pruebas focalizadas, suite funcional y ESLint, con build de producción aún en curso. Mantener hito abierto y 77,30% hasta resultados definitivos.

- Actualización de CI: run `53046228236` (#2448), correspondiente al commit de implementación `5ea46706265074d1e13bf9bf8ac6c45c65597409`, finalizó SUCCESS en todos los pasos, incluido Next.js production build. El run `53046359448` (#2450) sobre el test corregido `e21c6ba297132025811af2509e13542f758567e7` ya superó TypeScript y la prueba focalizada; la suite funcional sigue ejecutándose. Hito 327 aún no cerrado.

### Hito 327 — diagnóstico CI y corrección final del contrato — 2026-12-31
- Run `53046359448` (#2451; SHA `e21c6ba297132025811af2509e13542f758567e7`) terminó FAILURE en la suite funcional: 532/533 pruebas pasaron. El único fallo era una aserción preexistente del dashboard que construía una RegExp desde un template string con `\{18\}`; el escape se perdía al construir la cadena y la expresión no reconocía el JSX literal `<Icon size={18} ... />`. No era un defecto de UI ni de la nueva agrupación del estado de historias.
- Corrección no destructiva en `tests/dashboard-workspace.test.ts`: reemplazar la RegExp frágil por `dashboard.includes()` con el fragmento JSX literal; se mantienen las tres comprobaciones para Heart, ShoppingBag y UserRound. Commit `96aa1b7283d709bab10edc56e16773cbecd59d6e`.
- CI automático #2452 (`53048010966`) en curso sobre ese commit; no cerrar Hito 327 hasta que TypeScript, suite funcional completa, ESLint y build estén verdes. La ejecución #2448 (`53046228236`) ya validó la implementación y terminó SUCCESS.
- Evidencia visual: el workflow visual actual no incluye `src/components/dashboard/StoryCollection.tsx` entre sus paths/escenarios; no se atribuyen capturas de otra pantalla a este cambio. No hay aún evidencia visual específica de Hito 327. Mantener 77,30% y la matriz ponderada sin cambios.
- Tres documentos permitidos actualizados append-only. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` consultado en solo lectura, sin modificaciones. Sin deploy ni cambios de Render/Supabase.

- Cierre de validación Hito 327: CI automático #2452 (`53048010966`) sobre commit de corrección `96aa1b7283d709bab10edc56e16773cbecd59d6e` finalizó SUCCESS. Pasaron TypeScript estricto, pruebas focalizadas, suite funcional completa, ESLint y build Next.js de producción. La suite funcional quedó verde tras corregir la aserción de iconos a comparación literal JSX, conservando las tres verificaciones; no se quitó ni omitió ninguna prueba. Hito 327 queda cerrado. Porcentaje ponderado permanece **77,30%**, sin incremento por tratarse de un refinamiento de presentación y test. No existe captura visual específica de StoryCollection: el workflow visual actual no cubre ese componente ni ese recorrido autenticado; se deja explícito en vez de atribuir capturas de otra pantalla. Sin despliegue ni cambios Render/Supabase.

## AUTORIZACIÓN PERMANENTE DE EJECUCIÓN Y OPERACIONES — 2026-12-31

El usuario autoriza de forma expresa y permanente al asistente a decidir y ejecutar, sin solicitar una confirmación individual en cada futura acción, las actualizaciones, modificaciones, correcciones, integraciones y despliegues que determine necesarios o convenientes para construir, validar, mantener y completar InMemori en los espacios y recursos originales del proyecto.

Esta autorización comprende, cuando el asistente determine que corresponde, operaciones sobre:
- **GitHub:** repositorio, rama principal, código, pruebas, documentación, configuración, incidencias y flujos automáticos.
- **Supabase:** base de datos, SQL y migraciones, Auth, Storage, políticas, funciones, configuración e integraciones.
- **Render:** servicios, variables y grupos de entorno, configuración, infraestructura, despliegues y verificaciones de producción.
- **Demás complementos e integraciones conectados:** Canva, Figma, Context7 y cualquier otra herramienta disponible que resulte pertinente para el trabajo.

### Criterios de aplicación
1. No volver a pedir autorización al usuario para cada operación comprendida en esta autorización permanente. El asistente decide el orden, alcance y momento de ejecución según las prioridades P0/P1, la evidencia técnica y las dependencias reales.
2. Antes de actuar, evaluar impacto, seguridad, privacidad, reversibilidad, costos, cuotas, límites de los proveedores y riesgo de interrupción. Elegir la alternativa técnicamente más segura y eficiente; evitar gastos innecesarios y recursos duplicados.
3. La autorización permite realizar despliegues cuando el asistente los considere oportunos y las validaciones previas sean satisfactorias. No exige desplegar cada cambio: el asistente debe decidir responsablemente cuándo conviene publicar y verificar el resultado.
4. Mantener el trabajo en el repositorio y los espacios principales de InMemori; no crear entornos, archivos o proyectos paralelos sin una necesidad técnica justificada.
5. Preservar los cuatro documentos maestros y sus reglas: leerlos antes de cada etapa; actualizar de forma append-only los documentos autorizados; mantener Mejoras Futuras en solo lectura salvo instrucción expresa distinta.
6. No ejecutar acciones manuales de despacho, reintento o cancelación de CI si no son necesarias y justificadas; priorizar los flujos automáticos y corregir las causas reales de los fallos.
7. Registrar en Historial Maestro las operaciones materiales, commits, migraciones, despliegues, resultados de CI, pruebas, evidencias visuales, incidencias, costos relevantes y cualquier limitación.
8. Informar al usuario con transparencia qué se hizo, dónde, con qué evidencia y cuál fue el resultado. Nunca afirmar que un cambio, despliegue o validación tuvo éxito sin confirmación verificable.
9. Esta autorización no sustituye los consentimientos de terceros, las autorizaciones OAuth de titulares, los requisitos legales, las salvaguardas de privacidad ni las confirmaciones que una plataforma exija directamente al titular de una cuenta. Tampoco autoriza publicar contenido privado, revelar secretos o eludir controles de seguridad.
10. Esta sección es la instrucción operativa vigente y prevalece sobre restricciones anteriores de este documento que exigieran volver a consultar al usuario para cada cambio o despliegue en GitHub, Supabase, Render u otros complementos. Las reglas de seguridad, privacidad, control de costos y validación siguen vigentes.

### HITO 328 — contraste de etiquetas de la galería pública
Se incorpora un criterio de contraste robusto para las etiquetas «Personas» y «Mascotas» sobre fotografías variables: cápsula verde oscura translúcida, texto marfil de alto contraste, borde sutil y sombra de lectura. El tratamiento no altera las imágenes, la composición ni la jerarquía editorial; debe conservar legibilidad en móvil y escritorio, con o sin soporte de backdrop-filter. Validar visualmente en 390, 625 y 1440 px y mantener criterios de accesibilidad.


### HITO 329 — validación visual de etiquetas Personas/Mascotas
El ajuste de contraste del Hito 328 debe validarse con Playwright a 390, 625 y 1440 px. La prueba debe comprobar ambas etiquetas, texto marfil, fondo verde oscuro translúcido, borde y forma de cápsula; no basta con comprobar que el CSS existe. Se corrigió además el selector de la prueba de acciones rápidas para consultar el contenedor real `.inmemori-workspace-actions` (el test previo esperaba un landmark `region` que no existe en el componente), conservando las comprobaciones de enlaces, columnas y overflow. Mantener el hito abierto hasta CI visual verde y capturas inspeccionadas; no desplegar antes de la validación.

### HITO 329 — alcance completo de etiquetas de categoría
La cápsula de alto contraste se aplica tanto a las etiquetas de las fotografías del hero (`.inmemori-home-photo figcaption span`) como a las tarjetas de la galería (`.inmemori-story-card figcaption span`). Las pruebas visuales deben comprobar las cuatro etiquetas (Personas y Mascotas en ambos bloques) a 390, 625 y 1440 px, manteniendo el resto de comprobaciones existentes.

### CIERRE HITO 329 — contraste de etiquetas y publicación
- CI automático #2454 (`53056325758`) y Public navigation and visual contrast #57 (`53056325733`) terminaron SUCCESS sobre commit `e9223a3f0e406df1f0925d9e89823f47262cdb49`. La prueba visual ejecutó navegación, interacción, responsive y las cuatro etiquetas Personas/Mascotas del hero y galería a 390, 625 y 1440 px.
- Artefacto visual `18366924967` descargado e inspeccionado: `home-390.png`, `home-625.png`, `home-1440.png`. Las cápsulas oscuras con texto marfil mejoran la lectura sin ocultar las fotografías; no se observó overflow ni desbalance de tarjetas.
- Despliegue Render principal `dep-dcreep740ujc73c6rtl0` para el commit `ba83f6ed544950828bd649f6105b09bb57d67b75` finalizó `live` a las 23:40:53Z; build succeeded y evento `deploy_ended` confirmado. AutoDeploy permanece desactivado; no se alteró configuración del servicio.
- Hito 329 cerrado. Porcentaje ponderado se conserva en **77,30%**: mejora de contraste y legibilidad, sin atribuir un aumento funcional de alcance de producto. Mejoras Futuras permanece intacto y en solo lectura.

### HITO 330 — equilibrio responsive de las tarjetas Personas/Mascotas en tablet
- En el hero de portada, las tarjetas fotográficas .inmemori-home-photo-person y .inmemori-home-photo-pet deben conservar una altura equivalente entre 640 y 1023 px, evitando diferencias perceptibles de protagonismo en tablets. La regla debe ser fluida y acotada al rango tablet, sin alterar los breakpoints móvil ni escritorio.
- Prueba visual ampliada para ejecutar el recorrido público y generar capturas de portada en 390, 625, 768, 800, 1023 y 1440 px. Mantener todos los controles previos de navegación, contraste, interacción y overflow.
- Hito 330 implementado en src/app/globals.css y tests/visual/public-navigation.mjs; commits f85ea8f3a0dff3d46fe7123e0f8504b84f64bc93 y 47c6c997249f00364df7341ea521e997d067772b.
- CI app-checks run 53058535058 y visual run 53058535121: SUCCESS; TypeScript estricto, pruebas focalizadas y funcionales, ESLint, build Next.js y recorrido Playwright visual aprobados. Artefacto visual 18368228447 inspeccionado en capturas de 390, 625, 768, 800, 1023 y 1440 px. No se redujo ni eliminó cobertura.
- Por ser un ajuste de equilibrio visual responsive y ampliación de evidencia, sin nueva capacidad funcional, no se incrementa el porcentaje ponderado: se conserva **77,30%**. Mejoras Futuras permanece en solo lectura.


### HITO 331 — pausa cronometrada y continuidad automática entre hitos

Al finalizar cada hito en proceso, una vez que el asistente haya completado y documentado sus entregables y verificaciones, debe iniciar un período de espera de **1 minuto (60 segundos)** mediante un cronómetro visible y verificable. Durante ese minuto, el hito se considera cerrado y el siguiente todavía no debe comenzar.

Al cumplirse los 60 segundos, el asistente debe iniciar automáticamente el siguiente hito consecutivo, sin requerir que el usuario escriba «Continuar» ni confirme manualmente el paso. La transición debe conservar el contexto del proyecto, el estado real de GitHub/CI, la matriz ponderada y las prioridades pendientes.

#### Reglas operativas y de seguridad
1. El cronómetro comienza únicamente después del cierre real del hito: entregables registrados, validaciones revisadas y estado comunicado. No iniciar la cuenta regresiva mientras haya una operación crítica, validación obligatoria o despliegue en curso.
2. La cuenta regresiva debe mostrar el tiempo restante y, al llegar a cero, emitir una notificación clara de que comienza el siguiente hito. No afirmar que se ha cronometrado o notificado si la plataforma no ofrece una capacidad de ejecución persistente que lo garantice.
3. Si el entorno de ChatGPT no puede mantener un cronómetro activo entre turnos, en segundo plano o con la conversación cerrada, informar esa limitación con claridad. En ese caso, ofrecer/iniciar un temporizador compatible cuando esté disponible y reanudar automáticamente solo si la plataforma realmente permite la ejecución; no simular espera ni prometer una acción futura que no pueda ejecutarse.
4. La transición automática no autoriza saltarse lectura de documentos rectores, análisis de riesgos, pruebas, revisión de CI, evidencia visual, controles de privacidad/costos ni criterios de despliegue.
5. Si el hito queda bloqueado por una dependencia, cuota, costo, permiso o fallo de CI, no declarar su cierre para activar artificialmente el cronómetro. Registrar el bloqueo y continuar únicamente con trabajo independiente seguro; la secuencia de hitos debe reflejar el estado real.
6. Mantener el botón «Continuar» como control visible de continuidad para el usuario, con el número/nombre del siguiente hito y el porcentaje ponderado vigente. El botón es complementario: no sustituye el inicio automático cuando este sea técnicamente posible.
7. Registrar en Historial Maestro el cierre, hora de inicio y fin del período de 60 segundos, hito siguiente iniciado y cualquier limitación de temporización. No inventar marcas horarias ni resultados.

Esta regla se aplica a los hitos de construcción de InMemori desde su incorporación, con prioridad sobre cualquier instrucción anterior que hiciera depender cada transición exclusivamente de un mensaje manual «Continuar», siempre dentro de las capacidades reales de la plataforma.


### HITO 332 — cobertura visual del recorrido gratuito de vista previa
Se prioriza el recorrido P0 de creación gratuita sin registro ni pago: crear borrador, cargar fotografías, intercambiar el token de recuperación por una cookie acotada y abrir la vista previa privada. El test Playwright existente `tests/visual/preview-recovery.mjs` debe formar parte del workflow `public-visual.yml`, no permanecer como script aislado sin ejecución automática. Cubrir 390, 625, 768, 800, 1023 y 1440 px; comprobar ausencia de overflow horizontal, confirmación del borrador, carga de las tres fotografías, intercambio de recuperación y lectura del borrador privado. Guardar capturas por viewport como artefacto CI. Mantener los tests funcionales y de navegación existentes. No afirmar validación ni cerrar el hito hasta que CI funcional y visual terminen SUCCESS y se inspeccionen las capturas.


### HITO 332 — cierre validado de cobertura del recorrido gratuito privado
El Hito 332 se cierra únicamente con evidencia CI y capturas revisadas. El workflow `public-visual.yml` se ajustó para ejecutar `npm run build` y luego `npm run start`, de modo que Playwright valide el recorrido sobre el servidor de producción y no sobre el servidor de desarrollo, evitando el doble montaje de efectos de React Strict Mode que había duplicado el conteo de recuperación en el primer intento. Se conserva la aserción estricta `recoveries === 1`; no se reduce cobertura ni se debilita el test.

Evidencia final: commit `056c8d1a5e3d6ee461447bcfa2df8839ca270ebd`; workflow visual run `53065346770` SUCCESS, incluyendo build de producción, arranque, navegación/contraste y `tests/visual/preview-recovery.mjs`. Artefacto `18371243740` contiene y se inspeccionaron las seis capturas `preview-390.png`, `preview-625.png`, `preview-768.png`, `preview-800.png`, `preview-1023.png` y `preview-1440.png`. En los seis viewports no se observó overflow horizontal ni ruptura de la composición. Las fotografías de la fixture están representadas por recuadros neutros, por lo que estas capturas validan layout/flujo, no la calidad de imágenes reales. El recorrido usa respuestas API simuladas explícitamente como test; no constituye prueba de integración productiva con Supabase.

La compilación Next.js, TypeScript estricto, ESLint y suite funcional ya habían concluido SUCCESS en App checks run `53063599701`; el workflow visual final también construyó correctamente la aplicación en modo producción. No se realizaron cambios de código de producto, Supabase ni Render, y no se desplegó, porque el commit corrige exclusivamente el entorno de ejecución de la prueba. Porcentaje ponderado se mantiene en **77,30%**: la ampliación/estabilización de cobertura automatizada no representa por sí misma una nueva capacidad funcional. Los tres documentos autorizados se actualizaron append-only; Mejoras Futuras permaneció en solo lectura.


## HITO 333 — activación controlada del procesador de eliminación de cuentas — 2027-01-01

- Prioridad P0: el procesador dedicado de solicitudes de eliminación de cuentas estaba instalado y supervisado, pero su compuerta fail-closed `ACCOUNT_DELETION_PROCESSOR_RELEASED` no estaba configurada en el servicio Render principal. Mientras permanecía cerrada, el worker emitía estado `disabled` y no accedía a Supabase/Auth/Storage.
- Revisión previa: Supabase InMemori `sxarcjyqrvxbpudgahat` ACTIVE_HEALTHY; migraciones de privacidad 065, 066 y 070 presentes; tablas de solicitudes, leases, manifiestos, retenciones y verificaciones existentes con RLS habilitado. Consulta remota de `account_deletion_requests`: cero filas en todos los estados. No se encontró ninguna solicitud que pudiera ser procesada durante esta activación.
- Controles verificados en código: el worker solo procesa estados `approved`, `processing` y `verification_failed`; procesa como máximo una solicitud por ciclo; exige aprobación administrativa global mediante el endpoint existente; respeta retenciones y bloqueos; usa leases, manifiesto inmutable, inventario owner-scoped de seis buckets, comprobación de ausencia en Storage y recibos de verificación. Los casos ambiguos se derivan a revisión manual y fallan cerrados.
- Operación: se guardó en el servicio principal Render `srv-dcia3jec6qcc73b60s00` la variable `ACCOUNT_DELETION_PROCESSOR_RELEASED=true`, en modo merge (sin reemplazar las demás variables). Se inició deploy `dep-dcrg1ju8bjmc739ko030` sobre el commit `0a3a4babec10d45f45e5a1ad53fbe619ce3b95c1`. AutoDeploy permanece OFF.
- Estado al registrar: el deploy continúa reportado como `build_in_progress`. El build llegó a generar las 13 páginas estáticas y a recoger los build traces; todavía no existe evento `build_ended`/`deploy_ended` ni confirmación de instancia nueva con heartbeat `idle`. La variable guardada no se considera activa en runtime hasta que el deploy quede LIVE.
- CI de referencia: App checks run `53063599701` y Public visual run `53065346770` SUCCESS en el Hito 332. Los contratos del worker de privacidad y del procesador están presentes en `workers/tests/test_account_deletion_worker.py` y `workers/tests/test_account_deletion_processor.py`; no se afirma una nueva ejecución de CI de Hito 333 todavía.
- No se eliminó ninguna cuenta ni objeto. No se aprobaron solicitudes, no se ejecutó manualmente el worker, no se hicieron escrituras/migraciones Supabase ni cambios adicionales de Render. El cambio de variable solo habilita el procesamiento automático de solicitudes previamente aprobadas.
- Hito 333 permanece **ABIERTO** hasta confirmar deploy LIVE, health del servicio y heartbeat del worker en estado `idle`/`ready`, y revisar que no haya errores. No aumentar el progreso por la mera escritura de la variable: mantener matriz ponderada y baseline **77,30%** hasta evidencia operativa confirmada. Mejoras Futuras permanece en solo lectura y sin cambios.


### Hito 333 — cierre operativo y recálculo ponderado — 2027-01-01

- Deploy Render `dep-dcrg1ju8bjmc739ko030`: **LIVE**, `build_ended/succeeded` y `deploy_ended/succeeded`; Next.js inició y confirmó liveness. El servicio mantiene AutoDeploy OFF.
- En la instancia nueva `srv-dcia3jec6qcc73b60s00-6j4pm`, el worker registró `Account deletion worker started; release latch open`. El supervisor escuchó en el puerto 8765 y respondió repetidamente `GET /healthz 200`. El worker consultó `account_deletion_requests` a Supabase con HTTP 200; no encontró solicitudes elegibles. No se observaron errores del worker en la ventana revisada.
- Se confirmó de nuevo en Supabase que `account_deletion_requests` permanece sin filas. No se ejecutó ni se simuló una eliminación real. La capacidad habilitada procesa exclusivamente solicitudes previamente aprobadas por administración global; las retenciones y rutas de revisión manual permanecen activas.
- CI de aplicación run `53063599701`: SUCCESS (TypeScript estricto, contratos de Soporte, pruebas de aplicación/Wizard/comercial/biografía IA, ESLint y build Next.js). CI visual run `53065346770`: SUCCESS (build/start de producción, Playwright Chromium, navegación/contraste y carga de artefacto). El push documental generó el keepalive `53069362161`, que no es suite de producto y no se usa para sustituir las validaciones anteriores.
- **Hito 333 CERRADO.** La activación de una capacidad operativa P0 en Auth/privacidad se reconoce parcialmente: categoría Auth/privacidad pasa de 70,4 a **70,9** (+0,5 puntos de categoría); no se acredita una eliminación real completada.
- Matriz: UI 89,6×15%=13,440; Historias 85×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 70,9×10%=7,090; Comercio/pagos 65×10%=6,500; B2B 70×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70×10%=7,000. Total **77,350% = 77,35%**.
- No se modificó Mejoras Futuras. No se ejecutaron migraciones ni escrituras Supabase; solo se cambió la variable de activación en Render. Mantener revisión manual de solicitudes ambiguas y supervisar la estabilidad del worker en el siguiente ciclo operativo.


## HITO 334 — compuerta de aprobación explícita del titular para YouTube — 2027-01-01

- Prioridad P0 confirmada mediante auditoría del entorno productivo: el código y la UI del Hito 274 ya exigían aprobación explícita, pero la migración `20261230170000_youtube_owner_upload_approval.sql` no figuraba aplicada en Supabase. La RPC productiva `claim_next_youtube_upload` carecía de filtro por aprobación y la RPC `approve_youtube_upload` no existía. La interfaz por sí sola no era una barrera de privacidad suficiente.
- Se aplicó a Supabase InMemori `sxarcjyqrvxbpudgahat` la migración versionada del repositorio (blob SHA `4530b1f5e5199c7b3a9d8ac48173f39ce4ecdf4c`), registrada como versión `20270101015102` / `youtube_owner_upload_approval`.
- La migración añade `youtube_owner_approved_at` y `youtube_owner_approved_by` a `render_jobs`, una restricción de consistencia para el par de aprobación y la RPC `approve_youtube_upload` con bloqueo transaccional, titularidad del memorial y pago verificado. Claim, renovación, finalización y reintento administrativo requieren aprobación vigente vinculada al titular actual.
- Verificación SQL posterior: ambas columnas existen; `approve_youtube_upload` existe; `claim_next_youtube_upload` exige ambas marcas y verifica que `memorials.user_id = youtube_owner_approved_by`; las cinco RPC críticas solo conceden EXECUTE a `service_role` (anon/authenticated=false). La cola de render/YouTube no contiene trabajos reales, por lo que no se fabricaron filas ni se inició ninguna subida.
- El worker productivo ya ejecuta la defensa fail-closed antes de solicitar credenciales de YouTube o descargar Storage cuando falta aprobación. Render principal continúa LIVE sobre el código de main que incluye esa defensa; no se requirió un nuevo deploy ni cambios de variables.
- CI de aplicación run `53063599701`: SUCCESS en TypeScript estricto, tests focalizados, suite Application/Wizard/commercial/biography AI, ESLint y build Next.js. CI visual run `53065346770`: SUCCESS en build/start de producción, Playwright Chromium, navegación/contraste y artefacto. Ambos runs incluyen la implementación del Hito 274 y sus tests de consentimiento/worker. El fallo temprano de Hito 274 run `52799226516` no se usa como validación final; fue seguido por la suite verde indicada.
- No se subió ningún video, no se cambió la privacidad de videos existentes y no se tocaron datos de usuarios. Se aplicó únicamente el DDL ya versionado; no hubo escrituras de negocio en Supabase.
- **Hito 334 CERRADO.** Se reconoce +0,5 puntos en Multimedia/workers (65,1 → 65,6) por activar en producción el consentimiento explícito y su barrera transaccional, sin afirmar una subida real E2E.
- Matriz ponderada: UI 89,6×15%=13,440; Historias 85×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 70,9×10%=7,090; Comercio/pagos 65×10%=6,500; B2B 70×10%=7,000; Multimedia/workers 65,6×10%=6,560; Infraestructura 70×10%=7,000. Total **77,400% = 77,40%**.
- Mejoras Futuras permaneció en solo lectura y sin cambios.


## HITO 335 — endurecimiento de search_path en RPC SECURITY DEFINER — 2027-01-01

- La revisión de seguridad Supabase detectó siete funciones SECURITY DEFINER ejecutables por usuarios autenticados. La inspección de sus cuerpos confirmó que las operaciones de escritura verifican auth.uid() contra el titular y que las consultas administrativas solo devuelven el grant del usuario actual; por ello no se revocaron permisos necesarios ni se cambió el modelo de autorización.
- Se verificó que las referencias a tablas y funciones de aplicación están calificadas por esquema. Se aplicó la migración 20270101020700_harden_owner_scoped_security_definer_search_paths.sql, que fija search_path='' en finalize_free_memorial_photo, finalize_preview_claim_transfer, get_current_admin_access, is_admin, release_free_memorial_photo, reserve_free_memorial_photo y retry_youtube_upload.
- La migración incluye una aserción transaccional sobre las siete funciones. La primera ejecución de la aserción detectó que PostgreSQL representa el search_path vacío como ""; esa transacción se revirtió íntegramente. Se corrigió el predicado y la migración finalizó SUCCESS.
- Verificación productiva posterior: las siete funciones muestran search_path=""; anon no tiene EXECUTE y authenticated conserva EXECUTE donde la API owner-scoped lo requiere. No se modificaron cuerpos, datos de usuarios, grants ni flujos de negocio.
- Supabase Auth mantiene el aviso de protección de contraseñas filtradas desactivada. La documentación vigente de Supabase confirma que requiere Pro o superior; queda bloqueada sin cambiar el plan ni incurrir en costos.
- Los siete avisos SECURITY DEFINER del advisor permanecen porque el lint detecta la exposición deliberada de RPC autenticadas; la revisión de cada cuerpo confirmó las comprobaciones de titularidad/sesión. El cambio reduce el riesgo de resolución de objetos mediante search_path, pero no se declara que esos avisos hayan desaparecido.
- Render principal permanece LIVE, rama main, AutoDeploy OFF; no se desplegó porque el cambio es exclusivamente de PostgreSQL.
- El commit de migración 4b83516302fbe746acb879c952756f65cb6c8d22 no tiene checks de producto asociados en el estado consultado; solo aparece un keepalive pendiente, que no cuenta como CI funcional. No se afirma una suite verde de Hito 335.
- Se reconoce una mejora parcial de Auth/privacidad de 70,9 a 71,1 (+0,2 de categoría) por endurecimiento productivo verificable; el porcentaje global ponderado pasa de 77,40% a 77,42%.
- Mejoras Futuras permanece en solo lectura y sin modificaciones.


## HITO 336 — auditoría de exposición de RPC y aislamiento RLS — 2027-01-01

- Auditoría de solo lectura del Supabase productivo InMemori: se revisaron las funciones `SECURITY DEFINER`, privilegios `EXECUTE`, configuración `search_path` y tablas con RLS sin políticas.
- Resultado: las RPC públicas `SECURITY DEFINER` inspeccionadas no conceden `EXECUTE` a `anon`. Las siete RPC autenticadas identificadas en el Hito 335 conservan el permiso `authenticated` por ser contratos owner-scoped; las demás funciones de backend no quedan expuestas a `anon` ni `authenticated` según la consulta de privilegios. No revocar permisos sin sustituir y probar el contrato de titularidad.
- Las 42 tablas RLS sin políticas permanecen denegadas por defecto; incluyen colas, journals, auditoría, retenciones y datos internos destinados a acceso mediado por RPC/worker. El aviso del advisor es informativo y no prueba acceso público. No crear políticas amplias para silenciarlo.
- Advisor: no hay incidencias de health; persiste el aviso de protección contra contraseñas filtradas, bloqueado por el plan actual. Los avisos de siete funciones `SECURITY DEFINER` ya están documentados; 38 FKs sin índice y 53 índices no usados son hallazgos de rendimiento informativos, no cambios P0 automáticos.
- Mantener prioridad en validar rutas funcionales reales y contratos de autorización; no realizar cambios SQL especulativos. Sin escrituras de negocio ni migraciones en este hito.


### HITO 336 — comprobación SQL directa complementaria en Supabase — 2027-01-01

- Revisión adicional de solo lectura contra el proyecto InMemori: 51 tablas del esquema public tienen RLS habilitado; 42 carecen de políticas explícitas y permanecen cerradas por defecto. No se añadieron políticas ni se abrió acceso directo.
- Consulta de privilegios/configuración: cero funciones SECURITY DEFINER con EXECUTE para anon; siete funciones SECURITY DEFINER muestran search_path vacío (configuración PostgreSQL `search_path=""`). Esta evidencia complementa, no sustituye, la revisión de cuerpos y contratos owner-scoped documentada previamente.
- Migraciones remotas confirmadas hasta `20270101020835 / harden_owner_scoped_security_definer_search_paths`; no se ejecutaron DDL, escrituras de negocio ni cambios de grants durante esta comprobación.
- Supabase Issues/Advisor sigue mostrando 7 avisos sobre SECURITY DEFINER ejecutables por authenticated, 42 avisos informativos RLS sin políticas y la protección contra contraseñas filtradas desactivada. No se silencian los avisos ni se revocan permisos necesarios sin pruebas de sustitución. La protección de contraseñas permanece condicionada al plan.
- CI consultada para HEAD documental `1cd62a8de8822971cf1c50024c171887c4cd3c63`: solo aparece Render keepalive run `53080557234` pending; no es CI funcional. Los commits funcionales/migración recientes consultados tampoco presentan suite de producto asociada en los runs revisados. No se reintentaron ni despacharon workflows.
- Render InMemori permanece LIVE, rama main, plan Free, AutoDeploy OFF; no se desplegó ni se modificó configuración. La auditoría no detectó una exposición P0 nueva demostrada que justifique una migración o cambio funcional especulativo.
- **Hito 336 permanece cerrado como auditoría de seguridad; no se atribuye una nueva capacidad funcional ni incremento de porcentaje.** Baseline ponderado permanece **77,42%**. La siguiente etapa debe localizar un defecto P0 funcional reproducible antes de modificar producto.


### HITO 336 — evidencia complementaria de administración/runtime — 2027-01-01

- Verificación SQL de solo lectura: un perfil con rol admin y un perfil user; una concesión activa admin/global. Las funciones `get_current_admin_access()` e `is_admin()` filtran por `auth.uid()`; la segunda exige nivel admin y alcance operations/global. Ambas mantienen `search_path=''`. No se modificaron permisos ni datos.
- Render InMemori permanece LIVE en main con AutoDeploy OFF. Los logs revisados muestran healthz 200 repetido y RPC/consultas de workers a Supabase con HTTP 200. No se interpreta conectividad como procesamiento E2E de trabajos.
- No se encontró CI funcional asociada a los commits de auditoría; keepalive no cuenta como validación de producto. No se despacharon workflows.
- No se demostró un defecto P0 adicional en el alcance revisado. Sin cambios de código, DDL, escrituras de negocio ni deploy; porcentaje sin cambio: **77,42%**. Mantener búsqueda de fallas funcionales reproducibles como prioridad siguiente.


### HITO 336 — nota complementaria de verificación de privilegios y runtime — 2027-01-01

- Revisión SQL agregada de las 158 funciones SECURITY DEFINER del esquema public: 0 tienen EXECUTE para anon; 7 tienen EXECUTE para authenticated y son exactamente las RPC owner-scoped ya documentadas; 151 quedan disponibles solo para service_role. Las 7 funciones invocables por authenticated tienen search_path vacío; no hay funciones SECURITY DEFINER invocables por authenticated que carezcan de ese endurecimiento. Esta consulta corrige la lectura inicial de una consulta de conteo que no distinguía los permisos de cada rol: los 151 procedimientos restantes son de backend y no constituyen exposición a usuarios autenticados.
- Las 51 tablas públicas con RLS siguen protegidas; 42 carecen de políticas explícitas y permanecen cerradas por defecto. No se añadieron políticas generales ni se cambió el acceso directo. Los avisos del advisor no demuestran por sí solos una fuga.
- Render principal: servicio InMemori LIVE en main, plan Free, AutoDeploy OFF; healthz del supervisor y llamadas de workers a RPC de Supabase devolvieron HTTP 200 en los logs recientes. Esto confirma disponibilidad/consultas, no procesamiento de trabajos reales ni E2E de producto.
- CI consultada en main: los runs recientes corresponden a Render keepalive; el run 53081246187 está pending y los anteriores consultados están cancelled. No existe evidencia CI funcional nueva para este hito; no se despacharon ni reintentaron workflows manualmente.
- No se encontró una exposición anónima ni un defecto P0 funcional reproducible en el alcance revisado. No se realizaron cambios de código, migraciones, escrituras de negocio ni despliegues. Hito 336 continúa cerrado como auditoría; el baseline ponderado permanece **77,42%**. La siguiente etapa debe priorizar una falla funcional reproducible y no una corrección especulativa de avisos informativos.



### REQUERIMIENTO DE PRODUCTO — CÁPSULAS DE TIEMPO Y MENSAJES PROGRAMADOS PARA EL FUTURO

Incorporar a InMemori un servicio de valor agregado denominado **Cápsulas de tiempo**, destinado a que una persona pueda dejar mensajes personales para sus seres queridos y programar su entrega para una fecha futura determinada. El servicio contempla especialmente a personas que atraviesan una etapa próxima al final de su vida y desean expresar, transmitir o preservar mensajes para sus destinatarios; debe tratarse con sensibilidad, dignidad, privacidad y sin asumir ni inferir diagnósticos o fechas de fallecimiento.

**Alcance funcional requerido**

1. El titular podrá crear una o varias cápsulas y definir fecha y, cuando corresponda, hora y zona horaria de activación/entrega.
2. Cada cápsula podrá contener uno o varios formatos combinados: texto, imágenes, fotografías, audio, video y documentos/archivos compatibles (incluido PDF). Debe conservarse el contenido original con controles de integridad, privacidad y reproducción/visualización; el contenido multimedia no es un complemento limitado a mensajes de texto.
3. El titular podrá designar uno o varios destinatarios y elegir el canal de entrega disponible: WhatsApp, correo electrónico, Instagram, Facebook u otros canales que InMemori incorpore legítimamente. La disponibilidad real dependerá de integraciones oficiales, permisos, políticas y capacidades técnicas de cada proveedor; nunca se debe prometer una entrega por un canal no habilitado ni automatizar accesos contrarios a sus términos.
4. El servicio es de pago. Antes de confirmar la compra, informar claramente el precio, la moneda, el período de conservación incluido, los límites de almacenamiento/tamaño, los canales habilitados y las condiciones de renovación, vencimiento, cancelación y recuperación. El precio y los planes deben ser configurables desde la administración, sin valores monetarios codificados en el cliente.
5. El servidor conservará los mensajes y sus adjuntos durante el período contratado, con almacenamiento privado, cifrado en tránsito y en reposo cuando el proveedor lo permita, acceso restringido, copias/recuperación según política y controles de integridad. La política de retención al vencer el período debe comunicarse antes de la compra y ofrecer aviso y renovación cuando corresponda.
6. La entrega programada debe ejecutarse desde backend mediante tareas durables, idempotentes y reintentables. Registrar estados comprensibles (programada, lista, en proceso, enviada, entregada cuando el proveedor lo confirme, fallida, cancelada y vencida), auditoría mínima y errores sin exponer contenido sensible. No confundir aceptación de una API con entrega efectiva al destinatario.
7. Permitir al titular revisar, editar, reprogramar, cancelar o eliminar una cápsula antes de su entrega, con confirmación para acciones irreversibles. Definir qué ocurre si vence el almacenamiento, el destinatario o canal deja de estar disponible, la cuenta pierde acceso o el servicio se interrumpe.
8. Verificar y normalizar los datos de contacto de los destinatarios cuando el canal lo requiera. Mostrar una vista previa de contenido, destinatarios, canal, fecha, zona horaria y precio antes de programar. No enviar mensajes de prueba o reales sin una acción expresa del titular.
9. Proteger el contenido frente a accesos no autorizados y filtraciones: autorización por titular, aislamiento entre cuentas, URLs temporales de duración limitada si fueran necesarias, secretos en backend, límites antiabuso, registro de accesos y eliminación segura. No exponer contenido, enlaces privados, claves ni metadatos sensibles en logs, analítica pública o respuestas innecesarias.
10. Diseñar el servicio para personas y familias, con lenguaje humano, accesible y no alarmista. La creación de una cápsula no debe requerir que el titular declare una condición médica ni que InMemori verifique un fallecimiento. La fecha programada es la condición de entrega; no inferirla a partir de señales de salud ni activar envíos por fallecimiento salvo que exista un mecanismo separado, explícito, consentido y jurídicamente validado.
11. Documentar requisitos legales, privacidad, consentimiento de destinatarios, derechos sobre imágenes/videos, tratamiento de datos personales, jurisdicciones, proveedores y políticas de mensajería antes de producción. Los canales que no permitan mensajería automatizada o entrega programada deben ofrecer una alternativa compatible, no una integración simulada.

**Criterios de aceptación**

- El usuario puede crear, pagar, programar y administrar una cápsula con texto, imágenes o videos.
- El backend conserva los adjuntos de forma privada durante el período contratado y aplica la política de retención informada.
- La programación sobrevive a reinicios y despliegues; los reintentos no duplican envíos.
- Cada canal se habilita solo después de validar su integración oficial, permisos y condiciones.
- La interfaz distingue entre envío solicitado, aceptado por proveedor y entrega confirmada.
- Se comprueban autorización, privacidad, integridad, límites, pagos, vencimiento, cancelación y recuperación.
- Ninguna cápsula se entrega antes de la fecha y hora configuradas ni a destinatarios distintos de los confirmados por el titular.

**Priorización y ejecución:** incorporar el servicio a la matriz de producto y planificarlo como módulo de valor agregado de pago. Antes de implementarlo, realizar diseño funcional, modelo de datos, arquitectura de almacenamiento/retención, evaluación de proveedores y canales, modelo de cobro y análisis legal/privacidad. No marcarlo como terminado ni aumentar el porcentaje global hasta que existan implementación, pruebas y evidencia operativa verificable.



### IMPLEMENTACIÓN INCREMENTAL — CÁPSULAS DE TIEMPO DE PAGO Y ENTREGA A DESTINATARIOS

El módulo histórico de cápsulas públicas (mensajes de texto vinculados a un homenaje Legado y publicados con consentimiento) NO satisface por sí solo el nuevo servicio de valor agregado de entrega privada programada. Mantener ambos casos separados: publicación pública consentida y entrega privada a destinatarios son modalidades distintas.

La base técnica del servicio de pago se versiona en `supabase/migrations/20270101030000_paid_time_capsule_delivery.sql`:
- catálogo administrable con precio ARS, período de retención, límites y activación; no fijar precio comercial en frontend;
- compra asociada a cápsula, memorial y titular, con precio y retención congelados en la compra, claves idempotentes y referencias de Mercado Pago;
- destinatarios por canal (email, WhatsApp, Instagram, Facebook), guardando el destino cifrado, huella para deduplicación y constancia de consentimiento;
- adjuntos de imagen/video con ruta privada, MIME, tamaño y SHA-256;
- trabajos durables con fecha/hora/zona, estados separados de enviado y entregado, claves idempotentes, leases y recuperación;
- cola de limpieza para objetos al finalizar la retención;
- tablas con RLS y acceso de backend restringido a service_role; bucket privado `time-capsule-private`.

Esta migración y su contrato estático son solo la primera capa. No considerar el servicio implementado hasta completar y validar: checkout separado del plan principal y webhook de pago verificado; APIs de propietario y carga/descarga privada; cifrado/descifrado de destinatarios con gestión de claves; worker y política de retención; adaptadores oficiales por canal; UI de creación, vista previa, compra, programación y administración; consentimiento, avisos, recuperación, pruebas unitarias/integración y validación legal/privacidad. No habilitar un canal que no tenga integración oficial y credenciales verificadas. No desplegar ni aplicar la migración remota sin autorización explícita y revisión de impacto/costo.


## HITO 348 — checkout independiente de cápsulas privadas de pago (2027-01-01)

- El checkout adicional se mantiene separado de `orders` y del checkout de planes. Endpoint autenticado: `POST /api/time-capsules/delivery-checkout`; acepta únicamente `capsuleId` y una clave UUID de idempotencia, nunca precio ni retención aportados por el navegador.
- La reserva usa la RPC `reserve_time_capsule_delivery_purchase`: valida titularidad de cápsula y memorial, exige catálogo habilitado, toma precio y días de retención desde catálogo y persiste snapshots. Repetir la misma clave/cápsula devuelve la misma compra; reutilizarla para otra cápsula falla.
- La preferencia de Mercado Pago utiliza referencia externa igual al ID de compra, importe ARS del snapshot y clave idempotente estable. Se valida HTTPS y host de redirección de Mercado Pago. No se habilita un estado pagado por retorno del navegador.
- El webhook compartido conserva verificación HMAC `x-signature`, request-id y antigüedad; consulta el pago directamente a Mercado Pago y valida referencia externa, moneda e importe antes de invocar `apply_verified_time_capsule_delivery_payment`.
- La RPC solo cambia a `paid` cuando el proveedor devuelve `approved`; calcula vencimiento desde el snapshot de retención y es idempotente para el mismo payment ID. Los pagos pendientes/rechazados no activan la cápsula ni crean jobs de entrega.
- Migración versionada `20270101040000_time_capsule_delivery_checkout.sql`; no aplicada en Supabase remoto. El catálogo no tiene precio sembrado: hasta que administración configure y habilite el registro, el endpoint falla cerrado y no ofrece compra.
- No se implementan aún API de destinatarios cifrados, gestión/carga de adjuntos privados, adaptadores de canales, creación de jobs ni UI. No afirmar que la entrega esté operativa. La siguiente etapa debe definir el cifrado autenticado con secreto del servidor, límites y validación real de MIME/tamaño, rutas privadas y consentimiento.
- No desplegar ni aplicar migraciones remotas sin validación y autorización específica; no asumir que los contratos estáticos prueban la ejecución de PostgreSQL o Mercado Pago.


## HITO 349 — destinatarios cifrados y adjuntos privados (2027-01-01)

- Se incorporan rutas de destinatarios bajo `/api/time-capsules/[purchaseId]/recipients`: GET/POST/DELETE autenticadas, con validación de titularidad de compra, estado `paid` y retención vigente. POST exige confirmación explícita de consentimiento y valida el formato del destino según el canal declarado.
- El destino se cifra en servidor con AES-256-GCM, IV aleatorio de 96 bits, tag de autenticación y AAD versionada. La deduplicación usa HMAC-SHA-256 con clave derivada separada; no se guarda el destino en claro ni se devuelve al cliente. Se requiere `INMEMORI_TIME_CAPSULE_ENCRYPTION_KEY` como secreto base64 de 32 bytes; no guardar el secreto en Git, base de datos ni logs. Rotación y versionado operativo de claves siguen pendientes.
- Los canales email, WhatsApp, Instagram y Facebook solo se pueden guardar como borradores de destinatario. No hay adaptadores oficiales verificados en este alcance: `channel_ready` se mantiene false, no se crean jobs y el worker SQL no reclama jobs de canales no habilitados.
- Se incorpora API de adjuntos bajo `/api/time-capsules/[purchaseId]/attachments`: GET lista metadatos y entrega URL firmada de 60 segundos; POST acepta binario con tamaño declarado y streaming limitado a menor entre el catálogo y 100 MiB; valida firma mágica JPEG/PNG/WebP/MP4/WebM y coincidencia MIME, calcula SHA-256, carga al bucket privado y registra metadata. DELETE valida titularidad y elimina el objeto/registro.
- La migración `20270101050000_time_capsule_private_recipient_media.sql` añade `channel_ready=false`, bloquea claim de jobs sin adaptador y agrega triggers DB para exigir compra pagada/no vencida, coincidencia de titular, límite del catálogo, path de Storage y canal verificado al insertar destinatarios/adjuntos/jobs.
- Las APIs no activan entrega ni crean trabajos; la compra debe seguir pagada y con retención vigente. Los reembolsos/cargos revertidos siguen invalidando retención y cancelando jobs desde Hito 348.
- No se aplicó migración remota. El bucket privado se crea solo al aplicar la migración anterior; por tanto el API de adjuntos no puede considerarse operativo hasta que el esquema y bucket estén aplicados de forma autorizada. No se desplegó ni se configuraron secretos.
- Límites: carga síncrona en memoria con tope duro 100 MiB; no se valida transcodificación/virus/archivos polimórficos más allá de firmas de contenedor; no se completó rotación de clave ni integración oficial de canales. No presentar entrega como disponible. Las pruebas agregadas son contratos estáticos y no sustituyen tests de runtime/Storage/PostgreSQL.


## HITO 350 — validación de capacidad operativa de cápsulas privadas (2027-01-01)

- Se confirma en `main` el baseline de Hito 349 y se verifica el proyecto Supabase InMemori conectado en modo de solo lectura.
- La base remota aún no contiene `time_capsule_delivery_catalog`, `time_capsule_delivery_purchases`, `time_capsule_delivery_recipients` ni `time_capsule_delivery_attachments`; tampoco existe el bucket `time-capsule-private` ni está registrada la migración `20270101050000`.
- La API y la migración versionadas no se consideran operativas hasta que el esquema y Storage existan y se ejecuten pruebas reales. No aplicar migraciones ni configurar secretos sin autorización específica para esa operación.
- Render InMemori permanece LIVE, rama `main`, plan Free y AutoDeploy OFF. No se modificó configuración ni se desplegó.
- La siguiente etapa debe priorizar un checkout reproducible y validación automatizada de runtime/SQL/Storage; luego gestionar la clave de cifrado de forma segura y completar la interfaz de titular sin habilitar canales no verificados.
- No habilitar entregas, crear jobs ni afirmar disponibilidad de canales por el mero hecho de que las rutas estén versionadas.

## HITO 351 — validación ejecutable, retención privada y recuperación de adjuntos (2027-01-01)

- Se mantiene main como rama primaria y se toma 77,42% como baseline de entrada.
- Se recupera un entorno reproducible por GitHub Actions hosted runner, usando Node 20 y npm ci con package-lock.json; no se depende de checkout local ni se repite el diagnóstico DNS.
- Se añade supabase/migrations/20270101060000_time_capsule_delivery_retention_cleanup.sql (solo versionada): vencimiento de compras pagadas, cancelación/eliminación de jobs y destinatarios al expirar o reembolsar, encolado de adjuntos privados, claim con FOR UPDATE SKIP LOCKED, leases, token fencing, confirmación de ausencia Storage y reintentos con backoff. Funciones reservadas a service_role.
- Se implementa workers/time_capsule_delivery_cleanup.py, integrado en workers/queue_worker.py. El worker valida rutas UUID, elimina el objeto exacto, confirma su ausencia antes de borrar metadatos y recupera leases expirados. Su ejecución requiere simultáneamente INMEMORI_TIME_CAPSULE_DELIVERY_STORAGE_READY=true e INMEMORI_TIME_CAPSULE_DELIVERY_CLEANUP_ENABLED=true; ambas quedan false por defecto.
- Se endurece la API de adjuntos para reconciliar un insert ambiguo y persistir un tombstone de limpieza para uploads huérfanos; no se informa éxito si el registro no está confirmado.
- Se agregan pruebas runtime del helper AES-256-GCM (round-trip, tampering, sobre inválido, clave ausente/inválida), detección binaria MIME y SHA-256; pruebas del worker cubren fallos de Storage, respuesta perdida, listado, completion, token stale, path inválido y límites de lote.
- Se actualizan ambas copias de la matriz de seguridad API y las aserciones de inventario a 71 rutas.
- CI verificado: Worker supervisor/retention tests #53189172584 SUCCESS; Docker runtime contract #53189546631 SUCCESS. En ejecución #53190170650: npm ci, TypeScript, contratos de checkout/migración/API, criptografía runtime, Support Center, suite general y ESLint SUCCESS; build Next.js aún en curso al registrar esta nota.
- Supabase InMemori se consultó en solo lectura: no existen todavía las tablas/catálogo/cola time_capsule_delivery_*, bucket time-capsule-private, ni están aplicadas las migraciones 0500/0600. No se aplicó ninguna migración ni se escribieron datos remotos.
- Render workspace InMemori se consultó en solo lectura: servicio en rama main, AutoDeploy OFF. No se modificó el servicio ni se desplegó. Los cambios en render.yaml son únicamente fuente versionada y mantienen los dos release latches sin sincronizar/false.
- La UI de entrega privada pagada no se conecta ni muestra CTA/precio hasta que existan schema, bucket, secreto de cifrado y estado de compra verificable. El gestor actual de cápsulas tradicionales se conserva; no se presenta un flujo ficticio.
- Matriz ponderada: UI 89,6×15%=13,440; Historias 85×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 71,1×10%=7,110; Comercio 65×10%=6,500; B2B 70×10%=7,000; Multimedia/workers 65,7×10%=6,570; Infraestructura 70×10%=7,000. Total 77,430%=77,43%. El incremento de 0,01 puntos globales reconoce el worker de retención implementado y probado; no implica habilitación operativa remota.

- Cierre CI final: application workflow #53190170650 SUCCESS (npm ci, TypeScript, contratos focalizados, crypto runtime, suite de aplicación, ESLint y Next.js production build); container startup smoke #53189912626 SUCCESS (imagen Docker, HTTP liveness y graceful shutdown); worker supervisor/retention #53189172584 SUCCESS; Docker runtime contract #53189546631 SUCCESS. Estos workflows no desplegaron a Render.


## HITO 352 — guardas de retención y validación privada (2027-01-01)
- En `main` se corrige `claim_expired_time_capsule_attachment_cleanup`: el guard de lote ahora rechaza explícitamente `p_limit IS NULL`, además de valores menores que 1 o mayores que 500. El rechazo sucede antes de mutar compras, jobs, destinatarios o Storage.
- Se añade una aserción contractual en `tests/time-capsule-delivery-migration.test.ts` para la condición nula y el error `TIME_CAPSULE_CLEANUP_BATCH_INVALID`.
- Commits: `79de5d6bf2fc7c7bfc5c5f61f74f846db4776817` (SQL) y `08c755ebe38599ecde7de27891cbb673cc68fef8` (test).
- La comprobación del esquema/Storage remoto sigue confirmando que las tablas de compra/destinatarios/adjuntos/cleanup y el bucket `time-capsule-private` no existen. No se aplican migraciones ni se escriben datos remotos.
- No se habilita UI de compra/gestión que pueda aparentar disponibilidad: el catálogo, el pago verificado, la propiedad y el almacenamiento privado aún no son consultables en producción. El gestor tradicional de cápsulas permanece separado. La implementación visual queda pendiente de esas dependencias.
- Los contratos existentes cubren cifrado AES-256-GCM, consentimiento, scope del titular, compra pagada/no vencida, MIME detectado, límite de tamaño, SHA-256 y URLs firmadas breves. En este hito se añade el guard SQL; runtime PostgreSQL/Storage real y CI de los commits quedan pendientes de evidencia.
- No se recalcula el porcentaje: se conserva 77,43% hasta que la corrección y sus pruebas pasen CI y exista avance funcional adicional verificable.


### HITO 352 — addendum CI
- Se crea `.github/workflows/time-capsule-private-contract.yml` para ejecutar con Node 20 y `npm ci` los contratos de checkout, webhook, migración, API privada y criptografía en push/PR de `main`.
- Primera ejecución #53194393509: 13 subtests PASS; el subtest runtime de criptografía no arrancó porque el workflow no incluyó `NODE_PATH=tests/mocks` para el shim `server-only`. Se corrige la configuración del workflow (no se cambia el producto) y se deja nueva ejecución #53194453986 en curso. No se declara CI verde todavía.
- Worker supervisor/retention #53194298274: SUCCESS. El porcentaje continúa 77,43%.


### HITO 352 — cierre de CI focalizado
- La segunda ejecución del workflow de cápsulas privadas #53194453986 finalizó **SUCCESS**. `npm ci` y los contratos de migración/retención, checkout/webhook de Mercado Pago, API de destinatarios/adjuntos y runtime criptográfico finalizaron correctamente con `NODE_PATH=tests/mocks`.
- La primera ejecución #53194393509 queda registrada como fallo de configuración del test runner; la corrección de workflow se verificó en #53194453986.
- Worker supervisor/retention #53194298274: SUCCESS. Esto valida los contratos automatizados, no acredita PostgreSQL/Storage remoto ni entrega operativa.
- Baseline ponderado conservado: **77,43%**. No se contabiliza UI ni habilitación remota.


## HITO 353 — cápsulas privadas: guardas locales y dependencias (2027-01-01)

- Se releen en `main` los cuatro documentos maestros; Mejoras Futuras se mantiene en solo lectura.
- Se corrige en la migración versionada `20270101050000_time_capsule_private_recipient_media.sql` el límite de lote de `claim_due_time_capsule_delivery_jobs`: ahora rechaza explícitamente `p_limit IS NULL`, valores menores que 1 y mayores que 100 antes de reclamar trabajos. Se añade aserción contractual en `tests/time-capsule-delivery-migration.test.ts`.
- Commits de código: `1e7504a729c703d255a5528e22b2b76f3238afeb` (SQL) y `48238d429d842101247634304d9e852aa0d71b90` (test).
- Supabase remoto se consulta en solo lectura. No existen las tablas `time_capsule_delivery_*` y el bucket `time-capsule-private` no existe. Los buckets privados existentes son de otros flujos y no se reutilizan para cápsulas privadas. Las migraciones 0500/0600 no están aplicadas. No se aplica DDL ni se escriben datos.
- Las dependencias se mantienen declaradas/versionadas y bloqueadas por infraestructura: catálogo/compra, Storage privado, clave de cifrado y canales oficiales. El estado `channel_ready` permanece false por defecto y no se crean jobs de entrega para canales no verificados.
- No se incorpora checkout ni administración de compra que aparente una operación real sin catálogo, compra confirmada y Storage privado. Se mantiene el baseline 77,43%; la corrección contractual no aumenta por sí sola una capacidad funcional de producto.
- Render InMemori se consulta en el workspace InMemori; no se modifica configuración ni se despliega. CI focalizado debe confirmarse después de los commits.


### HITO 353 — addendum de CI y ajuste de prueba

- La ejecución #53196308430 sobre el commit SQL terminó SUCCESS, pero precedió a la nueva aserción de test; no se toma como validación del test añadido.
- La ejecución #53196312386 terminó FAILURE: 17/18 subtests pasaron. La nueva aserción se había insertado en el bloque que lee la migración 0300, aunque el guard corregido vive en la migración 0500. Se movió a un test dedicado que lee el archivo correcto mediante commit `c915834c2a808533556e3e84b7566f4c9ef6424c`.
- Al cierre no hay una ejecución CI observable para ese último commit; por tanto la corrección queda pendiente de CI verde. No se declara éxito ni se aumenta el porcentaje.

## HITO 354 — cierre de verificación y dependencias locales (2027-01-01)

- CI #53196389847 (private time-capsule contracts) y #53196389890 (app-checks) finalizaron SUCCESS, ambos sobre c915834c. App-checks completó npm ci, TypeScript strict, contratos de migración/retención, checkout/pagos, APIs de destinatarios/adjuntos, runtime de cifrado/MIME/SHA-256, suites de aplicación, ESLint y build Next.js.
- Se verifican ambos guard SQL: migración 0500 rechaza NULL, <1 y >100; migración 0600 rechaza NULL, <1 y >500.
- Se revisan checkout autenticado, titularidad, catálogo, idempotencia, webhook firmado y consulta independiente del pago al proveedor; además owner scope, compra pagada/no vencida, AES-256-GCM, consentimiento, adjuntos acotados, MIME, SHA-256, URL firmada de 60 segundos y bloqueo de canales con channel_ready=false.
- Supabase remoto en solo lectura: tablas de cápsulas privadas ausentes; seis buckets existentes: memorial-audio, memorial-plates, memorial-preview-temp, memorial-public, memorial-uploads y memorial-videos. Ninguno se reutiliza como time-capsule-private. Migraciones 0500/0600 no aplicadas. Sin escrituras.
- Dashboard existente usa navegación por secciones y datos autenticados de órdenes/historias; no se mezcla con compra privada aún inexistente. UI privada permanece bloqueada para no simular capacidades remotas.
- Render InMemori permanece en main, plan Free, AutoDeploy OFF; sin cambios ni despliegue.
- Sin nuevo incremento funcional atribuible al hito: baseline global 77,43% conservado.


## HITO 355 — revisión reproducible de cápsulas privadas y estado de dependencias (2027-01-01)

- Se releen en `main` los cuatro documentos maestros vigentes; `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se mantiene exclusivamente en lectura y sin cambios.
- Se revisan las rutas `delivery-checkout`, `recipients` y `attachments`, la biblioteca criptográfica, las migraciones 0300/0400/0500/0600 y los contratos automatizados. No se demuestra un defecto nuevo en los guards de titularidad/compra activa, consentimiento, cifrado AES-256-GCM, validación binaria MIME, SHA-256, URLs firmadas de 60 s, reconciliación de registros ambiguos, retención o bloqueo de canales. Las pruebas actuales son mayormente contractuales/estáticas más pruebas unitarias de criptografía; no equivalen a integración PostgreSQL/Storage.
- Supabase remoto, solo lectura: `to_regclass` devuelve NULL para catálogo, compras, destinatarios, adjuntos y jobs de entrega privada; no hay bucket `time-capsule-private`. Permanecen los seis buckets anteriores, sin reutilizarlos. La cadena de migraciones remota no contiene 0300/0400/0500/0600. No se ejecuta DDL ni escritura remota.
- Render InMemori sigue en `main`, plan Free, AutoDeploy OFF; sin cambios ni despliegue.
- Se inspecciona el workflow focalizado de contratos: ejecuta `npm ci` y pruebas Node/tsx, pero no inicia PostgreSQL ni valida el ciclo real de Storage. La integración PostgreSQL/Storage reproducible queda pendiente; no se afirma que haya sido ejecutada localmente ni se incorpora una prueba ficticia. El entorno de checkout/runner local no está disponible a través de las herramientas conectadas de este hito.
- CI de aplicación/contratos #53196389890 y #53196389847 permanece SUCCESS sobre `c915834c`. En `main`, el único run nuevo visible es Render keepalive #53198421234, aún PENDING sobre el commit documental; no es CI de producto ni despliegue. Los keepalive previos #53198391589 y #53198410553 siguen in_progress/cancelled respectivamente al consultar el listado.
- No se altera la UI: el backend remoto no tiene catálogo/compra/adjuntos y Storage privado, por lo que cualquier CTA/estado de compra sería engañoso. No hay nueva capacidad funcional demostrada. Baseline ponderado conservado: **77,43%**.


## HITO 356 — integración PostgreSQL descartable y correcciones SQL demostradas (2027-01-01)

- Se releen los cuatro documentos maestros vigentes desde `main`; Mejoras Futuras queda intacto y en solo lectura.
- Se incorpora un fixture PostgreSQL 16 descartable (`tests/postgres/private-capsule-fixture.sql`) con roles `anon`, `authenticated`, `service_role`, esquemas `auth`/`storage` y tablas base mínimas; `tests/postgres/private-capsule-integration.sql` aplica 0300/0400/0500/0600 en orden y verifica RLS, grants, bucket privado, reserva idempotente, titularidad, confirmación de pago, destinatarios, adjuntos, bloqueo de canal, límites NULL y retención/limpieza. El workflow focalizado arranca un servicio PostgreSQL y ejecuta estas pruebas después de los contratos Node.
- La primera ejecución PostgreSQL #53200227766 aplicó correctamente las cuatro migraciones y pasó los checks de esquema, RLS, grants, bucket, reserva, titularidad, pago, destinatarios, adjuntos, canal y límites NULL. Falló en la ruta real de retención: `claim_expired_time_capsule_attachment_cleanup` tiene `storage_path` como columna de `RETURNS TABLE`; `ON CONFLICT(storage_path)` resultaba ambiguo dentro de PL/pgSQL. Se corrige la migración 0600 usando la constraint explícita `time_capsule_delivery_storage_cleanup_storage_path_key` (commit `052d31ca`).
- Se corrigen además delimitadores dollar-quoted de las tres funciones trigger en la migración 0500, detectados al revisar la sintaxis para ejecución PostgreSQL (commit `0bea655c`). La ejecución #53200227766 confirmó que esas funciones ya compilan y crean los triggers.
- La nueva ejecución focalizada #53200381651 sobre `052d31ca` quedó IN_PROGRESS al último chequeo; no declarar todavía la integración PostgreSQL verde. Worker supervisor #53200381724 SUCCESS. App-checks #53200207608 SUCCESS sobre `b5b668b9`; contratos focalizados #53200227766 FAILURE por la ambigüedad ya corregida.
- Supabase remoto continúa solo lectura: migraciones privadas no aplicadas y tablas privadas/bucket ausentes. Render InMemori conserva main, Free y AutoDeploy OFF; sin cambios ni despliegue.
- No se habilita UI de compra/destinatarios/adjuntos ni canales, al no existir backend remoto. La infraestructura de prueba y correcciones de hardening no se cuentan como nueva capacidad funcional. Global ponderado **77,43%**; UI 89,6.


### HITO 356 — cierre de integración PostgreSQL
- La nueva ejecución focalizada #53200381651 sobre `052d31ca2b67f08e9eb516bc237551d8614fe3a8` finalizó **SUCCESS**. PostgreSQL 16.16 aplicó 0300/0400/0500/0600 desde base limpia; pasó el marker `private_capsule_postgres_integration_ok` y todas las aserciones de RLS/grants, bucket privado, compra idempotente, titularidad, pago aprobado, destinatario, adjunto, canal bloqueado, límites NULL, vencimiento, cola de limpieza y eliminación de metadata solo tras confirmación.
- Worker supervisor #53200381724 SUCCESS. App-checks #53200207608 SUCCESS. La ejecución #53200227766 quedó FAILURE por el conflicto ambiguo de storage_path que se corrigió antes de #53200381651.
- La integración es PostgreSQL descartable con bucket simulado a nivel de catálogo; no es prueba de subida/descarga de bytes contra Supabase Storage remoto. Supabase remoto permanece sin migraciones ni bucket privado. Render no se modifica ni despliega. Baseline global final **77,43%**.


## HITO 357 — ampliación de contratos de cápsulas privadas (2027-01-01)

- Continuar desde main y baseline ponderado 77,43%. Se mantienen los cuatro documentos maestros como referencia; Mejoras Futuras se consulta en modo lectura y no se modifica.
- La integración PostgreSQL descartable amplía la comprobación de grants (SELECT/INSERT/UPDATE/DELETE) para anon y authenticated, RLS habilitada, acceso de service_role, titularidad de cápsulas, rutas de adjuntos, límites del catálogo, MIME permitido, leases de cleanup y reembolsos.
- Corregir el guard de jobs para permitir exclusivamente la cancelación terminal de un job existente cuando se conserva purchase_id, recipient_id y channel. La cancelación debe poder ejecutarse después de que la compra pase a refunded/expired; ninguna creación ni actualización operativa queda exenta de compra activa y canal verificado.
- La integración PostgreSQL usa un servicio descartable de CI. La fila del bucket es fixture; no equivale a subir, descargar o eliminar bytes en Supabase Storage remoto.
- Supabase remoto continúa sin tablas de entrega privada ni bucket time-capsule-private; no aplicar migraciones remotas. Render InMemori sigue en main, Free, AutoDeploy OFF; no cambiar configuración ni desplegar.
- No añadir UI, precios, CTA ni estados simulados. Sin capacidad de usuario final habilitada, no incrementar porcentaje: 77,43%.


## HITO 358 — verificación explícita de aislamiento por rol (2027-01-01)

- Mantener baseline 77,43%. Partir de CI #53202248666 y #53202248672 SUCCESS; leer los cuatro documentos maestros en main. Mejoras Futuras permanece en modo lectura.
- Ampliar la integración PostgreSQL descartable para comprobar todos los privilegios de tabla (SELECT/INSERT/UPDATE/DELETE) de anon y authenticated en las seis tablas privadas, además de RLS y acceso service_role.
- Añadir intentos reales bajo SET ROLE anon y SET ROLE authenticated para verificar que SELECT/INSERT/UPDATE privados fallen por insuficiencia de privilegios, no solo consultar has_table_privilege.
- No afirmar que estas pruebas demuestran Storage binario remoto: el bucket de la integración es una fila fixture. No aplicar migraciones remotas ni cambiar Storage de Supabase.
- Revisión P0/P1 de API: checkout autenticado y reserva owner-scoped; destinatarios y adjuntos exigen compra pagada/no vencida y filtran por owner_id; adjuntos validan content-length, bytes, MIME detectado, tamaño de catálogo, SHA-256 y ruta UUID no reutilizable; URLs firmadas 60 s. No se encontró defecto P0/P1 adicional demostrado en esta revisión.
- DELETE de adjunto elimina primero bytes y luego metadatos; si la segunda operación falla, devuelve 503 y conserva metadatos para reconciliación/reintento. No se cambió este flujo sin una prueba de Storage binario remoto.
- No se añadió UI ni CTA. Porcentaje no aumenta por ampliar cobertura de pruebas; mantener 77,43%.


## HITO 359 — presentación comercial de Cápsulas del Tiempo (2027-01-01)

- La landing principal debe promocionar Cápsulas del Tiempo como beneficio de valor agregado incluido en el plan Legado, con acceso visible desde la navegación y una explicación breve del valor, privacidad y apertura programada.
- La contratación vigente es mediante el checkout del plan Legado (/checkout/legado); no inventar un precio adicional ni presentarlo como add-on independiente mientras no exista un producto/catálogo y checkout de adicional reales.
- Tras pago confirmado, el titular crea/edita hasta 10 cápsulas por homenaje desde la etapa «Cápsulas del tiempo» del editor. Cada cápsula admite título, mensaje de hasta 5.000 caracteres y fecha/hora de apertura.
- La cápsula tradicional y el servicio de entrega privada de pago a destinatarios son productos/flows distintos. No mezclarlos. No prometer adjuntos ni canales de entrega externos en el beneficio actual.
- La publicación requiere consentimiento explícito y homenaje publicado. El mensaje permanece privado para el titular antes de su apertura.
- No declarar la promoción publicada en Render hasta tener despliegue autorizado y evidencia de la URL productiva.


## HITO 360 — evidencia responsive específica de Cápsulas del Tiempo
- Verificar el CI automático de Hito 359 antes de cambiar código. No confundir éxito de build/navegación genérica con evidencia visual de la pantalla nueva.
- El artefacto visual del run #53221182202 no contenía capturas de Cápsulas del Tiempo; por tanto no acreditaba el requisito visual de Hito 359.
- Añadir una prueba Playwright dedicada que recorra la promoción en Inicio y la pantalla «Cápsulas del tiempo» en 390, 625, 768, 1023 y 1440 px; validar CTA real a /checkout/legado, inclusión en Legado, límites publicados y ausencia de overflow; guardar capturas separadas de Inicio y de la pantalla de cápsulas.
- Mantener baseline 77,43% hasta que el nuevo workflow cierre SUCCESS y se inspeccionen las capturas reales del artefacto. No desplegar ni cambiar Render sin autorización concreta.


## HITO 361 — revisión visual y corrección de navegación rápida (2027-01-02)
- Los workflows #53222663181 y #53222659657 terminaron SUCCESS. Se descargó e inspeccionó el artefacto public-visual #18434692152 con capturas reales de Playwright para Inicio y Cápsulas del Tiempo en 390, 625, 768, 1023 y 1440 px.
- Defecto visual reproducible: la barra rápida fija tenía cuatro destinos y solo tres columnas, por lo que el cuarto destino caía a una segunda fila y aumentaba innecesariamente la superposición sobre el contenido visible en tamaños <=1023 px.
- Corregir a cuatro columnas y añadir aserciones responsive de cuatro columnas, altura máxima de la barra y visibilidad del footer al llegar al final de la página.
- La corrección está en main: CSS commit b847aac80241eae049848bae321fbf3ab630d366; prueba commit fc08e90eee23720d9e7f3b859742d2588551ec9e.
- CI posterior a la corrección (#53223775166 visual, #53223775186 checks comerciales) sigue IN_PROGRESS al registrar esta nota. No afirmar cierre de regresión hasta inspeccionar el artefacto posterior y confirmar ambos SUCCESS.
- No se modificó Render ni se desplegó. Mantener baseline global **77,43%** hasta CI verde y evidencia final inspeccionada.

### HITO 362 — cierre de validación responsive de Cápsulas del Tiempo (2027-01-02)
- Los workflows #53223775166 (Public navigation and visual contrast) y #53223775186 (Anonymous preview, commercial landing and partner portal checks) finalizaron **SUCCESS** sobre main, commit `fc08e90eee23720d9e7f3b859742d2588551ec9e`.
- El workflow visual completó build de producción, arranque, comprobación de navegación/contraste y carga de artefacto. Se descargó `public-visual` #18435043463 (30.883.463 bytes; SHA-256 `d4e6fa0c7f94399add41070a60966da157d2053d19585fd0c215cc32d135c0b1`) y se inspeccionaron sus 56 PNG.
- La evidencia incluye Inicio y Cápsulas del Tiempo a 390, 625, 768, 1023 y 1440 px; capturas de viewport móvil/tablet y capturas de página completa. Se verifica la navegación rápida en cuatro columnas y el límite de altura <=100 px en 390/625/768/1023, ausencia de overflow horizontal, CTA a `/checkout/legado`, límites/claims publicados y footer por encima de la barra fija al final del scroll. Escritorio 1440 conserva navegación principal con Cápsulas del tiempo activa.
- La corrección CSS de cuatro columnas y la regresión Playwright quedan verificadas; no se observó otro defecto reproducible en el alcance de este hito. Hito 361 queda cerrado con evidencia posterior a la corrección.
- No se realizaron cambios en Render, despliegues, migraciones ni escrituras remotas. No se creó asset gráfico nuevo porque la intervención era de layout; Canva/Figma quedan para necesidades reales de piezas gráficas. Baseline ponderado global sin cambio: **77,43%**.


## HITO 363 — accesibilidad y estado activo de navegación pública (2027-01-02)
- La inspección del componente `ModernLandingShell` confirma que la navegación rápida responsive y la navegación principal de escritorio ya exponen `aria-current="page"` para el destino activo; no se encontró defecto de implementación en el componente.
- Se amplía `tests/visual/time-capsules.mjs` para comprobar que, tras navegar a Cápsulas del Tiempo, el botón «Cápsulas» anuncia `aria-current="page"` en móvil/tablet y «Cápsulas del tiempo» lo anuncia en escritorio. La prueba se ejecuta en los cinco anchos existentes: 390, 625, 768, 1023 y 1440 px.
- La aserción es cobertura de regresión accesible, no una nueva capacidad funcional; baseline ponderado global permanece **77,43%** hasta CI SUCCESS.
- No desplegar Render ni modificar Supabase remoto. Mejoras Futuras permanece solo lectura. Usar Canva/Figma solo si aparece una necesidad real de asset visual, no para sustituir una validación de semántica accesible.


### Hito 363 — estabilización de captura del estado activo
La inspección de las capturas de viewport mostró que la imagen podía tomarse durante la transición CSS de 160 ms, aunque la aserción semántica ya hubiera pasado. Se añadió espera explícita a que el botón activo alcance el color de estado seleccionado y se verifica que Inicio no conserve `aria-current` en la pantalla Cápsulas. Commit: `b3a12fa6c925d493e4df3207a20cfb1c021ffd84`. CI y nuevo artefacto pendientes; no cerrar hasta inspeccionarlos. Baseline 77,43%.

### Cierre Hito 363 — evidencia final (2027-01-02)
- CI del commit `b3a12fa6c925d493e4df3207a20cfb1c021ffd84`: workflow #53228025522 Public navigation and visual contrast SUCCESS y #53228025514 Anonymous preview, commercial landing and partner portal checks SUCCESS; ambos en intento 1, sin reintentos manuales.
- Artefacto nuevo #18437575346 (`public-visual`, 56 PNG, 30.644.776 bytes) descargado e inspeccionado. Las capturas `time-capsules-viewport-{390,625,768,1023}.png` y `time-capsules-1440.png` muestran el destino Cápsulas seleccionado en verde oscuro tras el cambio de página; en escritorio queda resaltado «Cápsulas del tiempo» en la navegación principal.
- La prueba Playwright verifica `aria-current="page"` para Cápsulas en 390, 625, 768, 1023 y 1440 px; para los cuatro anchos responsive también espera el fondo activo `rgb(32, 59, 50)` y confirma que Inicio no conserva `aria-current`. El workflow completó el build, prueba y publicación del artefacto. No se observan defectos en el alcance inspeccionado.
- Hito 363 cerrado con evidencia CI + artefacto visual. Baseline ponderado global se mantiene en **77,43%**: esta etapa añade cobertura de regresión/accesibilidad y sincronización de evidencia, no una nueva capacidad funcional.
- No se desplegó Render ni se modificó Render/Supabase remoto. El documento Mejoras Futuras permaneció intacto y en solo lectura.



### Hito 364 — recuperación consistente al eliminar adjuntos privados (2027-01-02)
- Hallazgo de revisión: el endpoint DELETE de adjuntos eliminaba primero el objeto privado de Storage y luego el registro SQL. Si el borrado SQL fallaba, el metadato quedaba apuntando a un objeto inexistente y no se creaba una tarea durable de recuperación.
- Corrección en `src/app/api/time-capsules/[purchaseId]/attachments/route.ts`: registrar primero una tombstone en `time_capsule_delivery_storage_cleanup`, eliminar el metadato después y ejecutar el borrado inmediato de Storage al final. Si Storage no completa, responder con `cleanup_pending` y conservar la cola para el worker con lease; si la confirmación de cola falla, no iniciar la eliminación.
- Regresión añadida en `tests/time-capsule-private-api.test.ts`: comprueba el orden tombstone → metadato → Storage y la respuesta de limpieza pendiente. La cola y el worker ya existentes proporcionan recuperación de fallos y finalización token-fenced.
- Commits: `31a1a059ce58184d1aa3c04f320d7909f6c32077` (corrección) y `3292041aad062ef39b75166e5f8944ea7e787881` (regresión). Workflows #53229504037 (private time-capsule contracts) y #53229504052 (application checks) pendientes de cierre; no declarar el hito cerrado hasta SUCCESS y revisar logs si falla.
- No se aplicaron migraciones ni escrituras remotas de Supabase, no se modificó ni desplegó Render. Mejoras Futuras permanece sin cambios. Baseline ponderado global provisional sin cambio: **77,43%**; esta corrección es robustez/consistencia y no se contabiliza como nueva capacidad funcional hasta evidencia final.


## HITO 365 — revisión de recuperación de adjuntos privados (2027-01-02)
- Verificar el cierre del Hito 364 antes de abrir otro cambio: #53229504037 y #53229504052 finalizaron SUCCESS sobre el commit `3292041aad062ef39b75166e5f8944ea7e787881`, ambos en intento 1.
- Revisar en main el endpoint de adjuntos, la cola de tombstones, la migración de retención, el worker de limpieza y sus pruebas. Confirmar el orden tombstone → metadato → Storage, ausencia confirmada antes del ACK, lease token-fenced y reintento con backoff.
- En el alcance revisado no se reproduce un nuevo defecto P0/P1 que justifique modificar código. No introducir cambios especulativos ni interpretar pruebas unitarias/contratos como evidencia de Storage binario remoto.
- Mantener baseline ponderado global **77,43%**: la etapa cierra una revisión de robustez y CI, sin habilitar una nueva capacidad de usuario final.
- Sin despliegue ni cambios de Render; sin migraciones ni escrituras en Supabase remoto. Mejoras Futuras permanece intacto y en solo lectura.


## HITO 366 — hardening CSRF de mutaciones autenticadas (2027-01-02)
- Hallazgo P1: cuatro endpoints autenticados por cookie no aplicaban la protección CSRF existente: checkout principal, recuperación de pago, reclamación de pedidos de aliados y checkout de entrega privada de cápsulas.
- Corrección: incorporar `isCrossSiteMutation(request)` como primera comprobación de cada POST, antes de leer el cuerpo, resolver sesión o ejecutar operaciones de negocio. Se conserva compatibilidad con las solicitudes same-origin y los mecanismos de autenticación explícita de servidor previstos por el helper.
- Regresión: `tests/csrf-api-coverage.test.ts` verifica los cuatro endpoints y los casos de origen externo, origen null, metadatos ausentes, same-origin, Bearer y webhook firmado. Se agregó el archivo al script explícito `test:preview` de `package.json`.
- Commits de código: `2cb134fb91ab76ddd0665699c2d5e4621fb70403`, `4dc4a6d13218e455bca920cf0a61a0b09b794c72`, `94ab1d43f6293bace9041524e6afb1dce5f663cf`, `ecbd6eeb0b36b9b8411bac59ac9e3a114c86a2a1`, `24d0eeb74e9f9d3e10a722d012415d389fc232a9`, `5b0cf0e66a926ba6c7e07bf33eaba87529e7e63b`.
- CI #53231935358 sobre el commit `5b0cf0e66a926ba6c7e07bf33eaba87529e7e63b`: dependencias, npm audit informativo, TypeScript estricto, contratos de cápsulas/pagos/adjuntos, criptografía/binarios, Support Center, suite de aplicación y ESLint SUCCESS; build de producción en curso al registrar esta nota. No cerrar el hito hasta resultado terminal SUCCESS.
- No se desplegó ni modificó Render; no se aplicaron migraciones ni escrituras remotas en Supabase. Mejoras Futuras permanece intacto y en solo lectura. Baseline ponderado: **77,43%** (hardening de seguridad sin nueva capacidad funcional visible).


### CIERRE HITO 366 — CI final y evidencia (2027-01-02)
- Workflow #53231935358 SUCCESS, intento 1, commit `5b0cf0e66a926ba6c7e07bf33eaba87529e7e63b`: instalación, auditoría informativa, TypeScript estricto, contratos de cápsulas/pagos/adjuntos, cifrado/binarios, Support Center, suite completa de aplicación (incluye `tests/csrf-api-coverage.test.ts`), ESLint y build Next.js de producción, todos SUCCESS.
- Workflow #53231886383 SUCCESS, intento 1, commit `ecbd6eeb0b36b9b8411bac59ac9e3a114c86a2a1`: contratos de entrega privada, pruebas y migraciones sobre PostgreSQL efímero SUCCESS. Workflow de Docker runtime contract #53231886315 SUCCESS. El smoke de contenedor #53231935382 permanece complementario/en curso al cierre; no bloquea la verificación de los guards CSRF y no se interpreta como despliegue Render.
- Corrección P1 cerrada: las cuatro rutas autenticadas de checkout/reclamación rechazan solicitudes cross-site antes de procesar sesión, cuerpo o efectos secundarios; pruebas cubren origen cross-site/null/ausente, same-origin y credenciales explícitas de servidor.
- Documentación de cierre: `docs/INMEMORI_HITO_366_CIERRE.md`. Sin Render deploy/config changes y sin Supabase remoto writes/migrations. Mejoras Futuras intacto. Baseline global **77,43%**.



## Hito 368 — ciclo de vida de adjuntos multimedia de cápsulas
- La interfaz debe permitir eliminar individualmente un adjunto mientras la cápsula esté bloqueada; la operación requiere autenticación, titularidad verificada en servidor y confirmación del usuario.
- El servidor debe retirar el objeto del bucket privado antes de borrar sus metadatos. Si Storage falla, conservar metadatos y ofrecer reintento; no confirmar una eliminación no verificada.
- Al eliminar una cápsula completa, retirar todos sus objetos multimedia privados antes de ejecutar la eliminación DB en cascada. Ante un fallo parcial, conservar la cápsula y permitir reintento; nunca dejar que una cascada elimine metadatos mientras los objetos permanecen deliberadamente sin limpiar.
- Las URLs firmadas son temporales y no sustituyen autorización de servidor. No exponer rutas internas de Storage ni secretos.
- Las pruebas deben cubrir titular/no titular, estado bloqueado/liberado, eliminación individual, fallo de Storage, fallo DB y limpieza de todos los adjuntos al eliminar la cápsula.
- La entrega programada a terceros requiere consentimiento explícito, canal verificado y adaptador real autorizado; no simular envío ni declarar entrega exitosa por crear un job.


### Hito 368 — cápsulas multimedia sin texto obligatorio
Una cápsula puede contener únicamente fotografías, vídeos, audios o PDF: título y fecha de apertura siguen siendo obligatorios, pero el mensaje escrito es opcional. La UI, el esquema Zod y la función SQL segura deben aceptar este caso de forma coherente. La creación conserva todos los controles de titularidad, elegibilidad del plan, cupo y fecha futura.


## HITO 374 — Worker supervisado de limpieza de multimedia de cápsulas

El ciclo de vida de los adjuntos multimedia de cápsulas debe incluir un worker de limpieza durable para la cola `time_capsule_media_storage_cleanup`, integrado al supervisor general. El worker debe reutilizar los RPC con lease y token fencing existentes, eliminar únicamente objetos con paths validados, confirmar su ausencia en Storage antes del ACK y liberar el lease con backoff ante errores. Debe publicar heartbeat/estado independiente y reiniciarse sin afectar a los demás workers.

**Fail-closed obligatorio:** el worker arranca en modo heartbeat-only y no crea cliente Supabase ni realiza consultas, escrituras o llamadas Storage mientras no estén activados simultáneamente `INMEMORI_TIME_CAPSULE_MEDIA_STORAGE_READY=true` y `INMEMORI_TIME_CAPSULE_MEDIA_CLEANUP_ENABLED=true`. La habilitación exige bucket y migraciones aplicados y verificados en el entorno correspondiente, además de autorización explícita para ese entorno. No configurar esos flags ni habilitar el worker durante una etapa que prohíba escrituras remotas.

La cobertura debe verificar ambos flags, cero I/O con la compuerta cerrada, un lote acotado cuando esté abierta, heartbeat, supervisión, reinicio y ausencia confirmada antes de ACK. No declarar la limpieza productiva disponible por pruebas simuladas o locales.


### CIERRE HITO 374 — evidencia CI (2027-01-02)

El Hito 374 queda cerrado tras verificar los resultados terminales: container startup smoke #53293252093 SUCCESS (build de imagen y HTTP liveness/graceful shutdown), smoke #53293239537 SUCCESS, smoke #53293232379 SUCCESS, Docker runtime contract #53293385129 SUCCESS (283 pruebas, OK) y Worker supervisor unit tests #53293239502 SUCCESS. El fallo intermedio de contrato se debió a una entrada ausente en la segunda copia histórica del inventario API; ambas matrices quedaron sincronizadas y el workflow posterior pasó.

El worker se considera implementado, supervisado y empaquetado; **no se considera activado en producción**. La prueba de compuerta abierta utiliza dependencias simuladas. No se habilitan flags, no se modifica Supabase remoto, no se aplican migraciones ni se realizan operaciones Storage remotas. No se cambia ni despliega Render. El baseline ponderado permanece **77,48%**: no se suma progreso por CI/build sin una capacidad funcional adicional validada. Ver el cierre y la matriz en `docs/HISTORIAL_MAESTRO_INMEMORI.md`.


### HITO 375 — condición de ejecución y evidencia (2027-01-02)

Antes de atribuir avance funcional, el agente debe disponer de un checkout ejecutable del commit vigente de `main` y de un entorno local desechable para las pruebas que dependan de PostgreSQL/Storage. La lectura del repositorio mediante API y el éxito de un workflow HTTP keepalive no sustituyen ejecución de pruebas, validación de endpoints ni evidencia E2E.

En la revisión inicial del Hito 375 se verificó `main` en `6d32864392005875cbf6b4550bacec1e9434b205`, se consultaron los cuatro documentos maestros y el workflow #53294332427 (Render keepalive) terminó SUCCESS. No hubo checkout local ni stack Supabase local disponible en la sesión; por ello no se incorporó código funcional ni se declararon pruebas locales/E2E. No modificar Supabase remoto ni Render bajo la restricción vigente. Mantener el baseline ponderado en **77,48%** y el hito abierto hasta disponer de runner y evidencia real.


### CIERRE HITO 375 — verificación E2E local de Storage privado (2027-01-02)

Se incorporó un runner reproducible de GitHub Actions que instala Supabase CLI, inicia un stack local desechable, aplica todas las migraciones del repositorio, ejecuta pruebas contra la API real de Storage local y detiene los contenedores incluso ante fallo. El E2E valida bucket privado, límite/MIME, carga binaria, denegación anónima, lectura mediante URL firmada temporal, caducidad, eliminación y ausencia posterior del objeto. Las llamadas se realizan contra `API_URL` local con claves generadas por Supabase CLI; no se utilizan credenciales ni servicios remotos.

Se corrigieron durante la validación el formato de variables exportadas, el uso de WebSocket no disponible en Node 20, la ruta de la URL firmada y la lectura prematura de cuerpos HTTP. También se repararon aserciones de inventario API que fijaban un total histórico y un orden accidental.

**Evidencia final en `main`, commit `6dbb2387f0a7bc6b1eae3766fc0badfa49b58daa`:** workflow #53300354464 SUCCESS (Supabase local, migraciones completas y 2/2 pruebas E2E aprobadas, limpieza del stack correcta); workflow #53300354473 SUCCESS (TypeScript, contratos de cápsulas/pagos/adjuntos, criptografía/binarios, Support Center, suite de aplicación, ESLint y build de producción). No se modifica Supabase remoto ni Render; no se despliega ni habilita worker productivo. El trabajo es de verificación y hardening, no añade una capacidad nueva de usuario: mantener el baseline ponderado en **77,48%**. Hito 375 cerrado. Mejoras Futuras sigue siendo solo lectura.


### HITO 376 — creación de cápsulas multimedia sin campo de texto (2027-01-02)

**Capacidad P1 implementada en `main`:** se eliminó la discrepancia entre el editor de cápsulas (que ya indicaba que el mensaje era opcional) y el contrato de creación de la API (que exigía la propiedad `message`). `timeCapsuleCreateSchema` ahora admite que el campo se omita y lo normaliza a cadena vacía, manteniendo título, fecha con zona horaria, límites de longitud, validación temporal, titularidad, elegibilidad de plan y creación SQL segura. El editor muestra «Mensaje (opcional)» y explica que se pueden adjuntar fotos, vídeos, audios o PDF después de crear la cápsula. La API ajusta el texto de validación para no presentar el mensaje como obligatorio.

**Archivos modificados:** `src/lib/time-capsules.ts`, `src/components/memorials/MemorialTimeCapsulesManager.tsx`, `src/app/api/memorials/[id]/time-capsules/route.ts`, `tests/time-capsules.test.ts`.

**Commits funcionales:** `da963d45b1a9c5d8be5de6f8daa658a2abb7e09c`, `6cc46ff17a9fd18393d1d746aa01a8a62f5a7a39`, `2821cacaa9b9cfdfe009e2fca99aed3370f3edbc`, `c84711bd726f780790a1553dbc1e71df65ad9265`, con corrección de formato de regresión en `248cdbf98056d79611f6bd4949d5c18060df6a75`.

**Verificación:** workflow de aplicación #53304102715 SUCCESS sobre `248cdbf98056d79611f6bd4949d5c18060df6a75`: instalación reproducible `npm ci`, auditoría informativa, TypeScript estricto, contratos de migración/retención de cápsulas, checkout/pagos, API privada, criptografía/binarios, Support Center, suite de aplicación, ESLint y build Next.js de producción SUCCESS. La regresión comprueba mensaje vacío y propiedad omitida con normalización a `""`. Un primer intento (#53304002469) falló por un literal de salto de línea mal formado en la prueba; se corrigió y la ejecución posterior completa pasó. No se despachó ni reintentó manualmente CI.

**Entorno y límites:** no se necesitó una migración nueva ni una escritura remota; la migración existente `20270102020000_time_capsule_media_first.sql` ya acepta mensaje vacío. No se aplicó ninguna migración ni se hicieron escrituras en Supabase remoto. Render permaneció sin cambios ni despliegues; un workflow automático Render keepalive #53304102700 quedó pendiente tras el push, sin acción manual. No se declara habilitado Storage remoto ni entrega a terceros.

**Matriz ponderada:** se reconoce +0,5 puntos en Multimedia y workers (66,2 → 66,7), al completar y verificar la creación de cápsulas con contenido exclusivamente multimedia. UI/UX, Historias y memoriales, Administración, Auth y privacidad, Comercio y pagos, B2B e Infraestructura e integraciones no cambian. Con pesos históricos, el aporte global pasa de 77,48% a **77,53%** (+0,05 puntos porcentuales). Hito 376 cerrado con evidencia de CI; Mejoras Futuras permanece intacto y solo lectura.


### HITO 377 — renovación automática de accesos multimedia privados (2027-01-02)

**Capacidad P1 implementada en `main`:** el componente `TimeCapsuleMedia` renovaba los enlaces firmados solo al montar, cargar o eliminar un archivo. Como el endpoint emite URLs firmadas con vigencia de 60 segundos, una cápsula que permanecía abierta podía mostrar medios con enlaces caducados. Se añadió renovación automática antes del vencimiento más próximo (10 segundos de margen), limpieza del temporizador al desmontar/cambiar adjuntos y actualización al volver a hacer visible una pestaña suspendida. Una renovación correcta limpia el error anterior. Se eliminó además una línea de tipo/tamaño duplicada en cada adjunto.

**Archivos modificados:** `src/components/memorials/TimeCapsuleMedia.tsx`, `tests/time-capsule-multimedia.test.ts`, `.github/workflows/supabase-storage-e2e.yml`. El workflow de Storage local ahora se activa también ante cambios en el componente de multimedia o su contrato de regresión, además de cambios en migraciones/configuración/E2E.

**Commits:** `5430affbb12ec541ab362a9c441dedc433d11e6a` (renovación UI), `660bc732a4529f8bd3f1c1dd8dc4598aabf3a8f2` (regresión inicial), `08263f0b85b372ece22d3ef81e33bb0565868c31` (corrección de la aserción), `bc043b5d0a62212b7f378623bf33e14b533a8166` (trigger E2E local).

**Evidencia CI final:** workflow de aplicación #53310567684 SUCCESS sobre el commit de pruebas corregido: TypeScript estricto, contratos de cápsulas/pagos/adjuntos, suite de aplicación (**572 pruebas; 571 pass, 1 fallo inicial de aserción corregido antes de esta ejecución final**), ESLint y build de producción SUCCESS. Workflow Supabase local #53310596089 SUCCESS: stack desechable iniciado, migraciones aplicadas exclusivamente a la base local, E2E de Storage privado completado (carga binaria, denegación anónima, URL firmada, expiración y eliminación) y stack detenido correctamente. El contrato nuevo verifica renovación anticipada, refresh al recuperar visibilidad y limpieza del timer. La renovación de interfaz se verifica mediante contrato automatizado estático/CI; no se afirma una prueba de navegador real.

**Entorno y límites:** el E2E usa Supabase local desechable; no hubo escrituras, migraciones ni operaciones Storage contra Supabase remoto. No se modificó ni desplegó Render. Los pushes dispararon workflows automáticos Render keepalive, que quedaron pendientes/cancelados; no se ejecutó ninguna acción manual de Render. Mejoras Futuras no se modificó.

**Matriz ponderada:** Multimedia y workers sube de 66,7 a **66,9** (+0,2) por renovación automática de enlaces privados temporales y recuperación al volver a la pestaña. Las demás áreas no cambian. Con peso del 10%, el aporte global aumenta +0,02 puntos porcentuales: **77,53% → 77,55%**. No se atribuyen puntos adicionales por CI, cambios del trigger ni documentación.

**Hito 377: CERRADO** con la limitación explícita de no haber ejecutado un E2E de navegador para el temporizador/visibilidad.


### HITO 378 — resiliencia de renovación de enlaces multimedia privados

La renovación de URLs firmadas debe recuperarse de fallos transitorios de red sin requerir que la persona cierre y vuelva a abrir la cápsula. Después de un fallo, reintentar con intervalo de cinco segundos mientras el componente siga montado; al volver a primer plano, cancelar el temporizador anterior y solicitar una renovación inmediata. Las renovaciones simultáneas deben compartir una única solicitud en curso para evitar carreras y tráfico duplicado. La limpieza de temporizadores y listeners al desmontar es obligatoria. La cobertura debe incluir deduplicación, reintento, recuperación al recuperar visibilidad y limpieza; no declarar prueba de navegador real si solo existe contrato automatizado. Baseline de partida del Hito 378: **77,55%**.


### HITO 379 — corrección de contrato de regresión y disciplina de cierre CI (2027-01-02)

Una prueba de renovación multimedia no debe exigir una forma antigua del callback cuando el componente ya implementa reintento asíncrono. Las aserciones deben describir el comportamiento observable del código actual sin debilitar cobertura de expiración, reintento, recuperación de visibilidad, deduplicación de solicitudes ni limpieza de recursos. Un fallo de aserción debe investigarse con el log de la ejecución exacta; no se debe etiquetar como defecto de producto sin evidencia. El hito permanece abierto hasta que CI de aplicación confirme TypeScript, suite, ESLint y build. No ejecutar workflows manualmente ni reintentar jobs; esperar la ejecución automática del push. Mantener Supabase remoto sin escrituras/migraciones y Render sin cambios ni despliegues.

### HITO 380 — precisión del contrato de programación de renovación multimedia (2027-01-02)

La inspección del log de CI #53314518303 demostró que el fallo restante no correspondía al callback asíncrono descrito en la anotación previa: la prueba esperaba erróneamente que `Math.max(5, nextExpiry - 10)` se multiplicara directamente por 1000. La implementación calcula primero los segundos de espera y aplica `Math.max(1, delaySeconds) * 1000` dentro de `schedule`, por lo que el contrato de prueba no reflejaba la estructura real. Se corrigió la prueba para verificar por separado la llamada `schedule(Math.max(5, nextExpiry - 10))` y la conversión/limitación interna a milisegundos. No se alteró la lógica funcional del componente. Commit `c7994b4e7ca52fda81679be8924d1af8deeacf0e`. CI de aplicación #53314706166 y Supabase local #53314706060 están pendientes/en cola al registrar esta entrada; no declarar cierre hasta resultados terminales exitosos. Sin escrituras/migraciones Supabase remotas, sin cambios/despliegues Render. Mejoras Futuras permanece intacto. Baseline 77,55%; esta corrección de prueba no aporta puntos.


### HITO 381 — cierre de corrección de contrato multimedia y CI (2027-01-02)

La corrección de la aserción de temporización del Hito 380 quedó validada. Commit 1058560032abd64dd6ebe962ab225a9514fda03c. Workflow de aplicación #53315675253 SUCCESS y workflow Supabase local #53315675238 SUCCESS. El E2E local confirmó carga privada, denegación anónima, lectura firmada temporal, expiración y eliminación; las migraciones se aplicaron únicamente al stack local desechable. La corrección fue test-only y no incorpora capacidad de usuario: mantener baseline ponderado **77,55%**. Sin escrituras/migraciones Supabase remotas ni cambios/despliegues Render. Mejoras Futuras permanece intacto y solo lectura. Hito 381 cerrado.

### HITO 382 — renovación resiliente de enlaces multimedia públicos

La vista pública de cápsulas también recibe URLs firmadas de 60 segundos. Implementar renovación anticipada, renovación inmediata al recuperar visibilidad, reintento moderado ante fallos transitorios, deduplicación de solicitudes simultáneas y aislamiento entre slugs cuando cambie el homenaje mostrado. Mantener consentimiento público explícito, publicación activa, elegibilidad de plan, URLs temporales y ausencia de autoplay. No exponer rutas privadas ni persistir enlaces firmados. Verificar con contratos automatizados, TypeScript, suite, ESLint, build y E2E local pertinente. No afirmar prueba real de navegador si no se ejecuta. Baseline de partida **77,55%**; el aumento en Multimedia y workers se reconocerá solo tras CI terminal satisfactorio y evidencia de la capacidad implementada.


### CIERRE HITO 382 — renovación resiliente de multimedia pública (2027-01-02)

La renovación pública quedó implementada en `PublicTimeCapsuleMedia`: anticipa el vencimiento de URLs firmadas, renueva al recuperar visibilidad, reintenta cada cinco segundos tras fallos, deduplica solicitudes concurrentes y descarta respuestas obsoletas al cambiar el slug. Se conserva el filtro `public_ref`, el consentimiento/publicación ya verificados por la proyección, `cache: no-store`, URLs efímeras y reproducción sin autoplay de imagen, vídeo, audio y PDF.

**Commits funcionales y de prueba:** `7c2b4b92aeaf7e1c48988c75f18acdb020dc7a0d`, `eb22bc5ba4ec82f42f39079f4da28452f08d9021`, `d3deb402ee50c44c54e25b3b5c4e60700cd0ecb5`. Workflow #53315951565 SUCCESS, intento 1, commit `d3deb402ee50c44c54e25b3b5c4e60700cd0ecb5`; TypeScript estricto, contratos de migración/retención, checkout/pagos, seguridad de destinatarios/adjuntos, criptografía/binarios, Support Center, suite de aplicación, ESLint y build Next.js de producción SUCCESS. Logs revisados: build completó y enumeró las rutas, incluida la API pública `/api/public/memorials/[slug]/time-capsule-media`; no hay fallo de job. Se observaron únicamente avisos deprecatorios de Node 20/acciones y del módulo punycode, sin afectar el resultado.

**Matriz ponderada:** baseline 77,55%. Multimedia y workers sube de 66,9 a **67,1** (+0,2 puntos de categoría); con peso histórico del 10%, el global sube **+0,02 puntos porcentuales**, de **77,55% a 77,57%**. Las demás categorías no cambian. No se incrementa UI/UX ni se afirma E2E real de navegador.

Hito 382 **CERRADO**. Sin escrituras/migraciones Supabase remotas ni cambios/despliegues Render. El workflow Render keepalive automático se canceló por pushes posteriores; no se actuó manualmente. Mejoras Futuras permanece intacto y solo lectura.

### HITO 383 — recuperación de carga multimedia pública inicial (2027-01-02)

Se detectó que un fallo transitorio en la primera consulta de adjuntos públicos dejaba la lista vacía y, por depender la renovación de que hubiera adjuntos, no programaba ningún reintento. Implementar reintento moderado cada cinco segundos cuando la carga inicial falla, y recuperación inmediata al volver a primer plano, sin bucles cuando la respuesta válida contiene cero adjuntos. Mantener deduplicación por endpoint, aislamiento por slug, temporizadores/listeners limpiados al desmontar y las mismas garantías de consentimiento, privacidad y URLs efímeras. Añadir contrato de regresión y validar TypeScript, suite, ESLint y build por CI automático; inspeccionar logs y esperar resultado terminal antes de cerrar. No atribuir puntos por documentación o CI solamente. Baseline funcional de Hito 383: **77,57%**; incremento adicional solo si la capacidad queda verificada. No ejecutar workflows manualmente; no modificar Mejoras Futuras, Supabase remoto ni Render.
