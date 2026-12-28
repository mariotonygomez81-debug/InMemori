# Hito 191 — Historial de eventos de órdenes paginado

**Fecha:** 2026-12-26  
**HEAD de partida:** `3c63c205280a5ec5246dade4ea78aaed7340f476`  
**Estado:** implementación integrada; CI automática pendiente.

## Alcance implementado
- Retirada la carga masiva de `order_status_events` del dashboard y de `/api/dashboard/orders`.
- Paginación server-side de 50 eventos en `/api/orders/[orderId]/status`, con orden estable ascendente por `occurred_at` e `id`.
- Carga bajo demanda por orden y controles de primera página / movimientos anteriores.
- Se mantiene autenticación, autorización por titular, verificación del pago, `private, no-store` y `Vary: Cookie`.
- Contratos actualizados en `tests/order-tracking.test.ts`.

## Restricciones
No se ejecutaron pruebas locales. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, workflows manuales, nuevos recursos ni costos. `main` no se modifica. El Prompt Maestro de Mejoras Futuras permanece intacto.

## Verificación
El cierre definitivo queda sujeto a CI automática exitosa del commit final. La CI valida los contratos configurados y no equivale a prueba E2E productiva.

**Progreso global estimado de referencia:** 90% (manual, provisional; no métrica automática).


## Verificación final — Hito 191 (2026-12-26)

- Commit funcional verificado: `4e8153783a16256a9c6ae9f0cddd25a1872fed2c`.
- CI automática: **9/9 SUCCESS** — 2 ejecuciones `push` y 7 `pull_request`. TypeScript estricto, pruebas de aplicación y ESLint completados; también pasaron las validaciones de migraciones, audio privado, worker, vídeo y cola de Render configuradas.
- PR #1 permanece abierta en Draft, sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`.
- No hubo pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, workflows manuales, nuevos recursos ni costos.
- La CI valida los contratos configurados, no sustituye una prueba E2E productiva.

**Estado: Hito 191 cerrado. Progreso global estimado: 90% (manual, provisional).**
