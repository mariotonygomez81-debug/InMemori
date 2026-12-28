

# InMemori — Cierre Hito 205

Fecha: 27-12-2026

## HITO 205 — alinear autorización de despacho con el modelo de dos tipos de cuenta (2026-12-27)

### Prioridad P0 identificada
- Se leyeron los cuatro documentos rectores y el Historial Maestro desde HEAD documental `7d037899003c04ac0ee3f96115b73b15c9ebff39`; se verificaron rama, `main`, PR #1 y CI automática inicial.
- La RPC `admin_advance_order_fulfillment`, creada antes del Hito 079 en la migración 064, conservaba la condición heredada `access_level in ('admin','superadmin')`. El modelo de cuentas actual solo permite `Usuario` y `Administrador`, y las concesiones solo admiten `admin` con alcance `operations` o `global`. La rama heredada era hoy inalcanzable por las restricciones de tabla, pero dejaba una autorización SQL residual contradictoria con el contrato P0 del proyecto.
- La API ya resolvía `getAdminContext` por sesión y grant vigente; el defecto era la falta de alineación y auto-contención de la RPC de servicio. No se reabren los hitos de conciliación de pago ni la lógica logística de despacho.

### Implementación
- Nueva migración versionada `079_lock_order_fulfillment_to_admin_account_model.sql`.
- Redefine `admin_advance_order_fulfillment` para exigir `access_level='admin'`, `scope in ('operations','global')` y `revoked_at is null`. Elimina el overload histórico de cuatro argumentos para que los parámetros opcionales de seguimiento resuelvan a una única firma.
- Conserva la validación de pago verificado (`paid_at`, `mp_payment_id`, proveedor `approved`), transiciones válidas `ready_to_print → printed` y `printed → shipped`, transportista/código/URL HTTPS, bloqueo de fila, auditoría append-only y ejecución exclusiva de `service_role`.
- Se agregó contrato PostgreSQL que confirma que un perfil con `role='admin'` pero sin grant activo no puede imprimir ni despachar, no cambia la orden y no genera evento de auditoría. Los contratos existentes conservan las transiciones válidas y los datos de seguimiento.
- Se agregó contrato de aplicación para exigir el nivel y los alcances permitidos y descartar el literal de rol heredado.
- Se alinearon los harness de PostgreSQL desechable con la migración histórica 064 de seguimiento antes de aplicar 079, de modo que el contrato pruebe la firma y columnas reales de despacho. El workflow de CI aplica 079 exclusivamente en PostgreSQL efímero.

### CI, correcciones y evidencia
- Primer commit: `74c97f77159b807e4b1b09373806d1dcde40d32d`; commits correctivos de harness/RPC: `0b8fe5bac2328f14aa593b0382592712cb8485d9`, `c018045e8135e63937712ee58a1e07076d746dd3`; ajuste final de datos de prueba: `2386776875d0737299a2f1fcf7cdd444a41209ac`.
- Las primeras ejecuciones automáticas revelaron: overload ambiguo al conservar la firma antigua, harness sin migración 064/columnas de seguimiento y una llamada de prueba sin transportista/URL requeridos. Se corrigieron explícitamente; no se deshabilitaron pruebas ni se relajó validación de despacho.
- CI automática final del commit funcional: **9/9 checks SUCCESS**, 0 fallos, 0 pendientes. Suite de aplicación **417/417 PASS**; PostgreSQL full-schema/RLS **67 tests OK (4 skips)**; PostgreSQL queue **40/40**; worker lifecycle **117/117**; migration-chain **34 tests**; audio privado, inventario read-only, supervisor, Docker runtime contract y lockfile SUCCESS.
- El nuevo contrato `test_order_fulfillment_requires_active_admin_grant_and_rejects_legacy_profile_role` figura PASS. Migración 079 y 064 se ejecutaron solo en PostgreSQL desechable de CI. No se ejecutaron pruebas locales.

### Límites operativos y estado
- Migración 079 versionada y validada por CI, no aplicada a Supabase remoto. Sin escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, workflows manuales, pruebas con usuarios, recursos nuevos ni costos.
- La ejecución real del procesador de eliminación continúa aplazada hasta que la plataforma esté funcionando.
- PR #1 continúa abierta en Draft, sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- **Hito 205 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional; el contrato de autorización queda alineado y validado en CI, pero no se afirma operación productiva ni puesta en marcha.
