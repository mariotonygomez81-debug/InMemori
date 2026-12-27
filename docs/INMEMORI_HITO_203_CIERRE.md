

# InMemori — Cierre Hito 203

Fecha: 27-12-2026

## HITO 203 — verificar el pago también al confirmar la subida privada a YouTube (2026-12-27)

### Prioridad P0 y brecha comprobada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde el HEAD documental `a8c3fe049fb1f616c430b1c13fa32565cd5b491f`. CI inicial: 2/2 workflows push y 7/7 pull_request SUCCESS; rama, PR #1 y main verificados.
- Hito 202 ya comprobaba el pago al reclamar la subida privada a YouTube, renovar el lease y registrar un fallo. Sin embargo, `complete_youtube_upload` de la migración 074 solo validaba el token y lease vigentes. Si el pago pasaba a reembolso/contracargo después de la última renovación y antes de la confirmación, podía marcarse `uploaded` aunque la orden ya no tuviera pago verificado.
- No se repitió Hito 202: el alcance de este hito se limita a la última transición transaccional de YouTube, no a los claims ni al render.

### Implementación
- Nueva migración versionada `077_fence_youtube_upload_completion_on_payment.sql` redefine la RPC existente `complete_youtube_upload(uuid,text,uuid)`.
- La RPC conserva la validación de ID de video, el token de claim y el lease no vencido; bloquea primero el trabajo y después consulta `render_job_has_verified_payment`, que bloquea la orden vinculada. La verificación del pago y la escritura de `render_jobs` + `memorials` ocurren en la misma transacción.
- Si el pago ya está reembolsado, parcialmente reembolsado, contracargado o no cumple el estado aprobado, la función rechaza la finalización con `YOUTUBE_UPLOAD_PAYMENT_NOT_VERIFIED`. El worker existente envía el error a `fail_youtube_upload`, que vuelve a comprobar el pago y deja el trabajo en `error` con `PAYMENT_REQUIRES_MANUAL_REVIEW`, sin reintento ni lease activo.
- La operación válida conserva el ID/URL, marca explícitamente la privacidad `private` y actualiza job y memorial de forma atómica. No elimina ni modifica automáticamente un video que YouTube ya hubiera aceptado antes de conocerse la excepción; ese caso requiere revisión manual.
- Se agrega una prueba PostgreSQL que cambia el pago a `refunded` después del claim y antes de completar: la finalización es rechazada, el fallo queda terminal en revisión manual, no se persiste ID de video ni fecha de reintento y el memorial no recibe un video. La prueba positiva existente sigue verificando finalización atómica para pago aprobado.
- Se actualizan los dos harness PostgreSQL y el workflow de colas para aplicar 077 después de 076 únicamente en PostgreSQL desechable de CI. Sin rutas HTTP, permisos browser, roles, buckets, políticas Storage ni cambios de UI.

### CI y límites
- Commit funcional/contractual: `f17f2f79723733cb7af3e802f7f39c3ae977a81f`.
- CI automática final: **4/4 workflows push + 7/7 pull_request = 11/11 SUCCESS**. TypeScript estricto y ESLint SUCCESS; **416/416 pruebas de aplicación PASS**; PostgreSQL full-schema/RLS **66 tests OK (4 skips)**; cola PostgreSQL **38/38 OK**; worker lifecycle/supervisor **117/117 OK**; migration-chain y contratos Docker/audio/inventario SUCCESS.
- El workflow de colas aplicó migraciones 073–077 en PostgreSQL desechable. El nuevo contrato `test_youtube_completion_rechecks_payment_and_stops_exceptional_upload` figura PASS. No se ejecutaron pruebas locales ni workflows manuales.
- Migración 077 solo versionada y probada en CI; no aplicada a Supabase remoto. No se llamó a YouTube ni Mercado Pago real, no se iniciaron workers, no se modificó Render, no hubo despliegues ni costos. Las pruebas con usuarios y el procesador real de eliminación siguen aplazados hasta que la plataforma esté funcionando.
- PR #1 continúa abierta en Draft, sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- **Hito 203 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; la protección adicional está validada por CI, pero no equivale a migración aplicada, despliegue ni operación E2E productiva.
