# InMemori — Hito 188: historial incremental del Centro de soporte

Fecha: 2026-12-26

## Objetivo
Eliminar la carga no acotada de mensajes al listar conversaciones de soporte y permitir consultar el historial completo de forma incremental, tanto para titulares como para administradores.

## Brecha y solución
Las APIs de listado de tickets recuperaban también los mensajes de cada conversación. Una página de 50 tickets podía incluir historiales de tamaño arbitrario. Los listados ahora devuelven únicamente metadatos. Los endpoints de historial del titular y del administrador cargan páginas de hasta 50 mensajes con offset validado, fila anticipada, hasMore, nextOffset y orden estable created_at DESC, id DESC; cada página se muestra cronológicamente.

La lectura del titular exige sesión y propiedad del ticket comprobada en servidor. La lectura administrativa exige contexto administrativo activo. Las respuestas usan private/no-store y Vary: Cookie. Los paneles cargan mensajes solo para la conversación seleccionada, permiten solicitar páginas anteriores, deduplican por ID e invalidan respuestas obsoletas al cambiar de conversación. La paginación de tickets y los flujos de respuesta/estado se mantienen.

## Archivos
- src/app/api/support/tickets/route.ts
- src/app/api/admin/support/tickets/route.ts
- src/app/api/support/tickets/[ticketId]/messages/route.ts
- src/app/api/admin/support/tickets/[ticketId]/route.ts
- src/components/dashboard/SupportCenter.tsx
- src/components/admin/SupportInbox.tsx
- tests/support-center.test.ts
- docs/API_SECURITY_MATRIX_HITO_036.md
- docs/API_SECURITY_MATRIX_HITO036.md

## CI y correcciones
- La primera CI detectó un error TypeScript: se había eliminado accidentalmente el handler existente de paginación de tickets al sustituir la carga de mensajes. Se restauró.
- La siguiente CI detectó dos implementaciones duplicadas de loadMore. Se eliminó la duplicación y se mantuvo el handler original, ya existente y probado por el contrato del panel.
- SHA funcional final: e8bf4cafe75f8bb8cd5f59305c284b59b600bb2e.
- CI automática del SHA funcional: 10/10 workflows SUCCESS (7 pull_request y 3 push); no se iniciaron ni reintentaron workflows manualmente.
- App-checks: TypeScript estricto SUCCESS; 403/403 pruebas PASS; ESLint SUCCESS con 0 errores y 5 advertencias no bloqueantes; npm audit 0 vulnerabilidades.
- Los workflows de migraciones, inventario de video, validación de audio, supervisor, Render/PostgreSQL y contrato Docker finalizaron SUCCESS.

## Restricciones
No se realizaron pruebas locales ni ejecución Docker local. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, nuevos servicios, dependencias o proveedores. No se alteraron main ni la PR mediante merge/rebase. El Prompt Maestro de Mejoras Futuras permanece intacto.

## Estado y estimación
El cambio mejora el rendimiento y la escalabilidad del centro de soporte, sin alterar el modelo de permisos ni la privacidad de las conversaciones. Progreso global estimado: 98% → 98% (estimación manual, no métrica automática; no implica certificación E2E productiva ni activación operativa).
