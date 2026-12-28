# InMemori 1.0 — Hito 183: cierre

**Fecha:** 2026-12-26  
**HEAD documental de partida:** `2b851dc4c847aed455a8958346a3b774896b4019`  
**SHA funcional/contractual actual:** `936a51fc2d2bd4fe1db6cf0f9260355c8fb5b4cc`

## Gap resuelto

La biblioteca personal limitaba la búsqueda, los filtros de estado/categoría y el orden al conjunto de páginas cargadas. La ruta autenticada existente aplica ahora esos criterios en servidor y permite encontrar historias antiguas sin recorrer manualmente todas las páginas.

## Implementación

- Búsqueda por nombre, slug, epitafio, propósito, categoría, UUID exacto y fecha ISO.
- Filtros server-side de estado y categoría, orden estable por fecha o nombre, paginación de 50 y conteo exacto.
- Conteo completo de estados inconsistentes dentro de la cuenta titular.
- La UI conserva filtros aplicados al paginar, descarta respuestas obsoletas, mantiene resultados visibles ante errores y conserva las gates de pagos y cápsulas Legado por IDs de órdenes de la página actual.
- Las matrices de seguridad describen los nuevos parámetros.

## Seguridad y restricciones

La API deriva siempre el titular de Supabase Auth y filtra por `user_id = user.id`. Se mantienen `private, no-store` y `Vary: Cookie`. No se cambian permisos, roles, consentimiento, publicación ni contenido. No hay rutas, tablas, migraciones o dependencias nuevas.

No se ejecutaron pruebas locales. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto.

## CI y estado del repositorio

CI automática del SHA funcional y del HEAD documental: pendiente de resultado final; no iniciar ni reintentar workflows manuales. PR #1 abierta Draft, sin merge; `main` permanece intacta.

**Progreso global estimado:** 98% → 98% (estimación manual, no métrica automática).

## Verificación final

- SHA funcional/contractual final: `5bc6d4e329ccf0fe9bf930678fb8bbe10e4f9ca9`.
- CI automática final: **9/9 SUCCESS** (2/2 `push`, 7/7 `pull_request`), sin fallos ni ejecuciones pendientes.
- TypeScript estricto SUCCESS; **399/399 pruebas PASS, 0 fallos**; ESLint SUCCESS; npm audit con 0 vulnerabilidades. Los controles de supervisor, PostgreSQL/cola, migraciones/seguridad según matriz, audio privado, inventario de vídeo read-only y Docker estático también finalizaron SUCCESS.
- La primera ejecución encontró desalineación del orden de resultados del dashboard y contratos antiguos que aún esperaban filtros locales. Se corrigieron ambos aspectos; la ejecución final aprobó todos los controles.
- El HEAD documental creado por este cierre tiene su propia CI automática pendiente de consulta; no se atribuye a ese commit la CI del SHA funcional.
- PR #1 continúa abierta Draft y sin merge. `main` permanece intacta; SHA y comparación final se verifican tras el registro.
- El Prompt Maestro de Mejoras Futuras no fue modificado.
