# HITO 185 — consistencia asíncrona de directorios administrativos

Fecha: 2026-12-26
HEAD de partida: 9a9faf9f08ec0483f3f27ba1dc8a3fdb7c89b97e

## Gap y cambio
Las búsquedas de órdenes/homenajes y sus cargas incrementales carecían de invalidación de respuestas obsoletas. Una petición lenta podía reemplazar una consulta más reciente o anexar una página obtenida con criterios anteriores. Se incorporaron IDs de generación para cada directorio, guardas en éxito/error/finalización, invalidación al refrescar el panel y estados de búsqueda independientes. La UI bloquea controles y paginación durante la búsqueda; las filas anteriores permanecen hasta que la nueva consulta responde.

## Archivos
- src/components/admin/AdminConsole.tsx
- tests/admin-console.test.ts
- docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md
- docs/HISTORIAL_MAESTRO_INMEMORI.md
- docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md

## Seguridad y alcance
Cambio limitado a concurrencia del cliente. No se modifican APIs, consultas, filtros, roles, pagos, estados logísticos, consentimientos ni datos privados. Se conserva autorización server-side y los contratos privados/no-store existentes. El Prompt Maestro de Mejoras Futuras no se modifica.

No se ejecutaron pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues. La CI automática del commit se verificará después del push; no iniciar ni reintentar workflows.

Progreso global estimado: **98% → 98%** (estimación manual, no métrica automática).


## Verificación final
- SHA funcional: 588c62ea08068b01f3682497a1a00886dea3e8bd.
- CI automática: 9/9 SUCCESS (2 push + 7 pull_request), sin fallos ni pendientes.
- TypeScript estricto SUCCESS; suite de aplicación 401/401 PASS; ESLint SUCCESS con cinco advertencias preexistentes/no bloqueantes; npm audit: 0 vulnerabilidades.
- La primera CI señaló una aserción histórica del texto de carga. Se actualizó el contrato para los estados «Buscando…» y la CI del SHA final aprobó todos los workflows.
- PR #1 abierta Draft, sin merge; main intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
- Progreso estimado: 98% → 98%.
