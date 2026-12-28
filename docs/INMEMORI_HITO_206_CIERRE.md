# INMEMORI — HITO 206: cierre de revisión de permisos y privacidad

**Fecha:** 27-12-2026  
**Estado:** cerrado como revisión sin cambios funcionales  
**Rama:** `chore/reproducible-npm-lock`  
**HEAD de partida:** `27c12eadb09259cdafe1262dc1d249cdf191a83f`  
**Progreso global estimado:** 95% (manual y provisional)

## Alcance revisado en el Hito 206

Se cubrieron, sin repetir recorridos ya revisados salvo necesidad de contraste:

- Creación/edición de borradores, preview anónimo, recuperación y transferencia/claim.
- Archivo/restauración, publicación/retiro, consentimiento de estado vital y acceso público.
- Medios, galerías, cargas, restauración IA y permisos de lectura/escritura de fotografías.
- Exportación de datos, enlaces firmados, archivos privados y aislamiento entre cuentas.

## Evidencia del recorrido de exportación y descargas

- `src/app/api/account/export/route.ts`: requiere sesión autenticada; consultas de perfil, historias, órdenes y tickets acotadas por usuario; tablas hijas acotadas por IDs de historias/órdenes/tickets del titular; paginación de 500 hasta 5.000 filas y error cerrado si se excede el límite.
- La respuesta usa `private, no-store`, no incrusta binarios y elimina paths de Storage de los metadatos serializados. Los enlaces firmados se generan con TTL de 600 segundos para fotos, audio, video y artefactos QR.
- `src/components/auth/AccountDataExport.tsx`: acción iniciada por el titular, `cache: no-store`, validación estructural del JSON, descarga local y explicación de caducidad de los enlaces.
- `tests/account-data-export.test.ts`: contratos para sesión, filtros de propietario, paginación/límite, exclusión de paths y secretos, URLs temporales y acción de descarga.
- `src/app/api/memorials/by-slug/[slug]/private-video/route.ts`: sesión y titularidad, memorial publicado propio, orden y pago propios, plan elegible, path MP4 validado con memorial/job y URL firmada de 60 segundos; respuesta no-cache.
- `src/app/api/memorials/[id]/audio/handlers.ts`: titularidad y pago/plan; lecturas filtradas por memorial + owner + estado ready; reserva de path por RPC; retiro mediante RPC/worker, sin revelar paths.
- `src/app/api/memorials/[id]/qr-plate/route.ts`: titularidad, pago y plan; bucket y paths STL/SVG comprobados contra valores deterministas derivados de orden/memorial; URLs firmadas de 60 segundos.
- Observación de defensa en profundidad: exportación firma los paths/bucket persistidos para QR y el path de video de jobs vinculados a memoriales propios; la ruta QR dedicada valida de forma más estricta la identidad del path. No se encontró una ruta de escritura accesible a otra cuenta ni evidencia de que un usuario pueda alterar esas filas para obtener un objeto ajeno. No alcanza para clasificarlo como P0 ni justificar un parche especulativo. Mantener la diferencia registrada para reabrirla solo con evidencia nueva.

## Resultado

No se encontró una brecha P0 demostrable en exportación, enlaces firmados, archivos privados o aislamiento entre cuentas. No se realizaron cambios de código, migraciones ni pruebas locales/usuarios.

## Estado Git y CI al inicio de cierre

- PR #1: abierta, Draft, sin merge.
- `main`: `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`, intacta.
- Compare inicial: rama 2.275 commits ahead / 2 behind.
- CI automática del HEAD de partida: 2/2 workflows push y 7/7 pull_request SUCCESS.
- No hubo workflows manuales, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, merge/rebase ni costos.
- La ejecución real del procesador de eliminación y las pruebas con usuarios siguen aplazadas hasta que la plataforma esté funcionando.

**Cierre:** Hito 206 completado documentalmente como revisión sin cambios funcionales. Este cierre no equivale a despliegue ni validación productiva.
