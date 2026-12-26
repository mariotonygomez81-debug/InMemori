# INMEMORI — HITO 187: paginación de moderación privada de condolencias

Fecha: 2026-12-26
Estado: Completado y validado por CI automática.
Progreso global estimado: 98% (estimación manual, no métrica automática).

## Brecha
El endpoint privado del titular devolvía como máximo 150 mensajes de condolencia. El historial público ya era incremental, pero el propietario no podía revisar ni moderar los mensajes más antiguos.

## Implementación
- GET /api/memorials/[id]/condolences acepta offset entero no negativo, validado y acotado a 100.000.
- La API devuelve 50 mensajes y una fila de anticipación, con hasMore/nextOffset y orden estable created_at DESC, id DESC.
- Se mantiene la sesión Supabase Auth y la propiedad del memorial derivada de user.id; no se acepta identidad desde el navegador.
- MemorialCondolencesManager incorpora «Cargar más mensajes», reintento, deduplicación, protección contra respuestas obsoletas y contadores parciales claramente etiquetados.
- PATCH, DELETE y consentimiento conservan sus RPC y controles de autorización existentes.
- Se actualizan ambas matrices API y los contratos de tests/condolences.test.ts.

## Archivos
- src/app/api/memorials/[id]/condolences/route.ts
- src/components/memorials/MemorialCondolencesManager.tsx
- tests/condolences.test.ts
- docs/API_SECURITY_MATRIX_HITO_036.md
- docs/API_SECURITY_MATRIX_HITO036.md

## CI y correcciones
- SHA funcional final: 01c2cfb64b4446779d3eb1276a22d615d33d0fb3.
- CI automática: 9/9 SUCCESS (7 pull_request + 2 push).
- TypeScript estricto SUCCESS; 403/403 pruebas PASS; ESLint SUCCESS con cinco advertencias no bloqueantes; npm audit 0 vulnerabilidades.
- La primera ejecución encontró dos aserciones de contrato desactualizadas. Se ajustaron los tests al nuevo estado por memorial y al contrato de paginación; la CI final aprobó los nueve checks.
- No se iniciaron ni reintentaron workflows manuales ni se ejecutaron pruebas locales.

## Restricciones
Sin nuevas rutas, tablas, migraciones, índices, dependencias, proveedores o recursos. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni apertura de compuertas. El Prompt Maestro de Mejoras Futuras permanece intacto.
