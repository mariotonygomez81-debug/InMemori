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
