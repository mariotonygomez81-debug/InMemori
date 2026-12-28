# Hito 192 — Historiales completos del portal B2B

**Fecha:** 2026-12-26  
**HEAD documental de partida:** d2cddd65da521c2654726529d730b5ff1db44891  
**Commit funcional:** 9dcdae4044b1e3b22d52155aed7340d007fbea4e  
**Estado:** cerrado con CI automática aprobada.

## Brecha seleccionada
El portal del aliado limitaba a 100 órdenes, 100 pedidos de mostrador y 100 liquidaciones. La consulta de liquidaciones existía en el servidor, pero no se representaba en la interfaz. El límite impedía revisar el historial completo y debilitaba la conciliación informativa del aliado.

## Alcance implementado
- Primera página de 50 filas más una fila de anticipación y conteo exacto para cada sección.
- Paginación server-side en la ruta existente GET /api/partner/overview, con secciones orders, counterIntakes y settlements, offset entero 0–100.000, orden estable created_at DESC, id DESC y metadatos hasMore/nextOffset/totalCount.
- Autenticación por auth.getUser(), relación comercial activa y filtro obligatorio partner_id = user.id en las tres consultas. Respuestas privadas private, no-store y Vary: Cookie.
- Carga incremental y deduplicada en los historiales de órdenes y pedidos de mostrador; incorporación del historial de liquidaciones con referencia, cantidad de órdenes, importe y fecha.
- El indicador de órdenes atribuidas usa el conteo exacto global. Los filtros locales aclaran que actúan sobre registros cargados.
- La interfaz no liquida ni transfiere dinero, no cambia el estado de pagos y no convierte pedidos de mostrador en ventas. No se modifican las RPC transaccionales de liquidación.

## Archivos
- src/app/partner/page.tsx
- src/app/api/partner/overview/route.ts
- src/components/partners/PartnerOrderHistory.tsx
- src/components/partners/PartnerCounterIntakeHistory.tsx (nuevo)
- src/components/partners/PartnerSettlementHistory.tsx (nuevo)
- tests/partner-portal.test.ts
- docs/API_SECURITY_MATRIX_HITO_036.md
- docs/API_SECURITY_MATRIX_HITO036.md

## Verificación
- CI automática exacta del commit funcional: **2/2 push + 7/7 pull_request = 9/9 SUCCESS**.
- TypeScript estricto SUCCESS; suite de aplicación **407/407 PASS, 0 fallos**; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes.
- Validaciones de PostgreSQL/cola, cadena de migraciones, audio privado, vídeo read-only, supervisor y Docker runtime contract: SUCCESS.
- Sin pruebas locales, Docker local ni workflows manuales. No hubo escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, dependencias, recursos ni costos.
- PR #1 abierta en Draft, sin merge; main intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.

**Hito 192 cerrado. Progreso global estimado: 91% (manual y provisional; no métrica automática).**
