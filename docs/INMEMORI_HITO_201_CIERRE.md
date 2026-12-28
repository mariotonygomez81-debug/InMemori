# InMemori — Cierre Hito 201

**Fecha:** 26 de diciembre de 2026  
**Estado:** Implementación funcional y CI aprobadas; pendiente de aplicación remota y validación con la plataforma en funcionamiento.

## Brecha P0 resuelta

El webhook podía consultar el estado vigente de un pago de Mercado Pago, pero la RPC lo trataba como duplicado cuando la orden ya estaba pagada. Por eso un reembolso, reembolso parcial o contracargo posterior no actualizaba el estado del proveedor en la orden. La validación también rechazaba notificaciones posteriores cuando la orden había avanzado a estados logísticos posteriores a `paid`.

## Cambios

- Migración `supabase/migrations/075_reconcile_post_payment_exceptions.sql`.
- Journal privado de eventos con resultados diferenciados para `refunded`, `partially_refunded` y `charged_back`.
- RPC server-only que acepta el mismo pago en estados `paid`, `queued_render`, `ready_to_print`, `printed` y `shipped`.
- Idempotencia con digest del payload y precedencia monotónica de estados excepcionales para que eventos antiguos no reviertan una excepción posterior.
- Conservación de estado logístico, ID de pago, fecha de pago y comisión histórica. No se realizan reembolsos, reversos contables ni liquidaciones automáticas.
- Filtro de revisión en el panel administrativo, indicador agregado y etiquetas visibles para el titular.
- Pruebas unitarias y PostgreSQL para reembolso, contracargo después del despacho, idempotencia y preservación de datos.

## Evidencia CI

HEAD funcional final: `c5c9b1390e392b3e2e1de8ee3f037f4dfbdda0ab`.

- **9/9 checks SUCCESS**.
- TypeScript estricto: SUCCESS.
- Pruebas de aplicación: 416/416, 0 fallos.
- ESLint: SUCCESS.
- PostgreSQL full-schema/RLS: 66 tests OK, 4 skips.
- PostgreSQL queue/concurrency: 34 tests.
- Worker lifecycle: 117 tests.
- Migration-chain: SUCCESS.
- Render queue, supervisor, audio, inventario de video, contrato Docker y lockfile: SUCCESS.

En el primer ciclo de CI fallaron dos expectativas antiguas de la UI y dos pruebas PostgreSQL nuevas por usar acceso de diccionario sobre filas de tupla. Se corrigieron esas pruebas y el segundo ciclo finalizó con todos los checks aprobados. No se deshabilitaron suites ni se relajaron controles.

## Límites y restricciones respetados

- La migración 075 está versionada y probada en PostgreSQL desechable de CI; **no está aplicada en Supabase remoto**.
- No se llamó a Mercado Pago real, no se efectuaron reembolsos ni contracargos reales.
- No se ejecutaron pruebas locales ni pruebas con usuarios.
- No se ejecutó el procesador real de eliminación de cuentas.
- No hubo escrituras/migraciones remotas Supabase/Storage, despliegues, cambios Render, recursos nuevos ni workflows manuales.
- `main` sigue intacta; PR #1 permanece abierta en Draft, sin merge ni rebase.
- El Prompt Maestro de Mejoras Futuras permanece intacto.

## Commits

- Implementación funcional: `61b687d047242ad9010b2de97e441699f6454083`.
- Ajustes de pruebas tras el primer ciclo CI: `c5c9b1390e392b3e2e1de8ee3f037f4dfbdda0ab`.

## Próxima compuerta

Cuando InMemori esté funcionando y exista autorización expresa, planificar la aplicación controlada de migraciones y despliegue compatible, además de validar los procesos reales. Este cierre no declara que la función de pagos esté operativa en producción.
