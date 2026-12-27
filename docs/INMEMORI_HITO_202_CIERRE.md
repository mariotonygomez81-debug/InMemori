

# InMemori — Cierre Hito 202

Fecha: 27-12-2026

## HITO 202 — impedir procesamiento de renders y videos con pagos excepcionales (2026-12-27)

**Prioridad P0:** el Hito 201 ya registraba reembolsos, reembolsos parciales y contracargos, pero las colas de render y YouTube aún podían reclamar trabajos asociados a esas órdenes. Un trabajo ya iniciado también necesitaba volver a verificar el pago antes de avanzar, renovar un lease o completar el render.

**Implementación:**
- Nueva migración versionada `076_fence_render_queues_on_payment_state.sql`. La función de claim de render y la cola de subida privada a YouTube solo seleccionan órdenes con estado logístico elegible, `paid_at`, `mp_payment_id` y `mp_provider_status='approved'`.
- `advance_render_progress` comprueba de nuevo el pago bajo bloqueo de la fila de orden antes de registrar progreso.
- Un trigger de PostgreSQL bloquea la transición `processing → completed` cuando el pago ya no está verificado, incluso si una ruta de finalización intenta omitir la RPC cercada.
- `fail_render_job` convierte el intento en terminal y registra `PAYMENT_REQUIRES_MANUAL_REVIEW` cuando detecta una excepción; no programa reintento automático.
- `renew_youtube_upload_lease` exige pago verificado. `fail_youtube_upload` transforma el resultado en `error` de revisión manual y elimina el próximo reintento/lease cuando el pago dejó de estar aprobado.
- Se conserva la finalización de render de la migración 050: exige intención de Storage privada verificada por el claim vigente y marca esa intención como `completed`. Los paths de un intento anterior solo se adoptan después de que el claim actual los vuelva a confirmar. No se debilita la evidencia inmutable de hash/tamaño ni se admite una ruta no verificada.
- No se modifica la orden, el estado logístico, el journal de pagos, las comisiones históricas ni los artefactos privados ya guardados. No se ejecutan reembolsos ni reversos automáticos.
- Se añaden contratos PostgreSQL para: bloqueo de nuevos claims, detención de render ya iniciado, detención de lease de YouTube y conservación del requisito de intención de Storage. Los workflows aplican 076 solo en PostgreSQL desechable de CI; no se ejecuta contra Supabase remoto.

**CI final del commit funcional `82c81362a6f4c9711ca7520c7b3660d3e0d8d2b7`:** 4/4 workflows push y 7/7 pull_request SUCCESS (11/11 checks). TypeScript estricto SUCCESS; 416/416 pruebas de aplicación PASS; ESLint SUCCESS; PostgreSQL full-schema/RLS 66 tests OK (4 skips); cola PostgreSQL 37/37 OK; worker lifecycle/supervisor 117/117 OK; validación de audio privado, inventario read-only y contrato Docker SUCCESS. La cadena de migraciones histórica 001–075 también pasó. El workflow de cola aplicó 076 después de 073–075 en PostgreSQL desechable.

**Corrección de CI:** el primer ciclo detectó que la versión inicial de 076 reemplazaba la finalización existente y omitía el control de intención verificada de Storage. Se corrigió conservando el contrato de finalización 050 y añadiendo un trigger independiente para impedir completar renders con pagos excepcionales. La prueba de recuperación de paths antiguos y la prueba de finalización sin intención verificada volvieron a pasar. No se deshabilitaron suites ni se relajaron controles.

**Límites operativos:** la migración 076 permanece versionada, no aplicada remotamente; no se inició ni modificó ningún worker. Sin pruebas locales, pruebas con usuarios, llamadas reales a Mercado Pago/YouTube, escrituras remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, recursos nuevos ni costos. La ejecución real del procesador de eliminación continúa aplazada hasta que la plataforma esté funcionando.

**Estado del repositorio:** PR #1 continúa abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).

**Hito 202 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; se cierra una brecha P0 de autorización de trabajos ante excepciones de pago, pero la migración no está aplicada y la operación productiva/validación con usuarios permanece pendiente.
