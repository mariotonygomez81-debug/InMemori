

# InMemori — Cierre Hito 204

Fecha: 27-12-2026

## HITO 204 — bloquear reintentos administrativos de YouTube cuando el pago exige revisión (2026-12-27)

### Prioridad P0 identificada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde HEAD documental `af03bf5a1bdeb48b8c2d957b6d3f04948885f6a2`; se verificó CI automática inicial, rama, main y PR #1.
- Los Hitos 201–203 ya reconciliaban excepciones de Mercado Pago y bloqueaban claims, progreso, leases y finalización de render/YouTube. Sin embargo, la RPC administrativa `admin_retry_youtube_upload` heredada de 046 permitía pasar una subida en estado `error` a `retry` sin comprobar el pago vinculado. La cola posterior rechazaba el claim, pero el panel podía mostrar y aceptar una acción de reintento inútil para una orden reembolsada/contracargada, dejando incoherente la revisión manual.
- El alcance es exclusivamente la operación de reintento administrativo; no repite los fences de worker ni la verificación de finalización de Hitos 202–203.

### Implementación
- Nueva migración versionada `078_fence_admin_youtube_retry_on_payment.sql` redefine `admin_retry_youtube_upload(uuid,uuid)`.
- La RPC conserva la autorización de administrador con alcance `operations` o `global`, la validación de render completado, MP4 privado disponible y estado YouTube `error`; mantiene la auditoría append-only y preserva el MP4 y cualquier ID de video ya existente.
- Antes de cambiar el estado o emitir auditoría, llama a `render_job_has_verified_payment`, que bloquea la orden vinculada y exige estado logístico elegible, fecha e ID de pago y proveedor `approved`. Si el pago está reembolsado, parcialmente reembolsado, contracargado o no verificado, rechaza con `YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED`; no cambia estado, contador ni agenda, y no escribe evento de reintento.
- La RPC conserva `SECURITY DEFINER`, `search_path=public`, revoca EXECUTE de `public`, `anon` y `authenticated`, y mantiene EXECUTE solo para `service_role`. Se conserva el protocolo transaccional del trigger de 074 mediante el flag local `inmemori.youtube_claim_operation=admin_retry`.
- La API existente traduce el error a HTTP 409 con mensaje de revisión financiera. El panel de administración muestra «Revisión financiera · reintento bloqueado» y no ofrece el botón «Reintentar subida» cuando el error es `PAYMENT_REQUIRES_MANUAL_REVIEW`. Los demás errores elegibles conservan el reintento auditado.
- Se agregan contratos PostgreSQL: el reintento para orden reembolsada falla y no cambia fila ni auditoría; el reintento con pago aprobado sigue funcionando y genera exactamente un evento. Se agrega contrato de UI/API/migración.
- El workflow de colas aplica 078 solo en PostgreSQL desechable de CI; el harness local de integración incluye la migración. No se ejecuta contra Supabase remoto.

### CI y corrección
- Primer commit de implementación: `3829618fad69f45fcc0846df7ebe069bb4a58360`. Su primera CI detectó que el update de reintento debía establecer el flag transaccional exigido por el trigger de fencing 074. Se corrigió la RPC agregando el flag local `admin_retry`, sin quitar ni relajar el trigger.
- Commit funcional final: `90bcbeb536b922ccae0092eb5f7c60cd5ffe51f8`.
- CI automática final del commit funcional: **4/4 workflows push + 7/7 pull_request = 11/11 SUCCESS**. TypeScript estricto SUCCESS; **417/417 pruebas de aplicación PASS, 0 fallos**; ESLint SUCCESS; PostgreSQL full-schema/RLS **66 tests OK (4 skips)**; cola PostgreSQL **40/40 OK**; worker lifecycle/supervisor **117/117 OK**; migration-chain **34 tests OK** y audio privado SUCCESS.
- Los dos contratos nuevos aparecen PASS en CI. Las migraciones 073–078 se aplicaron únicamente en PostgreSQL desechable de la suite de colas. No se ejecutaron pruebas locales ni workflows manuales.

### Límites operativos y estado
- La migración 078 está versionada y validada en CI, pero no aplicada a Supabase remoto. No se contactó YouTube/Mercado Pago reales ni se iniciaron workers.
- Sin pruebas con usuarios, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, costos ni recursos nuevos. La ejecución real del procesador de eliminación sigue aplazada hasta que la plataforma esté funcionando.
- PR #1 permanece abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- **Hito 204 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; la coherencia del reintento queda validada por CI, pero no hay migración remota ni operación productiva/E2E certificada.
