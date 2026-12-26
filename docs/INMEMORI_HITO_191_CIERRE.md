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
